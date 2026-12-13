/**
 * 결제 결과 화면의 주소 (2026-12-13).
 * 결제사(토스)는 /pay/success · /pay/fail 경로로 돌려보낸다(이 주소는 그대로 둔다). 앱의 다른 화면은 해시(#/…)라
 * 결과 화면을 떠날 때 경로를 '/'로 되돌리지 않으면 해시만 바뀌고 화면은 결과 그대로였다(🏠 · ⚙ 요금제가 안 먹음).
 * 로그인 전에 결과 주소로 왔으면 결과 값은 이 탭에 남겨 두고 경로만 '/'로 돌린다 — 로그인 화면에 갇히지 않고, 로그인하면 결과를 보여 준다.
 */
import { useSyncExternalStore } from 'react';
import { clearPayReturn, readPayReturn } from '../features/plans/payReturn';

export type PayKind = 'success' | 'fail';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Loc = Pick<Location, 'pathname' | 'search' | 'hash'>;

const asKind = (v: string | null | undefined): PayKind | null => (v === 'success' || v === 'fail' ? v : null);

/** 결제사가 돌려보낸 경로인가 */
export const payKindOf = (pathname: string): PayKind | null => (pathname === '/pay/success' ? 'success' : pathname === '/pay/fail' ? 'fail' : null);

/** 경로만 '/'로 (해시 · ? 뒤는 그대로) — 기록을 더하지 않고 지금 칸을 바꾼다. 결제 경로가 아니면 아무것도 하지 않는다 */
export function dropPayPath(loc: Loc = window.location, replace: (url: string) => void = (url) => window.history.replaceState(window.history.state, '', url)): boolean {
  if (!payKindOf(loc.pathname)) return false;
  replace(`/${loc.search}${loc.hash}`);
  return true;
}

const HELD = 'wingwing:pay-after-login';
const tabStore = (): Store | null => { try { return window.sessionStorage; } catch { return null; } };

/** 로그인 전에 결과 주소로 왔다: 로그인한 뒤 보여 줄 결과로 적어 둔다 */
export function holdPay(kind: PayKind, store: Store | null = tabStore()): void {
  try { store?.setItem(HELD, kind); } catch { /* 막혀 있으면 로그인 뒤 홈으로 간다 */ }
}
/** 로그인한 뒤 보여 줄 결과 — 결과 값이 아직 남아 있을 때만 (결과 화면의 버튼으로 떠나면 값이 지워진다) */
export function heldPay(store: Store | null = tabStore()): PayKind | null {
  if (!store) return null;
  try {
    const kind = asKind(store.getItem(HELD));
    return kind && readPayReturn(kind, store) ? kind : null;
  } catch { return null; }
}
/** 결과를 다 봤다: 적어 둔 것과 결과 값을 지운다 */
export function releasePay(store: Store | null = tabStore()): void {
  if (!store) return;
  try { store.removeItem(HELD); } catch { /* 없어도 된다 */ }
  clearPayReturn(store);
}

// ── 화면이 읽는 값: 경로의 결과 · 로그인 뒤 보여 줄 결과. 경로를 바꾸면(replaceState는 알림이 없다) 이 신호로 다시 읽는다
const EVENT = 'wingwing:pay-route';
const EVENTS = ['popstate', 'hashchange', EVENT] as const;
function subscribe(f: () => void) {
  for (const t of EVENTS) window.addEventListener(t, f);
  return () => { for (const t of EVENTS) window.removeEventListener(t, f); };
}
const snapshot = () => `${payKindOf(window.location.pathname) ?? ''}:${heldPay() ?? ''}`;

export function usePayRoute(): { path: PayKind | null; held: PayKind | null } {
  const [path, held] = useSyncExternalStore(subscribe, snapshot, () => ':').split(':');
  return { path: asKind(path), held: asKind(held) };
}

/** 결과 화면을 떠난다(결과를 본 사람): 경로를 '/'로, 남겨 둔 결과 값을 지운다. 가려는 화면(해시)은 부르는 쪽이 정한다 */
export function leavePay(): void {
  dropPayPath();
  releasePay();
  window.dispatchEvent(new Event(EVENT));
}
/** 로그인 전: 결과 값은 남기고 경로만 '/'로 — 로그인하면 결과를 보여 준다 */
export function deferPay(kind: PayKind): void {
  holdPay(kind);
  dropPayPath();
  window.dispatchEvent(new Event(EVENT));
}
