/**
 * 내 요금제 — 이용권(subscriptions) 중 지금 살아 있는 것에서 가장 높은 요금제.
 * 끝난 이용권을 "무료로 내리는" 작업은 없다: 읽을 때 끝 시각과 지금을 견줄 뿐이라, 끝나는 순간 저절로 무료가 된다.
 * 이용권이 끝나 과목 수 · 용량이 한도를 넘어도 이미 있는 것은 지우지 않는다 — 새로 만들기 · 올리기만 막힌다(한도를 볼 때만 이 값을 쓰므로).
 */
import { PASS_DAYS, PLAN_ORDER, PLANS, type Plan, type PlanId } from "../config/plans";
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import { aiConfig } from "../utils/gemini";
import { payState } from "../utils/toss";

type PassRow = { plan: string; starts_at: string; ends_at: string };

export interface CurrentPlan {
  plan: PlanId;
  /** 이 요금제가 끝나는 때 (같은 요금제를 이어서 샀으면 맨 마지막). 무료는 null */
  endsAt: string | null;
}

const rank = (plan: string) => PLAN_ORDER.indexOf(plan as PlanId);

/** 순수 계산 — 이용권 줄들과 지금 시각에서 내 요금제를 고른다 */
export function pickPlan(rows: PassRow[], now: number): CurrentPlan {
  const alive = rows.filter((r) => rank(r.plan) > 0 && Date.parse(r.ends_at) > now);
  const active = alive.filter((r) => Date.parse(r.starts_at) <= now);
  if (!active.length) return { plan: "free", endsAt: null };
  const plan = active.reduce<string>((best, r) => (rank(r.plan) > rank(best) ? r.plan : best), "free") as PlanId;
  // 같은 요금제를 미리 이어서 산 이용권(시작이 아직 안 된 것)까지 더한 끝
  const end = Math.max(...alive.filter((r) => r.plan === plan).map((r) => Date.parse(r.ends_at)));
  return { plan, endsAt: new Date(end).toISOString() };
}

export async function currentPlan(userId: string, now = Date.now()): Promise<CurrentPlan> {
  // 한 사람의 이용권은 몇 줄뿐이다 — 최근 것만 읽어 시각은 여기서 견준다
  const { data, error } = await getSupabase().from("subscriptions").select("plan, starts_at, ends_at").eq("user_id", userId).order("ends_at", { ascending: false }).limit(24);
  // 표가 아직 없으면(코드가 migration보다 먼저 배포됨) 모두 무료로 — 과목 만들기 · 올리기가 500으로 막히지 않게
  if (error && error.code !== "PGRST205") throwDatabaseError(error);
  return pickPlan((data ?? []) as PassRow[], now);
}

/** 그 사람의 요금제 한도 */
export async function planOf(userId: string): Promise<Plan> {
  return PLANS[(await currentPlan(userId)).plan];
}

/** 요금제 화면 · 물어보기 칸이 받는 것: 요금제 표 + 지금 내 요금제 + 오늘 AI를 몇 번 썼나. 숫자는 config/plans.ts에서만 나온다 */
export async function getBilling(user: AppUser) {
  const [current, used] = await Promise.all([currentPlan(user.id), usedToday(user.id)]);
  // 관리자도 하루 상한은 둔다(프로와 같은 값) — 비용 상한은 누구에게나 있다
  const limit = user.userType === "admin" ? PLANS.pro.aiPerDay : PLANS[current.plan].aiPerDay;
  return {
    plans: PLAN_ORDER.map((id) => PLANS[id]),
    passDays: PASS_DAYS,
    current,
    // 관리자는 요금제와 따로 돈다(과목 수 제한 없음 · AI 하루 상한은 위 limit) — 화면이 '무료' 대신 '관리자'로 보이게 (2026-12-13)
    admin: user.userType === "admin",
    // ready = 서버에 AI 키가 있는가. 없으면 화면은 "준비 중"으로 보여 준다 (키 값은 나가지 않는다)
    ai: { ready: aiConfig() !== null, usedToday: used, limit },
    // ready = 서버에 테스트 결제 키가 있는가. 없거나 라이브 키면 화면은 "준비 중"
    pay: { ready: payState() === "ready" },
  };
}

/** 오늘(한국 시간) 쓴 횟수 — 화면의 "남은 횟수". 세는 쪽(take_ai_use)과 같은 날짜 경계 */
export async function usedToday(userId: string, now = Date.now()): Promise<number> {
  const day = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
  const { data, error } = await getSupabase().from("ai_usage").select("count").eq("user_id", userId).eq("day", day).maybeSingle();
  // 표가 아직 없으면(migration 전) 0번 — 요금제 화면이 막히지 않게
  if (error && error.code !== "PGRST205") throwDatabaseError(error);
  return Number((data as { count?: number } | null)?.count ?? 0);
}
