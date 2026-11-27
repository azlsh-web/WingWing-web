/**
 * 진행 점 — 왼쪽 줄(폰은 아래 막대) OX · 3지 · 5지 버튼 귀퉁이의 작은 원 (사용자 2026-11-27).
 * 저장하지 않고 풀이 기록(quiz_attempts)에서 센다: 범위 안 그 유형 문제(retired 뺌) 중 지금 버전으로 한 번이라도 푼 것 / 전체.
 * 문제집(공식 · 친구 · 내 것)은 가리지 않는다. 푼 것 = 안 푼 묶음(quizBuckets)이 아닌 것 — 틀렸어도 푼 것이다.
 */
import type { Id, Quiz, QuizAttempt, QuizFormat } from '../types/schema';
import { lastResults } from './solve';

export type Progress = { solved: number; total: number };

/** unitIds가 없으면 과목 전체. 범위는 문제가 덮는 단원 중 하나라도 들면 든다(quizBuckets와 같다) */
export function formatProgress(
  quizzes: Pick<Quiz, 'id' | 'contentHash' | 'nodeId' | 'coveredNodeIds' | 'format' | 'retired'>[],
  attempts: QuizAttempt[],
  format: QuizFormat,
  unitIds?: ReadonlySet<Id>,
): Progress {
  const inScope = quizzes.filter((q) => !q.retired && q.format === format && (!unitIds || [q.nodeId, ...q.coveredNodeIds].some((id) => unitIds.has(id))));
  const done = lastResults(attempts, inScope);
  return { solved: inScope.filter((q) => done.has(q.id)).length, total: inScope.length };
}

/** 원을 채울 비율 0~1. 문제가 없으면 null — 점을 그리지 않는다 */
export function progressShare(p: Progress): number | null {
  return p.total ? p.solved / p.total : null;
}
