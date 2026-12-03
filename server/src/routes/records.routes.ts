import { Router } from "express";
import { isAuthenticated, requireApproved } from "../middleware/auth.middleware";
import * as controller from "../controllers/subjects.controller";
// 과목 밖 주소로 쓰는 내 기록 (풀이·메모·펜 지우기·포스트잇 고치기). user_id는 req.auth.id로만 정한다
const guard = [isAuthenticated, requireApproved];
export const attemptsRouter = Router().post("/", ...guard, controller.addAttempt);
export const quizStatesRouter = Router().put("/:quizId", ...guard, controller.saveQuizState);
export const quizMemosRouter = Router()
  .put("/:id", ...guard, controller.saveQuizMemo)
  .delete("/:id", ...guard, controller.deleteQuizMemo);
export const marksRouter = Router().delete("/", ...guard, controller.deleteMarks);
// 내 문제: 공유 신청·취소, 빼기(은퇴) — 만든 사람만
export const myQuizzesRouter = Router()
  .put("/:quizId/share", ...guard, controller.setMyQuizShare)
  .post("/:quizId/retire", ...guard, controller.retireMyQuiz)
  .post("/:quizId/report", ...guard, controller.reportQuiz); // 🚩 신고: 누구나, 어느 문제든
export const notesRouter = Router()
  .patch("/:id", ...guard, controller.updateNote)
  .delete("/:id", ...guard, controller.deleteNote);
