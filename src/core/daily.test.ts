import { describe, expect, it } from 'vitest';
import type { QuizAttempt } from '../types/schema';
import { DAILY_LESSON_CAP, DAILY_LESSON_QUIZ_CAP, DAILY_REVIEW_CAP, dailyGlance, dailyPlan, reviewInterval, type DailyQuiz, type DailyUnit } from './daily';

// 오늘 = 2026-12-14 (월) 낮
const now = new Date(2026, 11, 14, 13);
/** 오늘에서 days일 전 낮 12시 (0 = 오늘) */
const day = (days: number, hour = 12) => new Date(2026, 11, 14 - days, hour).toISOString();
let n = 0;
const solve = (quizId: string, daysAgo: number, result: 'o' | 'x' | 'peek' = 'o', hour = 12): QuizAttempt => {
  const id = `a${n++}`;
  return { id, userId: 'u', quizId, solveId: id, selectedChoice: 0, isCorrect: result !== 'x', peeked: result === 'peek', at: day(daysAgo, hour), contentHash: 'h' };
};
const quiz = (id: string, nodeId?: string): DailyQuiz => ({ id, contentHash: 'h', ...(nodeId ? { nodeId } : {}) });
const unit = (id: string, more: Partial<DailyUnit> = {}): DailyUnit => ({ id, hasContent: true, ...more });
const plan = (input: Partial<Parameters<typeof dailyPlan>[0]>) => dailyPlan({ units: [], quizzes: [], attempts: [], now, ...input });
const keys = (p: ReturnType<typeof dailyPlan>) => p.steps.map((s) => s.key);

describe('복습 간격 (reviewInterval)', () => {
  it('연속으로 맞힌 횟수가 늘수록 1 · 3 · 7 · 14 · 30일', () => {
    expect([1, 2, 3, 4, 5, 9].map((k) => reviewInterval(k))).toEqual([1, 3, 7, 14, 30, 30]);
  });
  it('시험이 가까우면 남은 날의 절반 이하로 줄인다 (적어도 하루)', () => {
    expect(reviewInterval(4, 6)).toBe(3);
    expect(reviewInterval(4, 1)).toBe(1);
    expect(reviewInterval(1, 30)).toBe(1);
  });
});

describe('오늘의 복습', () => {
  it('어제 틀린 문제 · 답을 보고 맞힌 문제는 오늘 다시 나온다', () => {
    const p = plan({ quizzes: [quiz('q1'), quiz('q2'), quiz('q3')], attempts: [solve('q1', 1, 'x'), solve('q2', 1, 'peek'), solve('q3', 1, 'o')] });
    expect(p.review).toEqual([
      { quizId: 'q1', why: 'wrong', overdue: 0 },
      { quizId: 'q2', why: 'wrong', overdue: 0 },
      { quizId: 'q3', why: 'due', overdue: 0 },
    ]);
  });
  it('두 번 이어 맞힌 문제는 3일 뒤에 나온다', () => {
    const twice = (last: number) => plan({ quizzes: [quiz('q1')], attempts: [solve('q1', last + 1), solve('q1', last)] }).review.length;
    expect(twice(2)).toBe(0);
    expect(twice(3)).toBe(1);
  });
  it('틀리면 연속이 끊겨 다시 하루 간격부터', () => {
    const p = plan({ quizzes: [quiz('q1')], attempts: [solve('q1', 9), solve('q1', 8), solve('q1', 3, 'x'), solve('q1', 1)] });
    expect(p.review).toEqual([{ quizId: 'q1', why: 'due', overdue: 0 }]);
  });
  it('오늘 처음 푼 문제는 오늘 복습에 들지 않는다', () => {
    expect(plan({ quizzes: [quiz('q1')], attempts: [solve('q1', 0, 'x')] }).review).toEqual([]);
  });
  it('틀린 것이 먼저, 그다음 많이 밀린 순 — 하루 한도를 넘으면 내일로 넘긴다', () => {
    const quizzes = Array.from({ length: DAILY_REVIEW_CAP + 5 }, (_, i) => quiz(`q${i}`));
    const attempts = quizzes.map((q, i) => solve(q.id, i === 24 ? 1 : 5 + i, i === 24 ? 'x' : 'o'));
    const p = plan({ quizzes, attempts });
    expect(p.review).toHaveLength(DAILY_REVIEW_CAP);
    expect(p.reviewLater).toBe(5);
    expect(p.review[0]).toMatchObject({ quizId: 'q24', why: 'wrong' });
    expect(p.review[1]!.quizId).toBe('q23');
  });
  it('문제가 고쳐지면(내용 해시가 다르면) 예전 기록은 세지 않는다', () => {
    const old = { ...solve('q1', 1, 'x'), contentHash: 'old' };
    expect(plan({ quizzes: [quiz('q1')], attempts: [old] }).review).toEqual([]);
  });
});

describe('오늘의 새 단원', () => {
  const units = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].map((id) => unit(id));
  const quizzes = units.flatMap((u) => [quiz(`${u.id}-a`, u.id), quiz(`${u.id}-b`, u.id)]);

  it('시험이 없으면 하루 두 단원씩 읽는 순서대로: 읽기 → 문제', () => {
    const p = plan({ units, quizzes });
    expect(p.lessons.map((l) => l.unitId)).toEqual(['u1', 'u2']);
    expect(keys(p)).toEqual(['read:u1', 'solve:u1', 'read:u2', 'solve:u2']);
    expect(p.unitsLeft).toBe(6);
    expect(p.next?.key).toBe('read:u1');
  });
  it('시험까지 남은 날로 나눈다 (6단원 · 2일 → 하루 3단원), 하루 한도는 넘지 않는다', () => {
    expect(plan({ units, quizzes, daysLeft: 2 }).lessons.map((l) => l.unitId)).toEqual(['u1', 'u2', 'u3']);
    expect(plan({ units, quizzes, daysLeft: 0 }).lessons).toHaveLength(DAILY_LESSON_CAP);
    expect(plan({ units, quizzes, daysLeft: 30 }).lessons).toHaveLength(1);
  });
  it('문제를 한 번씩 다 푼 단원은 끝난 단원 — 다음 단원이 나온다', () => {
    const p = plan({ units, quizzes, attempts: [solve('u1-a', 2), solve('u1-b', 2), solve('u2-a', 2)] });
    expect(p.lessons.map((l) => l.unitId)).toEqual(['u2', 'u3']);
    expect(p.lessons[0]!.quizIds).toEqual(['u2-b']);
  });
  it('오늘 푼 것은 길을 바꾸지 않고 진행으로만 센다', () => {
    const before = plan({ units, quizzes });
    const after = plan({ units, quizzes, attempts: [solve('u1-a', 0), solve('u1-b', 0)] });
    expect(keys(after)).toEqual(keys(before));
    expect(after.steps.map((s) => s.done)).toEqual([true, true, false, false]);
    expect(after.next?.key).toBe('read:u2');
    expect(after.solvedToday).toBe(2);
  });
  it('오늘 · 어제 수업한 단원이 먼저, 아직 수업하지 않은 단원은 내놓지 않는다', () => {
    const dated = [unit('u1'), unit('u2'), unit('u3', { lectureDate: '2026-12-14' }), unit('u4', { lectureDate: '2026-12-13' }), unit('u5', { lectureDate: '2026-12-16' }), unit('u6', { lectureDate: '2026-12-01' })];
    const p = plan({ units: dated, quizzes });
    expect(p.lessons.map((l) => [l.unitId, l.why])).toEqual([['u4', 'lecture'], ['u3', 'lecture']]);
    expect(p.unitsLeft).toBe(5);
    expect(plan({ units: dated, quizzes, extra: 2 }).lessons.map((l) => l.unitId)).toEqual(['u4', 'u3', 'u1', 'u2']);
  });
  it('한 단원에서 하루에 내는 문제는 한도까지 — 남은 문제는 내일 그 단원이 다시 나온다', () => {
    const many = Array.from({ length: DAILY_LESSON_QUIZ_CAP + 3 }, (_, i) => quiz(`m${i}`, 'u1'));
    const first = plan({ units: [unit('u1')], quizzes: many });
    expect(first.lessons[0]!.quizIds).toHaveLength(DAILY_LESSON_QUIZ_CAP);
    const nextDay = plan({ units: [unit('u1')], quizzes: many, attempts: first.lessons[0]!.quizIds.map((id) => solve(id, 1)) });
    expect(nextDay.lessons[0]!.quizIds).toEqual(['m8', 'm9', 'm10']);
    // 첫날은 읽고 풀고, 둘째 날은 이미 시작한 단원이라 다시 읽으라고 하지 않는다 (복습 다음에 문제만)
    expect(keys(first)).toEqual(['read:u1', 'solve:u1']);
    expect(keys(nextDay)).toEqual(['review', 'solve:u1']);
  });
  it('문제가 없는 단원은 읽기만 — 읽었다고 누르면 오늘은 끝, 다음 날부터 안 나온다', () => {
    const only = [unit('u1')];
    expect(keys(plan({ units: only }))).toEqual(['read:u1']);
    const read = plan({ units: only, readMarks: new Map([['u1', '2026-12-14']]) });
    expect(read.done).toBe(true);
    expect(plan({ units: only, readMarks: new Map([['u1', '2026-12-13']]) }).empty).toBe(true);
  });
  it('읽을 글이 없는 단원은 문제만', () => {
    expect(keys(plan({ units: [unit('u1', { hasContent: false })], quizzes: [quiz('q', 'u1')] }))).toEqual(['solve:u1']);
  });
});

describe('길 전체', () => {
  const units = [unit('u1')];
  const quizzes = [quiz('old1'), quiz('old2'), quiz('n1', 'u1'), quiz('n2', 'u1')];
  const past = [solve('old1', 1, 'x'), solve('old2', 1)];

  it('복습 → 읽기 → 문제 순서, 틀리면 맨 끝에 [틀린 문제 다시]가 생긴다', () => {
    expect(keys(plan({ units, quizzes, attempts: past }))).toEqual(['review', 'read:u1', 'solve:u1']);
    const p = plan({ units, quizzes, attempts: [...past, solve('old1', 0, 'x', 9), solve('old2', 0, 'o', 9), solve('n1', 0, 'peek', 10), solve('n2', 0, 'o', 10)] });
    expect(keys(p)).toEqual(['review', 'read:u1', 'solve:u1', 'retry']);
    expect(p.steps.at(-1)).toMatchObject({ quizIds: ['old1', 'n1'], left: ['old1', 'n1'], done: false });
    expect(p.done).toBe(false);
    expect(p.next?.key).toBe('retry');
  });
  it('틀린 문제를 한 번씩 다시 풀면 오늘 길이 끝난다 (또 틀려도 내일 복습에 다시 나온다)', () => {
    const today = [solve('old1', 0, 'x', 9), solve('old2', 0, 'o', 9), solve('n1', 0, 'o', 10), solve('n2', 0, 'o', 10), solve('old1', 0, 'x', 11)];
    const p = plan({ units, quizzes, attempts: [...past, ...today] });
    expect(p.done).toBe(true);
    expect(p.next).toBeUndefined();
    expect([p.solvedToday, p.rightToday]).toEqual([5, 3]);
    const tomorrow = dailyPlan({ units, quizzes, attempts: [...past, ...today], now: new Date(2026, 11, 15, 9) });
    expect(tomorrow.review.map((r) => r.quizId)).toEqual(['old1', 'n1', 'n2']);
  });
  it('할 것이 없으면 빈 길', () => {
    const p = plan({});
    expect([p.empty, p.done, p.steps.length]).toEqual([true, false, 0]);
  });
});

describe('홈 한 줄 (dailyGlance)', () => {
  it('복습할 문제 · 남은 복습 · 안 푼 문제를 센다', () => {
    const quizzes = [quiz('q1'), quiz('q2'), quiz('q3'), quiz('q4')];
    const g = dailyGlance(quizzes, [solve('q1', 1, 'x'), solve('q2', 1), solve('q1', 0)], now);
    expect(g).toEqual({ review: 2, reviewLeft: 1, unsolved: 2, total: 4, solvedToday: 1 });
  });
});
