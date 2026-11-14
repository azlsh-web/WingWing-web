/**
 * 풀이 결과 계산 (11-15 확정). 저장하지 않고 quiz_attempts에서 계산한다.
 * - 풀이 하나 = solveId가 같은 행들. 결과는 그 풀이의 첫 고름: 맞음 o · 컨닝하고 맞음 peek(△) · 틀림 x(고쳐 맞혀도 x)
 * - 지금 문제와 contentHash가 다른 기록은 감춘다(문제가 고쳐진 뒤엔 빈 기록에서 시작). 지우지는 않는다
 * - 순서는 시각(시간대 표기가 섞여도 실제 시각)으로, 같은 시각이면 먼저 쌓인 행(append-only 순서)이 먼저
 */
import type { Id, Quiz, QuizAttempt, SolveResult } from '../types/schema';

export const timeOf = (at: string) => {
  const t = Date.parse(at);
  return Number.isNaN(t) ? -Infinity : t;
};

export type Solve = { solveId: Id; at: string; result: SolveResult };

/** 첫 고름 한 줄 → 결과 */
export const resultOf = (first: Pick<QuizAttempt, 'isCorrect' | 'peeked'>): SolveResult =>
  !first.isCorrect ? 'x' : first.peeked ? 'peek' : 'o';

/** x만 틀림, o·peek은 맞음 — 안 푼·X 묶음과 숙련도 기준 */
export const isRight = (r: SolveResult) => r !== 'x';

/** 풀이마다 첫 고름. 결과는 첫 고름 순서(같은 시각이면 먼저 쌓인 행)로 정렬돼 나온다 */
export function firstPicks(attempts: Iterable<QuizAttempt>): QuizAttempt[] {
  const firsts = new Map<Id, { a: QuizAttempt; t: number; i: number }>();
  let i = 0;
  for (const a of attempts) {
    const t = timeOf(a.at);
    const prev = firsts.get(a.solveId);
    // 같은 시각이면 먼저 쌓인 행을 둔다(<만)
    if (!prev || t < prev.t) firsts.set(a.solveId, { a, t, i });
    i++;
  }
  return [...firsts.values()].sort((x, y) => x.t - y.t || x.i - y.i).map((f) => f.a);
}

/** 문제 하나의 풀이들(첫 고름). 버전은 첫 고름으로 본다 — 풀이 중간에 문제가 바뀌어도 한 풀이를 반쪽으로 자르지 않게 */
const currentFirsts = (quiz: Pick<Quiz, 'id' | 'contentHash'>, attempts: QuizAttempt[]) =>
  firstPicks(attempts.filter((a) => a.quizId === quiz.id)).filter((a) => a.contentHash === quiz.contentHash);

/** 한 문제의 풀이들, 푼 순서대로. 지금 문제 버전(contentHash)의 기록만 */
export function solvesOf(quiz: Pick<Quiz, 'id' | 'contentHash'>, attempts: QuizAttempt[]): Solve[] {
  return currentFirsts(quiz, attempts).map((a) => ({ solveId: a.solveId, at: a.at, result: resultOf(a) }));
}

/** 문제별로 행을 나눈다(쌓인 순서 유지) */
function byQuiz(attempts: QuizAttempt[]): Map<Id, QuizAttempt[]> {
  const out = new Map<Id, QuizAttempt[]>();
  for (const a of attempts) {
    const list = out.get(a.quizId);
    if (list) list.push(a);
    else out.set(a.quizId, [a]);
  }
  return out;
}

/** 문제마다 풀이 결과 목록(푼 순서). 문제 옆 "X △ O" 표시용 */
export function solveHistory(quizzes: Pick<Quiz, 'id' | 'contentHash'>[], attempts: QuizAttempt[]): Map<Id, SolveResult[]> {
  const grouped = byQuiz(attempts);
  return new Map(quizzes.map((q) => [q.id, solvesOf(q, grouped.get(q.id) ?? []).map((s) => s.result)]));
}

/** 마지막 풀이 결과(없으면 undefined). 안 푼·X 묶음과 숙련도에 쓴다 — x만 틀림, o·peek은 맞음 */
export function lastResult(quiz: Pick<Quiz, 'id' | 'contentHash'>, attempts: QuizAttempt[]): SolveResult | undefined {
  return currentFirsts(quiz, attempts).map(resultOf).at(-1);
}

/** 문제마다 마지막 풀이 결과. quizzes를 주면 그 문제들만, 지금 버전 기록으로. 안 주면 버전을 보지 않는다 */
export function lastResults(attempts: QuizAttempt[], quizzes?: Pick<Quiz, 'id' | 'contentHash'>[]): Map<Id, SolveResult> {
  const grouped = byQuiz(attempts);
  const out = new Map<Id, SolveResult>();
  if (quizzes) {
    for (const q of quizzes) {
      const r = lastResult(q, grouped.get(q.id) ?? []);
      if (r) out.set(q.id, r);
    }
  } else {
    for (const [quizId, rows] of grouped) {
      const last = firstPicks(rows).at(-1);
      if (last) out.set(quizId, resultOf(last));
    }
  }
  return out;
}

/** 이번 묶음(풀이 id들)의 O·△·X 개수 — 끝 화면 */
export function tallySolves(attempts: QuizAttempt[], solveIds: Iterable<Id>): Record<SolveResult, number> {
  const want = new Set(solveIds);
  const out: Record<SolveResult, number> = { o: 0, peek: 0, x: 0 };
  for (const a of firstPicks(attempts.filter((a) => want.has(a.solveId)))) out[resultOf(a)] += 1;
  return out;
}
