import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import { limits } from "../middleware/security.middleware";
import * as controller from "../controllers/tts.controller";
// 🎧 쌤 목소리 — 부를 때마다(처음 만드는 문장은) 토큰 요금이 드는 일이라 로그인 · 승인 뒤에 limits.tts로 1분 횟수를 좁힌다
const router = Router();
router.post("/", isAuthenticated, requireApproved, limits.tts, controller.speak);
export default router;
