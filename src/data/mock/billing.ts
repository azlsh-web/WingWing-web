/**
 * mock 모드의 요금제 · AI에게 물어보기 — 서버 없이 화면 개발 · 시연 · e2e가 되게 하는 가짜.
 * 숫자의 기준은 서버(server/src/config/plans.ts)다. 여기는 그 사본이고, billing.test.ts가 두 표가 같은지 견준다.
 * 진짜 AI를 부르지 않는다 — 문제의 해설과 근거 글에서 가짜 답을 지어 조각으로 흘린다.
 */
import type { Id, Quiz } from '../../types/schema';
import type { AskDone, Billing, PaidPlanId, PlanId, PlanInfo } from '../port';

export const MOCK_PLANS: PlanInfo[] = [
  { id: 'free', name: '무료', price: 0, aiPerDay: 5, storageMb: 250, subjects: 1 },
  { id: 'plus', name: '플러스', price: 11900, aiPerDay: 30, storageMb: 500, subjects: 2 },
  { id: 'pro', name: '프로', price: 12900, aiPerDay: 500, storageMb: 2000, subjects: 8 },
];
export const MOCK_PASS_DAYS = 30;
/** 서버와 같은 길이 제한 (server/src/services/ask.service.ts의 MAX_QUESTION) */
export const MAX_QUESTION = 300;

/** 이 브라우저에만 남는 가짜 상태: 내 이용권과 오늘 쓴 횟수 */
export type MockBillingState = { plan: PlanId; endsAt: string | null; day: string; used: number; /** 만들어 둔 가짜 주문 (주문 번호 → 요금제 · 금액 · 승인됐나) */ orders?: Record<string, { plan: PaidPlanId; amount: number; paid: boolean }> };
export const BILLING_KEY = 'wingwing:mock:billing';

const planOf = (id: PlanId) => MOCK_PLANS.find((p) => p.id === id) ?? MOCK_PLANS[0]!;
/** 서버와 같은 날짜 경계(한국 시간) */
const dayOf = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);

/** 끝난 이용권은 무료로, 날이 바뀌면 횟수는 0으로 — 서버가 끝 시각 · 날짜로 견주는 것과 같은 규칙 */
export function settle(state: MockBillingState | undefined, nowIso: string): MockBillingState {
  const day = dayOf(nowIso);
  const alive = !!state && state.plan !== 'free' && !!state.endsAt && Date.parse(state.endsAt) > Date.parse(nowIso);
  return {
    plan: alive ? state.plan : 'free',
    endsAt: alive ? state.endsAt : null,
    day,
    used: state && state.day === day ? state.used : 0,
    ...(state?.orders && { orders: state.orders }),
  };
}

export function billingOf(state: MockBillingState): Billing {
  return {
    plans: MOCK_PLANS,
    passDays: MOCK_PASS_DAYS,
    current: { plan: state.plan, endsAt: state.endsAt },
    ai: { ready: true, usedToday: state.used, limit: planOf(state.plan).aiPerDay },
    pay: { ready: true, mock: true },
  };
}

/** 근거 글에서 처음 나오는 글자 줄 — 그림만 있는 줄(그림 제목뿐)은 건너뛰고, 목록 표시 · 강조 기호를 뗀다 */
function firstTextLine(markdown: string | undefined): string | undefined {
  for (const raw of (markdown ?? '').split('\n')) {
    const line = raw.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/^[\s#>▸*+-]+/, '').replace(/\*\*|==|`/g, '').trim();
    if (line && !/^\|?[\s:|-]+\|?$/.test(line)) return line;
  }
  return undefined;
}

/** 가짜 답: 문제의 정답 · 해설과 근거 글 첫 줄로 짓는다 (질문은 읽지 않는다 — 진짜 답은 서버가 붙어야 온다) */
export function fakeAnswer(quiz: Quiz, sources: string[]): string {
  const lines = ['**샘플 답이에요.** 진짜 AI 대신 문제 · 해설 · 수업 자료로 만든 답이라 남은 횟수는 줄지 않아요.', ''];
  const right = quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex];
  // 선지 해설이 "맞다"뿐이면 답 끝에 붙이지 않는다 (정답이라는 말은 앞에 이미 있다)
  const why = right?.explanation?.trim();
  if (right) lines.push(`정답은 **${quiz.answerIndex! + 1}번**(${right.text})이에요.${why && !/^맞(다|아요|음)/.test(why) ? ` ${why}` : ''}`, '');
  if (quiz.explanation?.trim()) lines.push(quiz.explanation.trim(), '');
  const first = sources.map(firstTextLine).find(Boolean);
  if (first) lines.push(`수업 자료에는 이렇게 적혀 있어요: ${first.slice(0, 160)}`);
  return lines.join('\n').trim();
}

/** 답을 조각으로 흘린다. 도중에 그만두면(signal) 멈춘다 */
export async function drip(text: string, onText: (text: string) => void, delayMs: number, signal?: AbortSignal): Promise<void> {
  for (let i = 0; i < text.length; i += 14) {
    if (signal?.aborted) throw new Error('그만뒀어요.');
    onText(text.slice(i, i + 14));
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  }
}

export function doneOf(state: MockBillingState, sourceBlockIds: Id[]): AskDone {
  const limit = planOf(state.plan).aiPerDay;
  return { remaining: Math.max(0, limit - state.used), limit, grounded: sourceBlockIds.length > 0, sourceBlockIds };
}

/** 가짜 주문: 금액은 요금제 표에서 (서버와 같은 규칙 — 화면이 금액을 정하지 않는다) */
export function mockOrder(state: MockBillingState, plan: PaidPlanId, orderId: string): { state: MockBillingState; order: { orderId: string; orderName: string; amount: number; customerKey: string; mock: true } } {
  const p = planOf(plan);
  if (p.id === 'free') throw new Error('살 수 없는 요금제예요.');
  return {
    state: { ...state, orders: { ...state.orders, [orderId]: { plan, amount: p.price, paid: false } } },
    order: { orderId, orderName: `WingWing ${p.name} ${MOCK_PASS_DAYS}일 이용권`, amount: p.price, customerKey: 'mock-customer-key-0000000000', mock: true },
  };
}

/** 가짜 승인: 서버와 같은 규칙 — 금액이 주문과 다르면 거절, 같은 주문은 한 번만 켠다, 같은 요금제를 이어 사면 끝에서 이어진다 */
export function mockConfirm(state: MockBillingState, input: { orderId: string; amount: number }, nowIso: string): { state: MockBillingState; already: boolean } {
  const order = state.orders?.[input.orderId];
  if (!order) throw new Error('주문을 찾지 못했어요.');
  if (order.paid) return { state, already: true };
  if (input.amount !== order.amount) throw new Error('결제 금액이 주문과 달라요. 결제를 승인하지 않았어요.');
  const orders = { ...state.orders, [input.orderId]: { ...order, paid: true } };
  // 더 높은 이용권을 쓰는 중에 낮은 것을 사면 지금 것이 그대로 이긴다 (서버: 겹치면 높은 쪽) — 가짜 상태는 이용권을 하나만 들고 있어 낮은 쪽은 적지 않는다
  const rank = (id: PlanId) => MOCK_PLANS.findIndex((p) => p.id === id);
  if (rank(order.plan) < rank(state.plan)) return { state: { ...state, orders }, already: false };
  const from = state.plan === order.plan && state.endsAt ? Math.max(Date.parse(state.endsAt), Date.parse(nowIso)) : Date.parse(nowIso);
  return { state: { ...state, plan: order.plan, endsAt: new Date(from + MOCK_PASS_DAYS * 86_400_000).toISOString(), orders }, already: false };
}
