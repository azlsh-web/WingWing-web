/**
 * 홈 요약 셈 (2026-12-11). 저장하지 않고 풀이 기록에서 센다 — 과목 화면과 같은 규칙:
 * 문제의 결과 = 지금 버전(contentHash)의 마지막 풀이의 첫 고름, x만 틀림(latestResults · quizBuckets와 같다).
 */
import type { Quiz, QuizAttempt } from '../types/schema';
import { localDate } from './insights';
import { latestResults } from './mastery';
import { firstPicks } from './solve';

/** 지금 쓰는 문제 total개 중 마지막 풀이가 맞은 것 right · 틀린 것 wrong. 나머지는 안 푼 것 */
export type QuizTally = { total: number; right: number; wrong: number };

/** quizzes는 지금 쓰는 문제(retired는 세지 않는다). quizBuckets의 correct · wrong · unsolved 개수와 같다 */
export function quizTally(quizzes: (Pick<Quiz, 'id' | 'contentHash'> & { retired?: boolean })[], attempts: QuizAttempt[]): QuizTally {
  const active = quizzes.filter((q) => !q.retired);
  const results = latestResults(attempts, active);
  let right = 0;
  let wrong = 0;
  for (const q of active) {
    const r = results.get(q.id);
    if (r === true) right++;
    else if (r === false) wrong++;
  }
  return { total: active.length, right, wrong };
}

/**
 * 연속으로 공부한 날 수: 풀이가 있는 날이 오늘(또는 어제)부터 거꾸로 며칠 이어지는가.
 * 오늘 아직 안 풀었어도 어제까지 이어졌으면 그 수를 그대로 둔다 — 오늘이 끝나기 전엔 끊긴 것이 아니다.
 */
export function studyStreak(attempts: QuizAttempt[], now: Date): number {
  const days = new Set<string>();
  for (const a of firstPicks(attempts)) {
    const t = Date.parse(a.at);
    if (!Number.isNaN(t)) days.add(localDate(new Date(t)));
  }
  const dayBack = (n: number) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  let from = 0;
  if (!days.has(dayBack(0))) {
    if (!days.has(dayBack(1))) return 0;
    from = 1;
  }
  let n = 0;
  while (days.has(dayBack(from + n))) n++;
  return n;
}
