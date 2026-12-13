import { Router } from "express";
import { isAuthenticated, requireAdmin, requireMaker } from "../middleware/auth.middleware";
import * as controller from "../controllers/admin.controller";
import * as people from "../controllers/people.controller";
import { limits } from "../middleware/security.middleware";
import { clearSnapshotCache } from "../services/subjects.service";
// 과목 주인의 쓰기 — 기능별 엔드포인트. 주인 = 아주대 계정 누구나(2026-12-08, 만들기 신청 · 승인 없앰) 또는 관리자.
// 서비스가 "내 과목인가"(requireOwn)를 다시 확인한다. 주소는 예전 그대로 /api/admin (화면 통로를 바꾸지 않게)
const router = Router();
router.use(isAuthenticated, requireMaker);
// 과목 글을 고치는 요청이 끝나면 서버가 들고 있던 과목 사본을 지운다 (subjects.service의 clearSnapshotCache).
// 로그인 · 만들기 권한을 통과한 쓰기만 — 거절된 요청(4xx)은 아무것도 바꾸지 않았으므로 두고, 5xx는 반쯤 바뀌었을 수 있어 지운다
router.use((req, res, next) => {
  if (req.method !== "GET") res.on("finish", () => { if (res.statusCode < 400 || res.statusCode >= 500) clearSnapshotCache(); });
  next();
});

router.get("/subjects/all", requireAdmin, controller.listAllSubjects); // 🛠 누가 어떤 과목을 갖고 있나 (비공개 포함)
router.post("/subjects", controller.createSubject);
router.put("/subjects/order", controller.reorderSubjects);
router.patch("/subjects/:id", controller.updateSubject); // 과목 정보 · 내 과목 공개 내리기(공개 켜기는 신청)
// 공개 신청 → 관리자 승인 (2026-12-08). 신청·취소는 주인(서비스가 확인), 목록·승인·거절은 관리자
router.post("/subjects/:id/publish-request", limits.request, controller.requestPublish);
router.delete("/subjects/:id/publish-request", controller.cancelPublishRequest);
router.get("/publish-requests", requireAdmin, controller.listPublishRequests);
router.post("/subjects/:id/publish/approve", requireAdmin, controller.approvePublish);
router.post("/subjects/:id/publish/reject", requireAdmin, controller.rejectPublish);
router.put("/subjects/:id/owner", requireAdmin, controller.setSubjectOwner); // 🛠 과목 주인 바꾸기 (관리자만)
router.delete("/subjects/:id", controller.deleteSubject);
router.get("/subjects/:id/storage", controller.getSubjectStorage); // 저장 공간 (주인·관리자, 서비스가 확인)
router.put("/subjects/:id/storage-limit", requireAdmin, controller.setStorageLimit); // 🛠 과목 용량 한도 (관리자만)
// 함께 만드는 사람 (2026-12-12 역할 층): 목록은 주인 · 함께 만드는 사람, 넣기는 주인, 빼기는 주인 · 본인(나가기) — 서비스가 확인
router.get("/subjects/:id/members", people.listSubjectMembers);
router.post("/subjects/:id/members", limits.invite, people.addSubjectMember);
router.delete("/subjects/:id/members/:userId", limits.save, people.removeSubjectMember);
router.put("/subjects/:id/group", limits.save, people.setSubjectGroup); // 내 과목을 내 그룹에 넣기 · 빼기 (주인)

router.post("/subjects/:id/exams", controller.saveChild("exams"));
router.delete("/exams/:id", controller.deleteChild("exams"));
router.post("/subjects/:id/class-events", controller.saveChild("class-events"));
router.delete("/class-events/:id", controller.deleteChild("class-events"));
router.post("/subjects/:id/lectures", controller.saveChild("lectures"));
router.delete("/lectures/:id", controller.deleteChild("lectures"));

router.put("/subjects/:id/nodes/order", controller.reorderNodes); // 목차 순서 (같은 부모 아래 형제 전부)
router.patch("/nodes/:id", controller.renameNode);
router.delete("/nodes/:id", controller.deleteNode);
router.post("/nodes/:id/postits", controller.createPostit);
router.get("/blocks/:id/revisions", controller.listRevisions);
router.post("/blocks/:id/revisions", controller.saveRevision);
router.delete("/blocks/:id", controller.deleteBlock);
router.post("/quizzes/:id/retire", controller.retireQuiz);
// 내 과목 문제의 공유 신청 검토·🚩 신고 처리 — 만든 사람(서비스가 내 과목만 고른다, 2026-11-16 역할 정리)
router.get("/quiz-requests", controller.listQuizRequests);
router.post("/quizzes/:id/review", controller.reviewQuiz);
// 🚩 신고된 문제
router.get("/quiz-reports", controller.listQuizReports);
router.post("/quiz-reports/:id/resolve", controller.resolveQuizReport);
// 👁 이 사람으로 보기 — 그 사람의 스냅숏·펜·포스트잇을 읽기만 (내 과목)
router.get("/users/:userId/subjects/:subjectId/snapshot", requireAdmin, controller.snapshotAs);
router.get("/users/:userId/subjects/:subjectId/marks", requireAdmin, controller.marksAs);
router.get("/users/:userId/subjects/:subjectId/notes", requireAdmin, controller.notesAs);
router.get("/users/:userId/subjects/:subjectId/edits", requireAdmin, controller.editsAs);

router.get("/subjects/:id/workbench", controller.getWorkbench); // 🪄 만들기 작업대
router.put("/subjects/:id/workbench", controller.saveWorkbench);
router.post("/subjects/:id/apply", controller.applyPlan);
router.post("/subjects/:id/kept", controller.keptOnReapply); // 다시 반영 미리보기: 기록이 달려 남을 블록·단원
router.get("/subjects/:id/apply-jobs", controller.listApplyJobs);
router.post("/apply-jobs/:id/undo", controller.undoApplyJob);

router.post("/subjects/:id/materials/upload-urls", limits.upload, controller.materialUploadUrls);
router.post("/subjects/:id/materials", controller.createMaterial);
router.get("/materials/:id/pages", controller.materialPages);
router.put("/materials/:id/pages", limits.save, controller.saveMaterialPages); // 글자 인식 쪽 글·받은 교정
router.patch("/materials/:id", controller.updateMaterial);
router.delete("/materials/:id", controller.deleteMaterial);
router.post("/subjects/:id/assets/upload-url", limits.upload, controller.assetUploadUrl);
router.post("/subjects/:id/assets", controller.createAsset);
router.post("/assets/:id/fill-url", limits.upload, controller.assetFillUrl);
router.post("/assets/:id/filled", controller.assetFilled);
router.post("/subjects/:id/files/remove", controller.removeSubjectFiles);
export default router;
