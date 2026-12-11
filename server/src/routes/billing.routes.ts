import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import * as controller from "../controllers/billing.controller";
// 요금제 · 이용권 (11주차 "수익화"). 숫자는 서버의 config/plans.ts 한 곳에서만 나온다 — 화면은 이 응답으로 그린다
const router = Router();
router.get("/", isAuthenticated, requireApproved, controller.get);
export default router;
