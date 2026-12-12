import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import * as controller from "../controllers/people.controller";
import { limits } from "../middleware/security.middleware";
// 자유 그룹 (2026-12-12 역할 층) — 볼 수 있는 사람(아주대 계정 · 관리자) 누구나 만든다.
// 담당 · 그룹 사람인지는 서비스가 본다(people.service requireLeader · requireGroupMember, 아니면 404)
const router = Router();
router.use(isAuthenticated, requireApproved);
router.get("/", controller.listGroups); // 내가 든 그룹 · 사람 · 든 과목
router.post("/", limits.request, controller.createGroup);
router.delete("/:id", limits.save, controller.deleteGroup); // 담당 또는 관리자
router.post("/:id/members", limits.invite, controller.addGroupMember); // 담당
router.delete("/:id/members/:userId", limits.save, controller.removeGroupMember); // 담당 · 본인(나가기)
router.delete("/:id/subjects/:subjectId", limits.save, controller.removeGroupSubject); // 담당
export default router;
