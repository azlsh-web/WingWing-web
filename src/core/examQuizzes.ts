import type { Exam, Id, Quiz, TreeNodeRow } from '../types/schema';
import { currentExam } from './insights';
import { buildTree, examScopeTree, unitsInScope } from './tree';

/** 묻는 단원(대표 단원 + 덮는 단원)이 모두 시험 범위 안인가 */
export const inExamScope = (quiz: Pick<Quiz, 'nodeId' | 'coveredNodeIds'>, examUnitIds: ReadonlySet<Id>) =>
  [quiz.nodeId, ...quiz.coveredNodeIds].every((id) => examUnitIds.has(id));

/** 시험 범위 단원의 문제만 남긴다 — 묻는 단원이 하나라도 범위 밖이면 뺀다. 저장된 풀이 기록은 원본에 유지한다.
 * 시험 범위 하나로만 거른다 — '시험 제외' 표시 · 수업에서 뺀 가지로는 거르지 않는다 (사용자 2026-12-01) */
// 본문을 아직 안 받은 스냅숏(과목 화면)에도 쓴다 — 묻는 단원만 본다
export function withExamQuizzes<T extends { quizzes: Pick<Quiz, 'nodeId' | 'coveredNodeIds'>[] }>(snap: T, examUnitIds: ReadonlySet<Id>): T {
  const quizzes = snap.quizzes.filter((quiz) => inExamScope(quiz, examUnitIds));
  return quizzes.length === snap.quizzes.length ? snap : { ...snap, quizzes };
}

/** 지금 시험(currentExam)의 범위 단원. 범위를 안 골랐으면 모든 단원 — 과목 화면(scopeTree → scopeUnitIds)과 같은 계산.
 * 과목 전체를 받지 않는 홈 요약도 이것으로 문제집과 같은 범위를 센다 */
export function examUnitIds(nodes: TreeNodeRow[], exams: Exam[], now?: number): Set<Id> {
  const scope = examScopeTree(buildTree(nodes), currentExam(exams, now)?.scopeNodeIds);
  return new Set(unitsInScope(scope).map((unit) => unit.id));
}
