import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import * as controller from "../controllers/subjects.controller";
import * as resume from "../controllers/resume.controller";
import { limits } from "../middleware/security.middleware";
// 과목 열람과 그 과목의 내 기록 — 열람 권한이 있는 사람(아주대 계정 또는 관리자, 승인 없음)
const router = Router();
router.use(isAuthenticated, requireApproved);
router.get("/", controller.list);
router.get("/public", controller.publicList); // 🔍 공개 과목 담기 판 (지금 공개된 남의 과목 + 담았는지)
router.put("/:id/shelf", limits.save, controller.addShelf); // 담기 · 빼기 — 내 홈에만
router.delete("/:id/shelf", limits.save, controller.removeShelf);
router.get("/calendars", controller.calendars); // 홈 카드 · 달력 (과목 전체는 /:id/snapshot)
router.get("/home-stats", controller.homeStats); // 홈 요약: 내 풀이 줄 · 지금 쓰는 문제 · 지난 단원 이름 (본인 기록만)
router.get("/:id/snapshot", controller.snapshot); // ?view=study = 문제 본문 · 수업 기록 뺀 것
router.get("/:id/quizzes", controller.quizBodies); // 문제 본문 (과목 화면이 글을 그린 뒤)
router.post("/:id/signed-url", controller.signedUrl);
router.post("/:id/signed-urls", controller.signedUrls); // 그림 여러 장 한 번에
router.get("/:id/marks", controller.listMarks);
router.post("/:id/marks", controller.addMark);
// ✏️ 내 화면 글 (누구 과목이든 나만 고쳐 본다) · 🕘 내 버전. 고칠 때마다 저장하므로 limits.save
router.get("/:id/text-edits", controller.listTextEdits);
router.get("/:id/text-edits/versions", controller.listTextEditVersions);
router.put("/:id/text-edits", limits.save, controller.saveTextEdit);
router.delete("/:id/text-edits", limits.save, controller.deleteTextEdit);
router.get("/:id/notes", controller.listNotes);
router.post("/:id/notes", controller.createNote);
router.post("/:id/notes/upload-url", limits.upload, controller.noteUploadUrl); // 내 포스트잇 그림 올릴 곳
router.post("/:id/my-quizzes", controller.addMyQuizzes); // 내가 만든 문제 저장 (나만 보임)
// ▶ 이어서 (유형마다 고른 값 · 풀던 자리). 문제를 넘길 때마다 저장하므로 limits.request(10분 5번)가 아니라 limits.save
router.get("/:id/resume", resume.list);
router.put("/:id/resume/:format", limits.save, resume.save);
export default router;
