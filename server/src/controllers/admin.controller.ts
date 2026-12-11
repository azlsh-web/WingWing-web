import asyncHandler from "../utils/asyncHandler";
import * as content from "../services/content.service";
import * as files from "../services/files.service";
import * as myQuizzes from "../services/my-quizzes.service";
import * as presence from "../services/presence.service";
import * as workbench from "../services/workbench.service";
import type { ChildKind } from "../services/content.service";

// 과목
export const createSubject = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await content.createSubject(req.body, req.auth!) });
});
export const listAllSubjects = asyncHandler(async (_req, res) => {
  res.json({ data: await content.listAllSubjects() });
});
export const updateSubject = asyncHandler(async (req, res) => {
  res.json({ data: await content.updateSubject(req.params.id, req.body, req.auth!) });
});
// 공개 신청 (주인) → 승인 · 거절 (관리자) — 2026-12-08
export const requestPublish = asyncHandler(async (req, res) => {
  res.json({ data: await content.requestPublish(req.params.id, req.auth!) });
});
export const cancelPublishRequest = asyncHandler(async (req, res) => {
  res.json({ data: await content.cancelPublishRequest(req.params.id, req.auth!) });
});
export const listPublishRequests = asyncHandler(async (_req, res) => {
  res.json({ data: await content.listPublishRequests() });
});
export const approvePublish = asyncHandler(async (req, res) => {
  res.json({ data: await content.reviewPublish(req.params.id, "approve", req.auth!) });
});
export const rejectPublish = asyncHandler(async (req, res) => {
  res.json({ data: await content.reviewPublish(req.params.id, "reject", req.auth!) });
});
export const getSubjectStorage = asyncHandler(async (req, res) => {
  res.json({ data: await content.getSubjectStorage(req.params.id, req.auth!) });
});
export const setStorageLimit = asyncHandler(async (req, res) => {
  res.json({ data: await content.setStorageLimit(req.params.id, req.body) });
});
export const setSubjectOwner = asyncHandler(async (req, res) => {
  res.json({ data: await content.setSubjectOwner(req.params.id, req.body) });
});
export const deleteSubject =asyncHandler(async (req, res) => {
  await content.deleteSubject(req.params.id, req.auth!);
  res.status(204).send();
});
export const reorderSubjects = asyncHandler(async (req, res) => {
  await content.reorderSubjects(req.body, req.auth!);
  res.status(204).send();
});

// 시험 · 달력 · 수업 기록
export const saveChild = (kind: ChildKind) =>
  asyncHandler(async (req, res) => {
    const { created, row } = await content.saveChild(kind, req.params.id, req.body, req.auth!);
    res.status(created ? 201 : 200).json({ data: row });
  });
export const deleteChild = (kind: ChildKind) =>
  asyncHandler(async (req, res) => {
    await content.deleteChild(kind, req.params.id, req.auth!);
    res.status(204).send();
  });

// 목차 · 블록 · 문제
export const renameNode = asyncHandler(async (req, res) => {
  await content.renameNode(req.params.id, req.body, req.auth!);
  res.status(204).send();
});
export const reorderNodes = asyncHandler(async (req, res) => {
  await content.reorderNodes(req.params.id, req.body, req.auth!);
  res.status(204).send();
});
export const deleteNode = asyncHandler(async (req, res) => {
  await content.deleteNode(req.params.id, req.auth!);
  res.status(204).send();
});
export const listRevisions = asyncHandler(async (req, res) => {
  res.json({ data: await content.listRevisions(req.params.id, req.auth!) });
});
export const saveRevision = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await content.saveRevision(req.params.id, req.body, req.auth!) });
});
export const createPostit = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await content.createPostit(req.params.id, req.body, req.auth!) });
});
export const deleteBlock = asyncHandler(async (req, res) => {
  await content.deleteBlock(req.params.id, req.auth!);
  res.status(204).send();
});
export const retireQuiz = asyncHandler(async (req, res) => {
  await content.retireQuiz(req.params.id, req.auth!);
  res.status(204).send();
});

// 🪄 반영
export const applyPlan = asyncHandler(async (req, res) => {
  res.json({ data: await content.applyPlan(req.params.id, req.body, req.auth!) });
});
export const keptOnReapply = asyncHandler(async (req, res) => {
  res.json({ data: await content.keptOnReapply(req.params.id, req.body, req.auth!) });
});
export const undoApplyJob = asyncHandler(async (req, res) => {
  await content.undoApplyJob(req.params.id, req.auth!);
  res.status(204).send();
});
export const listApplyJobs = asyncHandler(async (req, res) => {
  res.json({ data: await content.listApplyJobs(req.params.id, req.auth!) });
});

// 🪄 만들기 작업대
export const getWorkbench = asyncHandler(async (req, res) => {
  res.json({ data: await workbench.getWorkbench(req.params.id, req.auth!) });
});
export const saveWorkbench = asyncHandler(async (req, res) => {
  res.json({ data: await workbench.saveWorkbench(req.params.id, req.body, req.auth!) });
});

// 자료 · 그림
export const materialUploadUrls = asyncHandler(async (req, res) => {
  res.json({ data: await files.materialUploadUrls(req.params.id, req.body, req.auth!) });
});
export const createMaterial = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await files.createMaterial(req.params.id, req.body, req.auth!) });
});
export const materialPages = asyncHandler(async (req, res) => {
  res.json({ data: await files.materialPages(req.params.id, req.query, req.auth!) });
});
export const saveMaterialPages = asyncHandler(async (req, res) => {
  res.json({ data: await files.saveMaterialPages(req.params.id, req.body, req.auth!) });
});
export const updateMaterial = asyncHandler(async (req, res) => {
  await files.updateMaterial(req.params.id, req.body, req.auth!);
  res.status(204).send();
});
export const deleteMaterial = asyncHandler(async (req, res) => {
  await files.deleteMaterial(req.params.id, req.auth!);
  res.status(204).send();
});
export const assetUploadUrl = asyncHandler(async (req, res) => {
  res.json({ data: await files.assetUploadUrl(req.params.id, req.auth!) });
});
export const createAsset = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await files.createAsset(req.params.id, req.body, req.auth!) });
});
export const assetFillUrl = asyncHandler(async (req, res) => {
  res.json({ data: await files.assetFillUrl(req.params.id, req.auth!) });
});
export const assetFilled = asyncHandler(async (req, res) => {
  res.json({ data: await files.assetFilled(req.params.id, req.auth!) });
});
export const removeSubjectFiles = asyncHandler(async (req, res) => {
  await files.removeSubjectFiles(req.params.id, req.body, req.auth!);
  res.status(204).send();
});

// 친구 문제 공유 신청
export const listQuizRequests = asyncHandler(async (req, res) => {
  res.json({ data: await myQuizzes.listRequests(req.auth!) });
});
export const reviewQuiz = asyncHandler(async (req, res) => {
  await myQuizzes.review(req.params.id, req.body, req.auth!);
  res.status(204).send();
});

// 이 사람으로 보기 (읽기만)
export const snapshotAs = asyncHandler(async (req, res) => {
  res.json({ data: await presence.snapshotAs(req.params.userId, req.params.subjectId, req.auth!) });
});
export const marksAs = asyncHandler(async (req, res) => {
  res.json({ data: await presence.recordsAs("marks", req.params.userId, req.params.subjectId, req.auth!) });
});
export const notesAs = asyncHandler(async (req, res) => {
  res.json({ data: await presence.recordsAs("notes", req.params.userId, req.params.subjectId, req.auth!) });
});
export const editsAs = asyncHandler(async (req, res) => {
  res.json({ data: await presence.recordsAs("edits", req.params.userId, req.params.subjectId, req.auth!) });
});
export const listQuizReports = asyncHandler(async (req, res) => {
  res.json({ data: await myQuizzes.listReports(req.auth!) });
});
export const resolveQuizReport = asyncHandler(async (req, res) => {
  await myQuizzes.resolveReport(req.params.id, req.body, req.auth!);
  res.status(204).send();
});
