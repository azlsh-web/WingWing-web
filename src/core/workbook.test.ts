import { describe, expect, it } from 'vitest';
import type { QuizAttempt } from '../types/schema';
import { noteFilters } from '.';

const quiz = (id: string, contentHash = 'h') => ({ id, contentHash });
let n = 0;
/** 풀이 하나(첫 고름). day가 클수록 나중 */
const solve = (quizId: string, day: number, isCorrect: boolean, more: Partial<QuizAttempt> = {}): QuizAttempt => ({
  id: `a${++n}`, userId: 'u', quizId, solveId: `s${n}`, peeked: false, selectedChoice: 0, isCorrect,
  at: new Date(Date.UTC(2026, 10, day)).toISOString(), contentHash: 'h', ...more,
});
const ids = (list: { id: string }[]) => list.map((q) => q.id);

describe('📒 오답노트 거르기', () => {
  const quizzes = [quiz('a'), quiz('b'), quiz('c'), quiz('d'), quiz('e')];
  const attempts = [
    solve('a', 1, false),                      // a: X
    solve('b', 1, false), solve('b', 2, true), // b: X → O (마지막이 O라 X에서 빠짐)
    solve('c', 1, true, { peeked: true }),     // c: △
    solve('d', 1, true),                       // d: O
  ];
  const f = noteFilters(quizzes, attempts, new Set(['d', 'e']));

  it('X · △는 마지막 풀이로 — 다시 맞히면 X에서 빠진다', () => {
    expect(ids(f.wrong)).toEqual(['a']);
    expect(ids(f.peek)).toEqual(['c']);
  });

  it('안 푼 = 지금 버전으로 한 번도 안 푼 것, ★ = 별표 (풀이와 상관없이)', () => {
    expect(ids(f.unsolved)).toEqual(['e']);
    expect(ids(f.bookmarked)).toEqual(['d', 'e']);
  });

  it('모두는 받은 순서 그대로', () => {
    expect(ids(f.all)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('문제가 고쳐진 뒤(contentHash가 다름)의 옛 기록은 보지 않는다 — 안 푼으로', () => {
    const g = noteFilters([quiz('a', 'new')], [solve('a', 1, false)], new Set());
    expect(ids(g.unsolved)).toEqual(['a']);
    expect(g.wrong).toEqual([]);
  });
});
