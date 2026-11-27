import { describe, expect, it } from 'vitest';
import type { Quiz, QuizAttempt, QuizFormat } from '../types/schema';
import { formatProgress, progressShare } from '.';

/** 진행 계산에 쓰는 칸만 가진 문제 */
const quiz = (id: string, format: QuizFormat, nodeId: string, more: Partial<Quiz> = {}) => ({
  id, format, nodeId, coveredNodeIds: [nodeId], contentHash: 'h', retired: false, ...more,
});
let n = 0;
const solved = (quizId: string, isCorrect = true, more: Partial<QuizAttempt> = {}): QuizAttempt => ({
  id: `a${++n}`, userId: 'u', quizId, solveId: `s${n}`, peeked: false, selectedChoice: 0, isCorrect, at: '2026-11-27T10:00:00Z', contentHash: 'h', ...more,
});

describe('진행 점 (OX · 3지 · 5지 버튼)', () => {
  const quizzes = [
    quiz('o1', 'ox', 'u1'), quiz('o2', 'ox', 'u1'), quiz('o3', 'ox', 'u2'),
    quiz('m1', 'mc3', 'u1'),
    quiz('gone', 'ox', 'u1', { retired: true }),
  ];

  it('그 유형만, retired는 빼고 센다', () => {
    expect(formatProgress(quizzes, [solved('o1')], 'ox')).toEqual({ solved: 1, total: 3 });
    expect(formatProgress(quizzes, [solved('o1')], 'mc3')).toEqual({ solved: 0, total: 1 });
  });

  it('틀려도 푼 것이다 (한 번이라도 풀어 봄)', () => {
    expect(formatProgress(quizzes, [solved('o1', false), solved('o2', false)], 'ox').solved).toBe(2);
  });

  it('범위(단원 id)를 주면 그 안만 — 덮는 단원 중 하나라도 들면 든다', () => {
    const wide = [...quizzes, quiz('o4', 'ox', 'u3', { coveredNodeIds: ['u3', 'u2'] })];
    expect(formatProgress(wide, [solved('o3')], 'ox', new Set(['u2']))).toEqual({ solved: 1, total: 2 });
    expect(formatProgress(wide, [], 'ox', new Set(['u1']))).toEqual({ solved: 0, total: 2 });
  });

  it('문제가 고쳐지면(버전이 다르면) 예전 기록은 푼 것으로 치지 않는다', () => {
    expect(formatProgress(quizzes, [solved('o1', true, { contentHash: 'old' })], 'ox').solved).toBe(0);
  });

  it('은퇴한 문제를 푼 기록은 세지 않는다', () => {
    expect(formatProgress(quizzes, [solved('gone')], 'ox')).toEqual({ solved: 0, total: 3 });
  });

  it('비율: 문제가 없으면 점을 그리지 않는다(null)', () => {
    expect(progressShare({ solved: 1, total: 4 })).toBe(0.25);
    expect(progressShare({ solved: 0, total: 0 })).toBeNull();
  });
});
