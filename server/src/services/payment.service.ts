/**
 * 테스트 결제 (11주차 "수익화") — 30일 이용권을 토스페이먼츠 결제창으로 산다. 실제 돈은 움직이지 않는다(테스트 키만 받는다).
 *
 * 흐름: ① 주문 만들기(서버가 금액을 정해 적어 둔다) → ② 결제창(토스 화면, 화면 코드가 연다)
 *      → ③ 승인(돌아온 금액을 주문과 견준 뒤 토스 승인 API) → 이용권 30일 · ④ 웹훅(내용을 믿지 않고 토스에 다시 묻는다)
 *
 * 화면이 보낸 요금제 이름만 믿고, 금액은 서버의 요금제 표(config/plans.ts)에서 꺼낸다.
 * 이용권을 켜는 일은 DB 함수(grant_pass)가 주문 줄을 잠그고 한다 — 승인이 두 번 와도, 웹훅과 겹쳐도 한 번만.
 */
import { randomUUID } from "node:crypto";
import { PAID_PLANS, PASS_DAYS, PLANS } from "../config/plans";
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { intField, objectBody, oneOf } from "../utils/input";
import { TossError, confirmPayment, customerKeyOf, getPayment, payState, verifyWebhook, type TossPayment } from "../utils/toss";
import { currentPlan } from "./billing.service";

export const PAY_NOT_READY = "결제는 준비 중이에요.";
const PAY_REFUSED = "지금은 테스트 결제만 받아요.";

type OrderRow = { order_id: string; user_id: string; plan: "plus" | "pro"; amount: number; status: "ready" | "paid" | "canceled"; payment_key: string | null };
const ORDER_ID = /^[A-Za-z0-9_-]{6,64}$/;
const PAYMENT_KEY = /^[A-Za-z0-9_-]{1,200}$/;

function requireReady() {
  const state = payState();
  if (state === "refused") {
    // 키 값은 찍지 않는다 — 무엇이 잘못됐는지만
    console.error("[결제] TOSS_SECRET_KEY가 테스트 시크릿 키(test_sk_)가 아니라서 결제를 받지 않습니다.");
    throw new HttpError(503, PAY_REFUSED);
  }
  if (state !== "ready") throw new HttpError(503, PAY_NOT_READY);
}

function key(value: unknown, pattern: RegExp, what: string): string {
  if (typeof value !== "string" || !pattern.test(value)) throw new HttpError(400, `${what} 값이 올바르지 않아요.`);
  return value;
}

async function findOrder(orderId: string): Promise<OrderRow | null> {
  const { data, error } = await getSupabase().from("payment_orders").select("order_id, user_id, plan, amount, status, payment_key").eq("order_id", orderId).maybeSingle();
  if (error) throwDatabaseError(error);
  return data as OrderRow | null;
}

/** ① 주문 만들기. 금액은 서버의 요금제 표에서 — 화면이 보낸 금액은 받지도 않는다 */
export async function createOrder(user: AppUser, body: unknown) {
  const input = objectBody(body);
  if (Object.keys(input).some((k) => k !== "plan")) throw new HttpError(400, "요금제(plan)만 보낼 수 있어요.");
  const plan = PLANS[oneOf(input.plan, "plan", PAID_PLANS)];
  requireReady();
  const orderId = `ww_${randomUUID().replaceAll("-", "")}`;
  const { error } = await getSupabase().from("payment_orders").insert({ order_id: orderId, user_id: user.id, plan: plan.id, amount: plan.price });
  if (error) throwDatabaseError(error);
  return { orderId, orderName: `WingWing ${plan.name} ${PASS_DAYS}일 이용권`, amount: plan.price, customerKey: customerKeyOf(user.id) };
}

/** 토스가 승인했다고 한 결제가 정말 이 주문의 것인가 */
function matches(payment: TossPayment, order: OrderRow): boolean {
  return payment.orderId === order.order_id && payment.status === "DONE" && payment.totalAmount === order.amount;
}

async function grant(order: OrderRow, paymentKey: string) {
  const { data, error } = await getSupabase().rpc("grant_pass", { p_order_id: order.order_id, p_payment_key: paymentKey, p_days: PASS_DAYS });
  if (error) throwDatabaseError(error);
  return ((data ?? []) as { granted: boolean }[])[0]?.granted === true;
}

/** 토스의 거절을 쉬운 안내로. 토스의 원문 · 코드는 사용자에게 가지 않는다(코드는 서버 로그에만) */
function failure(e: unknown): HttpError {
  if (!(e instanceof TossError)) return new HttpError(502, "결제를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  console.error(`[결제] 토스 응답 status=${e.status} code=${e.code}`);
  if (e.status === 401 || e.status === 403) return new HttpError(503, PAY_NOT_READY);
  if (e.status >= 400 && e.status < 500) return new HttpError(400, "결제를 승인하지 못했어요. 처음부터 다시 결제해 주세요.");
  return new HttpError(502, "결제 회사의 답을 받지 못했어요. 잠시 뒤 다시 확인해 주세요.");
}

/** ③ 승인. 결제창에서 돌아온 값(paymentKey · orderId · amount)을 화면이 그대로 보낸다 */
export async function confirmOrder(user: AppUser, body: unknown) {
  const input = objectBody(body);
  const paymentKey = key(input.paymentKey, PAYMENT_KEY, "결제 키");
  const orderId = key(input.orderId, ORDER_ID, "주문 번호");
  const amount = intField(input.amount, "amount", 1, 100_000_000);
  requireReady();
  const order = await findOrder(orderId);
  // 남의 주문은 없는 것처럼
  if (!order || order.user_id !== user.id) throw new HttpError(404, "주문을 찾지 못했어요.");
  // 이미 켜진 주문(새로 고침 · 두 번 누름)은 토스를 다시 부르지 않고 지금 요금제만 알려 준다
  if (order.status === "paid") return { ...(await currentPlan(user.id)), already: true };
  if (order.status !== "ready") throw new HttpError(409, "취소된 주문이에요.");
  // 결제창에서 돌아온 주소의 금액은 브라우저가 고칠 수 있다. 주문을 만들 때 서버가 적어 둔 금액과 다르면 승인을 청하지 않는다
  if (amount !== order.amount) throw new HttpError(400, "결제 금액이 주문과 달라요. 결제를 승인하지 않았어요.");

  let payment: TossPayment;
  try {
    payment = await confirmPayment({ paymentKey, orderId: order.order_id, amount: order.amount });
  } catch (e) {
    // 앞선 요청이 이미 승인까지 갔는데 우리 쪽 기록만 못 한 경우 — 조회로 확인해 이어 간다
    if (e instanceof TossError && (e.code === "ALREADY_PROCESSED_PAYMENT" || e.code === "ALREADY_COMPLETED_PAYMENT")) {
      payment = await getPayment(paymentKey).catch((again: unknown) => { throw failure(again); });
    } else throw failure(e);
  }
  if (!matches(payment, order)) {
    console.error(`[결제] 승인 결과가 주문과 다름 status=${payment.status}`);
    throw new HttpError(502, "결제를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
  await grant(order, payment.paymentKey);
  return { ...(await currentPlan(user.id)), already: false };
}

/**
 * ④ 웹훅 (로그인 없이 열려 있는 주소). 본문은 누구나 지어 보낼 수 있으므로 "어느 결제인지"만 읽고, 상태와 금액은 토스에 다시 물어 본다.
 * - 승인됨(DONE)인데 우리 주문이 아직 ready면 이용권을 켠다 (승인 직후 서버가 죽어 기록을 못 한 경우를 메운다)
 * - 취소됨이면 그 주문의 이용권을 끝낸다 (취소는 토스 화면에서만 할 수 있어, 서버는 웹훅으로만 알게 된다)
 * 우리 주문이 아니거나 볼 것이 없으면 조용히 200 — 토스가 같은 것을 계속 다시 보내지 않게.
 */
export async function handleWebhook(rawBody: string | undefined, headers: { signature?: string; sentAt?: string }, body: unknown): Promise<"granted" | "revoked" | "ignored"> {
  if (payState() !== "ready") return "ignored";
  const secret = process.env.TOSS_WEBHOOK_SECRET?.trim();
  if (secret && !verifyWebhook(rawBody ?? "", headers.signature, headers.sentAt, secret)) throw new HttpError(401, "서명이 올바르지 않아요.");
  const event = (body && typeof body === "object" ? body : {}) as { eventType?: unknown; data?: { paymentKey?: unknown } };
  const paymentKey = event.data?.paymentKey;
  if (event.eventType !== "PAYMENT_STATUS_CHANGED" || typeof paymentKey !== "string" || !PAYMENT_KEY.test(paymentKey)) return "ignored";

  let payment: TossPayment;
  try {
    payment = await getPayment(paymentKey);
  } catch (e) {
    // 없는 결제 키(지어낸 웹훅)는 버리고, 토스가 잠깐 안 되는 것이면 실패로 답해 다시 보내게 한다
    if (e instanceof TossError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) return "ignored";
    throw failure(e);
  }
  if (!ORDER_ID.test(payment.orderId)) return "ignored";
  const order = await findOrder(payment.orderId);
  if (!order) return "ignored";
  if (order.status === "ready" && matches(payment, order)) return (await grant(order, payment.paymentKey)) ? "granted" : "ignored";
  if (order.status === "paid" && order.payment_key === payment.paymentKey && (payment.status === "CANCELED" || payment.status === "PARTIAL_CANCELED")) {
    const { data, error } = await getSupabase().rpc("revoke_pass", { p_order_id: order.order_id });
    if (error) throwDatabaseError(error);
    return data === true ? "revoked" : "ignored";
  }
  return "ignored";
}
