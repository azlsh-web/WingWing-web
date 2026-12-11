import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import { limits } from "../middleware/security.middleware";
import * as controller from "../controllers/ask.controller";
// AI에게 물어보기 — 그 과목을 볼 수 있는 사람만(서비스의 requireRead). 하루 횟수는 DB에 세고, limits.ask는 짧은 시간의 연속 호출만 막는다
const router = Router();
router.post("/:quizId/ask", isAuthenticated, requireApproved, limits.ask, controller.askQuiz);
export default router;
