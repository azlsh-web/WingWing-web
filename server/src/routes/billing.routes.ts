import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import { limits } from "../middleware/security.middleware";
import * as controller from "../controllers/billing.controller";
// 요금제 · 이용권 · 테스트 결제 (11주차 "수익화"). 숫자는 서버의 config/plans.ts 한 곳에서만 나온다 — 화면은 이 응답으로 그린다
const router = Router();
router.get("/", isAuthenticated, requireApproved, controller.get);
// 주문 만들기는 사람이 버튼을 누르는 일 — 자동 반복(주문 줄 쌓기)을 막는다
router.post("/orders", isAuthenticated, requireApproved, limits.pay, controller.createOrder);
// 승인은 성공 화면이 한 번 부르고, 답을 못 받으면 다시 부른다
router.post("/confirm", isAuthenticated, requireApproved, limits.save, controller.confirm);
// 웹훅은 토스페이먼츠가 부른다 — 로그인이 없다. 내용은 믿지 않고 토스에 다시 묻는다(payment.service). IP마다 센다
router.post("/webhook", limits.webhook, controller.webhook);
export default router;
