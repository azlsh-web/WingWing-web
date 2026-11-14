/**
 * 풀이 결과 계산 (11-15 확정). 저장하지 않고 quiz_attempts에서 계산한다.
 * - 풀이 하나 = solveId가 같은 행들. 결과는 그 풀이의 첫 고름: 맞음 o · 컨닝하고 맞음 peek(△) · 틀림 x(고쳐 맞혀도 x)
 * - 지금 문제와 contentHash가 다른 기록은 감춘다(문제가 고쳐진 뒤엔 빈 기록에서 시작)
 * [L0 임시 구현] D6가 테스트와 경계 사례를 채운다. export 이름·모양은 유지.
 */
import type { Id, Quiz, QuizAttempt, SolveResult } from '../types/schema';

const timeOf = (at: string) => {
  const t = Date.parse(at);
  return Number.isNaN(t) ? -Infinity : t;
};

export type Solve = { solveId: Id; at: string; result: SolveResult };

/** 첫 고름 한 줄 → 결과 */
export const resultOf = (first: Pick<QuizAttempt, 'isCorrect' | 'peeked'>): SolveResult =>
  !first.isCorrect ? 'x' : first.peeked ? 'peek' : 'o';

/** 한 문제의 풀이들, 푼 순서대로. 지금 문제 버전(contentHash)의 기록만 */
export function solvesOf(quiz: Pick<Quiz, 'id' | 'contentHash'>, attempts: QuizAttempt[]): Solve[] {
  const firsts = new Map<Id, QuizAttempt>();
  for (const a of attempts) {
    if (a.quizId !== quiz.id || a.contentHash !== quiz.contentHash) continue;
    const prev = firsts.get(a.solveId);
    if (!prev || timeOf(a.at) < timeOf(prev.at)) firsts.set(a.solveId, a);
  }
  return [...firsts.values()]
    .sort((a, b) => timeOf(a.at) - timeOf(b.at))
    .map((a) => ({ solveId: a.solveId, at: a.at, result: resultOf(a) }));
}

/** 문제마다 풀이 결과 목록(푼 순서). 문제 옆 "X △ O" 표시용 */
export function solveHistory(quizzes: Pick<Quiz, 'id' | 'contentHash'>[], attempts: QuizAttempt[]): Map<Id, SolveResult[]> {
  const byQuiz = new Map<Id, QuizAttempt[]>();
  for (const a of attempts) byQuiz.set(a.quizId, [...(byQuiz.get(a.quizId) ?? []), a]);
  return new Map(quizzes.map((q) => [q.id, solvesOf(q, byQuiz.get(q.id) ?? []).map((s) => s.result)]));
}

/** 마지막 풀이 결과(없으면 undefined). 안 푼·X 묶음과 숙련도에 쓴다 — x만 틀림, o·peek은 맞음 */
export function lastResult(quiz: Pick<Quiz, 'id' | 'contentHash'>, attempts: QuizAttempt[]): SolveResult | undefined {
  const s = solvesOf(quiz, attempts);
  return s[s.length - 1]?.result;
}

/** 이번 묶음(풀이 id들)의 O·△·X 개수 — 끝 화면 */
export function tallySolves(attempts: QuizAttempt[], solveIds: Iterable<Id>): Record<SolveResult, number> {
  const want = new Set(solveIds);
  const firsts = new Map<Id, QuizAttempt>();
  for (const a of attempts) {
    if (!want.has(a.solveId)) continue;
    const prev = firsts.get(a.solveId);
    if (!prev || timeOf(a.at) < timeOf(prev.at)) firsts.set(a.solveId, a);
  }
  const out: Record<SolveResult, number> = { o: 0, peek: 0, x: 0 };
  for (const a of firsts.values()) out[resultOf(a)] += 1;
  return out;
}
