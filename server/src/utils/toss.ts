/**
 * 토스페이먼츠 API를 서버에서 부른다 (11주차 "수익화" — 테스트 결제).
 *
 * - 시크릿 키는 서버 환경 변수 TOSS_SECRET_KEY에만 있다. 화면에는 클라이언트 키(VITE_TOSS_CLIENT_KEY)만 간다.
 * - **테스트 시크릿 키(test_sk_)만 받는다.** 라이브 키(live_sk_)가 들어 있으면 결제를 열지 않는다 —
 *   이 사이트는 사업자 계약 · 환불 절차 · 약관이 없어서, 실제 돈이 움직이면 안 된다 (docs/MONETIZATION.md).
 * - 쓰는 주소 (공식 문서 2026-12-11 확인: https://docs.tosspayments.com/reference , https://docs.tosspayments.com/reference/using-api/authorization)
 *   승인 POST /v1/payments/confirm { paymentKey, orderId, amount } · 조회 GET /v1/payments/{paymentKey}
 *   인증: Authorization: Basic base64("시크릿키:"). 승인에는 Idempotency-Key(주문 번호)를 붙여 같은 요청이 두 번 가도 한 번만 처리되게 한다.
 * - 공식 SDK가 아니라 fetch를 쓰는 이유는 gemini.ts와 같다 (주소 둘, 의존성을 늘리지 않는다).
 * - 로그에는 상태 코드와 토스의 오류 코드만 남긴다. 키 · 결제 키 · 본문은 찍지 않는다.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.tosspayments.com/v1/payments";
const TIMEOUT_MS = 15_000;

export type PayState = "ready" | "missing" | "refused";

/** 시크릿 키의 상태. ready가 아니면 결제 주소는 503을 준다 */
export function payState(env: NodeJS.ProcessEnv = process.env): PayState {
  const key = env.TOSS_SECRET_KEY?.trim();
  if (!key || key.includes("replace_with")) return "missing";
  // 결제창(API 개별 연동)의 테스트 시크릿 키만. 라이브 키 · 다른 연동 방식의 키는 받지 않는다
  return key.startsWith("test_sk_") ? "ready" : "refused";
}
const secretKey = (env: NodeJS.ProcessEnv = process.env) => env.TOSS_SECRET_KEY!.trim();

/** 토스가 돌려주는 결제 정보 중 우리가 보는 것 */
export interface TossPayment {
  paymentKey: string;
  orderId: string;
  /** READY · IN_PROGRESS · WAITING_FOR_DEPOSIT · DONE · CANCELED · PARTIAL_CANCELED · ABORTED · EXPIRED */
  status: string;
  totalAmount: number;
}

/** 토스의 거절 · 실패. code는 토스의 오류 코드(예: REJECT_CARD_PAYMENT), 연결 실패는 status 0 */
export class TossError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(`toss ${status} ${code}`);
    this.name = "TossError";
    this.status = status;
    this.code = code;
  }
}

async function call(path: string, init: RequestInit): Promise<TossPayment> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Basic ${Buffer.from(`${secretKey()}:`).toString("base64")}`, ...(init.headers as Record<string, string> | undefined) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new TossError(0, "NETWORK");
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) throw new TossError(res.status, typeof json?.code === "string" ? json.code.slice(0, 80) : "UNKNOWN");
  const payment = { paymentKey: json?.paymentKey, orderId: json?.orderId, status: json?.status, totalAmount: json?.totalAmount };
  if (typeof payment.paymentKey !== "string" || typeof payment.orderId !== "string" || typeof payment.status !== "string" || typeof payment.totalAmount !== "number") {
    throw new TossError(res.status, "BAD_RESPONSE");
  }
  return payment as TossPayment;
}

/** 결제 승인 — 이 요청이 성공해야 실제로 결제가 끝난다(인증 뒤 10분 안에) */
export function confirmPayment(input: { paymentKey: string; orderId: string; amount: number }): Promise<TossPayment> {
  return call("/confirm", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": input.orderId }, body: JSON.stringify(input) });
}

/** 결제 조회 — 웹훅 내용을 믿지 않고 여기서 다시 묻는다 */
export function getPayment(paymentKey: string): Promise<TossPayment> {
  return call(`/${encodeURIComponent(paymentKey)}`, { method: "GET" });
}

/** 토스에 넘기는 구매자 키: 사용자 id를 그대로 주지 않고 시크릿 키로 서명한 값 (22자 이상 · 추측할 수 없는 값이어야 한다는 문서 규칙) */
export function customerKeyOf(userId: string): string {
  return createHmac("sha256", secretKey()).update(`customer:${userId}`).digest("base64url");
}

/**
 * 웹훅 서명 검사 (https://docs.tosspayments.com/guides/v2/webhook): `본문:전송시각`을 보안 키로 HMAC-SHA256 한 값이
 * tosspayments-webhook-signature 헤더의 v1: 값(base64) 가운데 하나와 같아야 한다. 전송 시각이 5분 넘게 어긋나면 받지 않는다.
 * 보안 키(TOSS_WEBHOOK_SECRET)가 없으면 이 검사는 건너뛰고, 어느 쪽이든 결제 조회로 다시 확인한다.
 */
export function verifyWebhook(rawBody: string, signature: string | undefined, sentAt: string | undefined, secret: string, now = Date.now()): boolean {
  if (!signature || !sentAt) return false;
  const at = /^\d+$/.test(sentAt) ? Number(sentAt) * (sentAt.length <= 10 ? 1000 : 1) : Date.parse(sentAt);
  if (Number.isFinite(at) && Math.abs(now - at) > 5 * 60_000) return false;
  const expected = createHmac("sha256", secret).update(`${rawBody}:${sentAt}`).digest();
  return signature.split(",").some((part) => {
    const value = part.trim();
    if (!value.startsWith("v1:")) return false;
    const given = Buffer.from(value.slice(3), "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
