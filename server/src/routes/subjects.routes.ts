import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import * as controller from "../controllers/subjects.controller";
import { limits } from "../middleware/security.middleware";
// 과목 열람과 그 과목의 내 기록 — 열람 권한이 있는 사람(아주대 계정 또는 관리자, 승인 없음)
const router = Router();
router.use(isAuthenticated, requireApproved);
router.get("/", controller.list);
router.get("/:id/snapshot", controller.snapshot);
router.post("/:id/signed-url", controller.signedUrl);
router.get("/:id/marks", controller.listMarks);
router.post("/:id/marks", controller.addMark);
router.get("/:id/notes", controller.listNotes);
router.post("/:id/notes", controller.createNote);
router.post("/:id/notes/upload-url", limits.upload, controller.noteUploadUrl); // 내 포스트잇 그림 올릴 곳
router.post("/:id/my-quizzes", controller.addMyQuizzes); // 내가 만든 문제 저장 (나만 보임)
export default router;
