/**
 * 요금제 표 — 숫자는 여기 한 곳에만 둔다 (11주차 "수익화", docs/MONETIZATION.md).
 * 화면은 이 표를 GET /api/billing으로 받아 그린다. 화면과 서버의 숫자가 따로 있으면 언젠가 어긋난다.
 *
 * 혜택 셋은 모두 실제로 비용이 드는 곳이다: AI 호출(토큰 요금), 저장 공간(Storage), 과목 수(= 저장 공간 × 개수).
 * - 값(2026-12-12): AI · 쌤 목소리 · 저장 · 고정비를 한 사람 몫으로 나눠 손해 보지 않게 (docs/MONETIZATION.md "값을 정한 계산").
 * - 플러스는 미끼다: 프로와 1,000원 차이인데 혜택이 훨씬 적어서 프로가 싸 보인다.
 * - 프로의 하루 500번은 12시간 동안 2분마다 물어도 닿지 않는 수(사실상 무제한)지만, 한 사람이 비용을 터뜨리지 못하게 상한은 둔다.
 * - 프로의 과목 8개 = 한 학기 6~7과목 + 여유. 용량 2000MB는 과목 용량 칸(subjects.storage_limit_mb)의 최댓값과 같다.
 */
export type PlanId = "free" | "plus" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  /** 30일 이용권 값(원). 화면이 보낸 금액은 믿지 않고 주문을 만들 때 이 값을 쓴다 */
  price: number;
  /** AI에게 물어보기 하루 횟수 */
  aiPerDay: number;
  /** 과목 하나의 저장 용량(MB) */
  storageMb: number;
  /** 만들 수 있는 과목 수 */
  subjects: number;
}

export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "무료", price: 0, aiPerDay: 5, storageMb: 250, subjects: 1 },
  plus: { id: "plus", name: "플러스", price: 11900, aiPerDay: 30, storageMb: 500, subjects: 2 },
  pro: { id: "pro", name: "프로", price: 12900, aiPerDay: 500, storageMb: 2000, subjects: 8 },
};

/** 낮은 것부터. 이용권이 겹치면 높은 쪽을 쓴다 */
export const PLAN_ORDER: PlanId[] = ["free", "plus", "pro"];
/** 살 수 있는 요금제 (무료는 사지 않는다) */
export const PAID_PLANS = ["plus", "pro"] as const;
export type PaidPlanId = (typeof PAID_PLANS)[number];

/** 한 번 결제 = 이만큼 쓰는 이용권. 매달 저절로 빠지는 정기결제가 아니다 (정기결제는 결제사와 별도 계약이 필요하다) */
export const PASS_DAYS = 30;
