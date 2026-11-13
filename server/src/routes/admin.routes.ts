import { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import * as controller from "../controllers/admin.controller";
// 관리자 쓰기 — 기능별 엔드포인트. 서비스가 "내 과목인가"를 다시 확인한다
const router = Router();
router.use(isAuthenticated, requireAdmin);

router.post("/subjects", controller.createSubject);
router.put("/subjects/order", controller.reorderSubjects);
router.patch("/subjects/:id", controller.updateSubject); // 과목 정보 · 공개(published)
router.delete("/subjects/:id", controller.deleteSubject);

router.post("/subjects/:id/exams", controller.saveChild("exams"));
router.delete("/exams/:id", controller.deleteChild("exams"));
router.post("/subjects/:id/class-events", controller.saveChild("class-events"));
router.delete("/class-events/:id", controller.deleteChild("class-events"));
router.post("/subjects/:id/lectures", controller.saveChild("lectures"));
router.delete("/lectures/:id", controller.deleteChild("lectures"));

router.patch("/nodes/:id", controller.renameNode);
router.delete("/nodes/:id", controller.deleteNode);
router.post("/nodes/:id/postits", controller.createPostit);
router.get("/blocks/:id/revisions", controller.listRevisions);
router.post("/blocks/:id/revisions", controller.saveRevision);
router.delete("/blocks/:id", controller.deleteBlock);
router.post("/quizzes/:id/retire", controller.retireQuiz);
// 친구가 만든 문제의 공유 신청 검토
router.get("/quiz-requests", controller.listQuizRequests);
router.post("/quizzes/:id/review", controller.reviewQuiz);
// 🚩 신고된 문제
router.get("/quiz-reports", controller.listQuizReports);
router.post("/quiz-reports/:id/resolve", controller.resolveQuizReport);
// 👁 이 사람으로 보기 — 그 사람의 스냅숏·펜·포스트잇을 읽기만 (내 과목)
router.get("/users/:userId/subjects/:subjectId/snapshot", controller.snapshotAs);
router.get("/users/:userId/subjects/:subjectId/marks", controller.marksAs);
router.get("/users/:userId/subjects/:subjectId/notes", controller.notesAs);

router.post("/subjects/:id/apply", controller.applyPlan);
router.get("/subjects/:id/apply-jobs", controller.listApplyJobs);
router.post("/apply-jobs/:id/undo", controller.undoApplyJob);

router.post("/subjects/:id/materials/upload-urls", controller.materialUploadUrls);
router.post("/subjects/:id/materials", controller.createMaterial);
router.get("/materials/:id/pages", controller.materialPages);
router.delete("/materials/:id", controller.deleteMaterial);
router.post("/subjects/:id/assets/upload-url", controller.assetUploadUrl);
router.post("/subjects/:id/assets", controller.createAsset);
router.post("/assets/:id/fill-url", controller.assetFillUrl);
router.post("/assets/:id/filled", controller.assetFilled);
router.post("/subjects/:id/files/remove", controller.removeSubjectFiles);
export default router;
