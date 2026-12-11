/**
 * 토스페이먼츠 결제창 열기 (테스트 결제).
 * - SDK는 결제 버튼을 누를 때 받는다 — 공부하는 화면의 첫 로딩에 싣지 않는다. 주소는 CSP(vercel.json)의 script-src에 이미 들어 있다.
 * - 화면에는 클라이언트 키(VITE_TOSS_CLIENT_KEY)만 있다. 시크릿 키는 서버에만 있고, 승인은 서버가 한다.
 * - **테스트 클라이언트 키(test_ck_)만 쓴다.** 라이브 키가 들어 있으면 결제 버튼이 "준비 중"으로 남는다 (서버도 라이브 키를 거절한다).
 * - 호출 모양: https://docs.tosspayments.com/sdk/v2/js/payment — TossPayments(키).payment({ customerKey }).requestPayment({ method: 'CARD', … })
 */
import type { PayOrder } from '../../data/port';

const SDK_URL = 'https://js.tosspayments.com/v2/standard';

type RequestPayment = (request: {
  method: 'CARD';
  amount: { currency: 'KRW'; value: number };
  orderId: string;
  orderName: string;
  successUrl: string;
  failUrl: string;
}) => Promise<void>;
type TossPayments = (clientKey: string) => { payment(options: { customerKey: string }): { requestPayment: RequestPayment } };

declare global {
  interface Window {
    TossPayments?: TossPayments;
  }
}

/** 테스트 클라이언트 키. 없거나 테스트 키가 아니면 null */
export function tossClientKey(value: string | undefined = import.meta.env.VITE_TOSS_CLIENT_KEY as string | undefined): string | null {
  const key = (value ?? '').trim();
  return /^test_ck_[A-Za-z0-9_-]{8,}$/.test(key) ? key : null;
}

let loading: Promise<TossPayments> | null = null;
function loadSdk(): Promise<TossPayments> {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  return (loading ??= new Promise<TossPayments>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = SDK_URL;
    tag.async = true;
    tag.onload = () => (window.TossPayments ? resolve(window.TossPayments) : reject(new Error('결제창을 불러오지 못했어요.')));
    tag.onerror = () => { loading = null; tag.remove(); reject(new Error('결제창을 불러오지 못했어요.')); };
    document.head.append(tag);
  }));
}

/** 사용자가 결제창을 닫은 것인가 (오류로 알리지 않는다) */
export const isUserCancel = (e: unknown): boolean => typeof e === 'object' && e !== null && ['USER_CANCEL', 'PAY_PROCESS_CANCELED'].includes(String((e as { code?: unknown }).code));

/** 결제창을 연다. 결제를 마치면 토스가 successUrl(실패는 failUrl)로 돌려보낸다 — 금액 · 주문 번호는 서버가 만든 주문의 값 */
export async function openPayWindow(order: PayOrder, clientKey: string, origin: string = window.location.origin): Promise<void> {
  const toss = await loadSdk();
  await toss(clientKey).payment({ customerKey: order.customerKey }).requestPayment({
    method: 'CARD',
    amount: { currency: 'KRW', value: order.amount },
    orderId: order.orderId,
    orderName: order.orderName,
    successUrl: `${origin}/pay/success`,
    failUrl: `${origin}/pay/fail`,
  });
}
