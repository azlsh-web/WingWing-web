import asyncHandler from "../utils/asyncHandler";
import * as billing from "../services/billing.service";
import * as payment from "../services/payment.service";

// 요금제 표 + 지금 내 요금제 (내 것만 — 서비스가 req.auth.id로 읽는다)
export const get = asyncHandler(async (req, res) => {
  res.json({ data: await billing.getBilling(req.auth!) });
});

// ① 주문 만들기 — 금액은 서버가 정한다
export const createOrder = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await payment.createOrder(req.auth!, req.body) });
});

// ③ 승인 — 결제창에서 돌아온 값을 주문과 견준 뒤 토스에 승인을 청한다
export const confirm = asyncHandler(async (req, res) => {
  res.json({ data: await payment.confirmOrder(req.auth!, req.body) });
});

// ④ 웹훅 — 토스페이먼츠가 부른다(로그인 없음). 무엇을 했는지는 답에 싣지 않는다
export const webhook = asyncHandler(async (req, res) => {
  const header = (name: string) => { const v = req.headers[name]; return typeof v === "string" ? v : undefined; };
  await payment.handleWebhook((req as { rawBody?: string }).rawBody, { signature: header("tosspayments-webhook-signature"), sentAt: header("tosspayments-webhook-transmission-time") }, req.body);
  res.json({ ok: true });
});
