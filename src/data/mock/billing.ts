/**
 * mock 모드의 요금제 · AI에게 물어보기 — 서버 없이 화면 개발 · 시연 · e2e가 되게 하는 가짜.
 * 숫자의 기준은 서버(server/src/config/plans.ts)다. 여기는 그 사본이고, billing.test.ts가 두 표가 같은지 견준다.
 * 진짜 AI를 부르지 않는다 — 문제의 해설과 근거 글에서 가짜 답을 지어 조각으로 흘린다.
 */
import type { Id, Quiz } from '../../types/schema';
import type { AskDone, Billing, PlanId, PlanInfo } from '../port';

export const MOCK_PLANS: PlanInfo[] = [
  { id: 'free', name: '무료', price: 0, aiPerDay: 5, storageMb: 250, subjects: 1 },
  { id: 'plus', name: '플러스', price: 4900, aiPerDay: 30, storageMb: 500, subjects: 2 },
  { id: 'pro', name: '프로', price: 5900, aiPerDay: 500, storageMb: 2000, subjects: 8 },
];
export const MOCK_PASS_DAYS = 30;
/** 서버와 같은 길이 제한 (server/src/services/ask.service.ts의 MAX_QUESTION) */
export const MAX_QUESTION = 300;

/** 이 브라우저에만 남는 가짜 상태: 내 이용권과 오늘 쓴 횟수 */
export type MockBillingState = { plan: PlanId; endsAt: string | null; day: string; used: number };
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
  };
}

export function billingOf(state: MockBillingState): Billing {
  return {
    plans: MOCK_PLANS,
    passDays: MOCK_PASS_DAYS,
    current: { plan: state.plan, endsAt: state.endsAt },
    ai: { ready: true, usedToday: state.used, limit: planOf(state.plan).aiPerDay },
  };
}

/** 가짜 답: 문제의 정답 · 해설과 근거 글 첫 줄로 짓는다 (질문은 읽지 않는다 — 진짜 답은 서버가 붙어야 온다) */
export function fakeAnswer(quiz: Quiz, sources: string[]): string {
  const lines = ['연습 모드라서 진짜 AI 대신 **가짜 답**을 보여 드려요.', ''];
  const right = quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex];
  if (right) lines.push(`정답은 **${quiz.answerIndex! + 1}번**(${right.text})이에요.${right.explanation ? ` ${right.explanation}` : ''}`, '');
  if (quiz.explanation?.trim()) lines.push(quiz.explanation.trim(), '');
  const first = sources[0]?.trim().split('\n').find((l) => l.trim());
  if (first) lines.push(`수업 자료에는 이렇게 적혀 있어요: ${first.replace(/^[#\-*\s]+/, '').slice(0, 160)}`);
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
