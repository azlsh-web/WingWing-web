import asyncHandler from "../utils/asyncHandler";
import * as billing from "../services/billing.service";

// 요금제 표 + 지금 내 요금제 (내 것만 — 서비스가 req.auth.id로 읽는다)
export const get = asyncHandler(async (req, res) => {
  res.json({ data: await billing.getBilling(req.auth!) });
});
