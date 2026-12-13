import asyncHandler from "../utils/asyncHandler";
import * as subjects from "../services/subjects.service";
import * as records from "../services/records.service";
import * as mine from "../services/my-quizzes.service";
import * as home from "../services/home.service";
import { oneOf } from "../utils/input";

// 열람
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await subjects.listSubjects(req.auth!) });
});
// 🔍 공개 과목 담기 (2026-12-08)
export const publicList = asyncHandler(async (req, res) => {
  res.json({ data: await subjects.listPublicSubjects(req.auth!) });
});
export const addShelf = asyncHandler(async (req, res) => {
  await subjects.addToShelf(req.params.id, req.auth!);
  res.status(204).send();
});
export const removeShelf = asyncHandler(async (req, res) => {
  await subjects.removeFromShelf(req.params.id, req.auth!);
  res.status(204).send();
});
export const calendars = asyncHandler(async (req, res) => {
  res.json({ data: await subjects.listCalendars(req.auth!) });
});
// 홈 요약: 내 풀이 줄 + 지금 쓰는 문제 (셈은 화면이 한다)
export const homeStats = asyncHandler(async (req, res) => {
  res.json({ data: await home.homeStats(req.auth!, req.query) });
});
// ?view=study — 과목 화면이 먼저 받는 가벼운 것 (문제 본문은 /:id/quizzes)
export const snapshot = asyncHandler(async (req, res) => {
  const study = req.query.view !== undefined && oneOf(req.query.view, "view", ["study"]) === "study";
  res.json({ data: await (study ? subjects.getStudySnapshot : subjects.getSnapshot)(req.params.id, req.auth!) });
});
export const quizBodies = asyncHandler(async (req, res) => {
  res.json({ data: await subjects.getQuizBodies(req.params.id, req.auth!) });
});
export const signedUrl = asyncHandler(async (req, res) => {
  res.json({ data: { url: await subjects.signedUrl(req.params.id, req.body, req.auth!) } });
});
export const signedUrls = asyncHandler(async (req, res) => {
  res.json({ data: { urls: await subjects.signedUrls(req.params.id, req.body, req.auth!) } });
});

// 자기 기록
export const listMarks = asyncHandler(async (req, res) => {
  res.json({ data: await records.listMarks(req.params.id, req.auth!) });
});
export const addMark = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await records.addMark(req.params.id, req.body, req.auth!) });
});
export const listTextEdits = asyncHandler(async (req, res) => {
  res.json({ data: await records.listTextEdits(req.params.id, req.auth!) });
});
export const saveTextEdit = asyncHandler(async (req, res) => {
  res.json({ data: await records.saveTextEdit(req.params.id, req.body, req.auth!) });
});
export const listTextEditVersions = asyncHandler(async (req, res) => {
  res.json({ data: await records.listTextEditVersions(req.params.id, req.query, req.auth!) });
});
export const deleteTextEdit = asyncHandler(async (req, res) => {
  await records.deleteTextEdit(req.params.id, req.body, req.auth!);
  res.status(204).send();
});
export const deleteMarks = asyncHandler(async (req, res) => {
  await records.deleteMarks(req.body, req.auth!);
  res.status(204).send();
});
export const addAttempt = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await records.addAttempt(req.body, req.auth!) });
});
export const saveQuizState = asyncHandler(async (req, res) => {
  res.json({ data: await records.saveQuizState(req.params.quizId, req.body, req.auth!) });
});
export const saveQuizMemo = asyncHandler(async (req, res) => {
  res.json({ data: await records.saveQuizMemo(req.params.id, req.body, req.auth!) });
});
export const deleteQuizMemo = asyncHandler(async (req, res) => {
  await records.deleteQuizMemo(req.params.id, req.auth!);
  res.status(204).send();
});
export const listNotes = asyncHandler(async (req, res) => {
  res.json({ data: await records.listNotes(req.params.id, req.auth!) });
});
export const createNote = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await records.createNote(req.params.id, req.body, req.auth!) });
});
export const noteUploadUrl = asyncHandler(async (req, res) => {
  res.json({ data: await records.noteUploadUrl(req.params.id, req.auth!) });
});
export const updateNote = asyncHandler(async (req, res) => {
  res.json({ data: await records.updateNote(req.params.id, req.body, req.auth!) });
});
export const deleteNote = asyncHandler(async (req, res) => {
  await records.deleteNote(req.params.id, req.auth!);
  res.status(204).send();
});

// 내가 만드는 문제
export const addMyQuizzes = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await mine.addMyQuizzes(req.params.id, req.body, req.auth!) });
});
export const setMyQuizShare = asyncHandler(async (req, res) => {
  await mine.setShare(req.params.quizId, req.body, req.auth!);
  res.status(204).send();
});
export const retireMyQuiz = asyncHandler(async (req, res) => {
  await mine.retireMine(req.params.quizId, req.auth!);
  res.status(204).send();
});
export const reportQuiz = asyncHandler(async (req, res) => {
  await mine.report(req.params.quizId, req.body, req.auth!);
  res.status(204).send();
});
