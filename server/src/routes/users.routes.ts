import { Router } from "express";
import { isAuthenticated, requireAdmin, requireApproved } from "../middleware/auth.middleware";
import * as controller from "../controllers/users.controller";
const router = Router();
router.use(isAuthenticated);
router.get("/profile", controller.profile);
router.put("/profile", controller.updateProfile);
router.delete("/account", controller.deactivate);
router.get("/all", requireAdmin, controller.list);
router.post("/presence", controller.touch); // 접속 상태 알리기 (로그인한 누구나, 자기 것만)
router.get("/presence", requireApproved, controller.online); // 접속 현황: 지금 접속 중인 사람의 닉네임 · 과목 · 단원 (아주대 계정)
// 미리 승인 명단: 명단의 이메일은 첫 로그인 때 🪄 만들기 권한이 생긴다(auth.middleware)
router.get("/invites", requireAdmin, controller.listInvites);
router.post("/invites", requireAdmin, controller.addInvites);
router.delete("/invites/:email", requireAdmin, controller.removeInvite);
router.put("/:userId/type", requireAdmin, controller.changeType);
export default router;
