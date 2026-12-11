/**
 * 결제창에서 돌아온 값 읽기 — 토스페이먼츠는 /pay/success?paymentKey=…&orderId=…&amount=… (실패는 /pay/fail?code=…)로 돌려보낸다.
 *
 * 앱이 뜨자마자(main.tsx) 주소에서 값을 꺼내 이 탭의 기억(sessionStorage)에 옮기고 주소의 ? 뒤를 지운다:
 * - 결제 키가 주소창 · 방문 기록 · 방문 통계에 남지 않게
 * - 새로 고쳐도 같은 값으로 다시 확인할 수 있게 (승인은 두 번 보내도 한 번만 처리된다)
 * 값의 모양이 틀리면 버린다. 실패 주소의 message는 읽지 않는다 — 누구나 주소를 지어 보낼 수 있어서, 화면에는 우리가 쓴 안내만 보인다.
 */
import type { PayReturn } from '../../data/port';

export type PayBack = ({ kind: 'success' } & PayReturn) | { kind: 'fail'; code: string };

const KEY = 'wingwing:pay-return';
const PAYMENT_KEY = /^[A-Za-z0-9_-]{1,200}$/;
const ORDER_ID = /^[A-Za-z0-9_-]{6,64}$/;
const CODE = /^[A-Z0-9_]{1,60}$/;

export function parsePayReturn(pathname: string, search: string): PayBack | null {
  const q = new URLSearchParams(search);
  if (pathname === '/pay/success') {
    const paymentKey = q.get('paymentKey') ?? '';
    const orderId = q.get('orderId') ?? '';
    const amount = q.get('amount') ?? '';
    if (!PAYMENT_KEY.test(paymentKey) || !ORDER_ID.test(orderId) || !/^\d{1,9}$/.test(amount)) return null;
    return { kind: 'success', paymentKey, orderId, amount: Number(amount) };
  }
  if (pathname === '/pay/fail') {
    const code = q.get('code') ?? '';
    return { kind: 'fail', code: CODE.test(code) ? code : 'UNKNOWN' };
  }
  return null;
}

type Loc = Pick<Location, 'pathname' | 'search'>;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** main.tsx가 방문 통계를 켜기 전에 한 번 부른다. 결제에서 돌아온 주소가 아니면 아무것도 하지 않는다 */
export function takePayReturn(loc: Loc = window.location, replace: (path: string) => void = (path) => window.history.replaceState(null, '', path), store: Store = window.sessionStorage): void {
  if (!loc.pathname.startsWith('/pay/') || !loc.search) return;
  const back = parsePayReturn(loc.pathname, loc.search);
  try {
    if (back) store.setItem(KEY, JSON.stringify(back));
    else store.removeItem(KEY);
  } catch { /* 저장이 막혀 있으면 화면이 "결제 정보를 찾지 못했어요"를 보여 준다 */ }
  replace(loc.pathname);
}

export function readPayReturn(kind: PayBack['kind'], store: Store = window.sessionStorage): PayBack | null {
  try {
    const v = JSON.parse(store.getItem(KEY) ?? 'null') as PayBack | null;
    if (!v || v.kind !== kind) return null;
    // 저장소의 값도 다시 검사한다 (다른 스크립트가 고쳤을 수 있다)
    if (v.kind === 'fail') return { kind: 'fail', code: CODE.test(v.code) ? v.code : 'UNKNOWN' };
    return PAYMENT_KEY.test(v.paymentKey) && ORDER_ID.test(v.orderId) && Number.isInteger(v.amount) && v.amount > 0 ? v : null;
  } catch { return null; }
}

export function clearPayReturn(store: Store = window.sessionStorage): void {
  try { store.removeItem(KEY); } catch { /* 없어도 된다 */ }
}

/** 실패 코드 → 화면에 보일 말 (토스가 준 message는 쓰지 않는다) */
export function failText(code: string): string {
  if (code === 'PAY_PROCESS_CANCELED' || code === 'USER_CANCEL') return '결제를 그만뒀어요. 결제되지 않았어요.';
  if (code === 'PAY_PROCESS_ABORTED') return '결제가 진행되지 않았어요. 결제되지 않았어요.';
  if (code === 'REJECT_CARD_COMPANY') return '카드사에서 결제를 받아 주지 않았어요. 결제되지 않았어요.';
  return '결제가 끝나지 않았어요. 결제되지 않았어요.';
}
