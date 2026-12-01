import type { Id, SubjectSnapshot } from '../types/schema';

/** 시험 범위 단원의 문제만 남긴다 — 묻는 단원이 하나라도 범위 밖이면 뺀다. 저장된 풀이 기록은 원본에 유지한다.
 * 시험 범위 하나로만 거른다 — '시험 제외' 표시 · 수업에서 뺀 가지로는 거르지 않는다 (사용자 2026-12-01) */
export function withExamQuizzes(snap: SubjectSnapshot, examUnitIds: ReadonlySet<Id>): SubjectSnapshot {
  const quizzes = snap.quizzes.filter((quiz) => [quiz.nodeId, ...quiz.coveredNodeIds].every((id) => examUnitIds.has(id)));
  return quizzes.length === snap.quizzes.length ? snap : { ...snap, quizzes };
}
