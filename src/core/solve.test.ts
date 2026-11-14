import { describe, expect, it } from 'vitest';
import type { QuizAttempt } from '../types/schema';
import { buildTree, computeMastery, latestResults, lastResult, resultOf, solveHistory, solvesOf, tallySolves } from '.';
import { activityByDay, quizBuckets } from './insights';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../data/mock/seed';

let n = 0;
/** 고름 한 줄. 기본: 문제 q, 버전 h, 컨닝 안 함 */
const pick = (solveId: string, at: string, isCorrect: boolean, more: Partial<QuizAttempt> = {}): QuizAttempt => ({
  id: `a${++n}`, userId: 'u', quizId: 'q', solveId, peeked: false, selectedChoice: isCorrect ? 0 : 1, isCorrect, at, contentHash: 'h', ...more,
});
const Q = { id: 'q', contentHash: 'h' };

describe('풀이 결과', () => {
  it('첫 고름으로 정한다: 맞음 o · 컨닝하고 맞음 △ · 틀림 x', () => {
    expect(resultOf({ isCorrect: true, peeked: false })).toBe('o');
    expect(resultOf({ isCorrect: true, peeked: true })).toBe('peek');
    expect(resultOf({ isCorrect: false, peeked: false })).toBe('x');
    expect(resultOf({ isCorrect: false, peeked: true })).toBe('x');
  });

  it('같은 풀이의 여러 줄은 하나 — 틀리고 고쳐 맞혀도 X', () => {
    const rows = [pick('s1', '2026-11-15T10:00:00Z', false), pick('s1', '2026-11-15T10:00:10Z', true, { peeked: true })];
    expect(solvesOf(Q, rows)).toEqual([{ solveId: 's1', at: '2026-11-15T10:00:00Z', result: 'x' }]);
  });

  it('행 순서가 섞여도 시각으로 첫 고름·풀이 순서를 정한다(시간대 표기 섞임 포함)', () => {
    const rows = [
      pick('s2', '2026-11-15T12:00:00Z', true), // 나중 풀이
      pick('s1', '2026-11-15T19:00:30+09:00', true), // = 10:00:30Z, s1의 두 번째 고름
      pick('s1', '2026-11-15T10:00:00Z', false), // s1의 첫 고름(늦게 쌓였어도)
    ];
    expect(solvesOf(Q, rows).map((s) => [s.solveId, s.result])).toEqual([['s1', 'x'], ['s2', 'o']]);
    expect(lastResult(Q, rows)).toBe('o');
  });

  it('같은 시각이면 먼저 쌓인 행이 먼저', () => {
    const at = '2026-11-15T10:00:00Z';
    expect(solvesOf(Q, [pick('s1', at, false), pick('s1', at, true)])[0]!.result).toBe('x');
    expect(lastResult(Q, [pick('s1', at, false), pick('s2', at, true)])).toBe('o');
  });

  it('지금 문제와 contentHash가 다른 기록은 감춘다(첫 고름의 버전으로)', () => {
    const rows = [
      pick('old', '2026-11-14T10:00:00Z', true, { contentHash: 'old' }),
      pick('s1', '2026-11-15T10:00:00Z', false),
      // 고치기 전 버전에서 시작한 풀이의 뒷줄은 새 버전이어도 그 풀이와 함께 감춘다
      pick('mixed', '2026-11-13T10:00:00Z', false, { contentHash: 'old' }),
      pick('mixed', '2026-11-15T11:00:00Z', true),
    ];
    expect(solvesOf(Q, rows).map((s) => s.solveId)).toEqual(['s1']);
    expect(lastResult({ id: 'q', contentHash: 'new' }, rows)).toBeUndefined();
  });

  it('문제 옆 기록은 푼 순서대로 모두, 다른 문제 줄은 섞이지 않는다', () => {
    const rows = [
      pick('s1', '2026-11-13T10:00:00Z', false),
      pick('s1', '2026-11-13T10:00:05Z', true),
      pick('s2', '2026-11-14T10:00:00Z', true, { peeked: true }),
      pick('s3', '2026-11-15T10:00:00Z', true),
      pick('z1', '2026-11-15T10:00:00Z', false, { quizId: 'z', contentHash: 'hz' }),
    ];
    const h = solveHistory([Q, { id: 'z', contentHash: 'hz' }, { id: 'none', contentHash: 'h' }], rows);
    expect(h.get('q')).toEqual(['x', 'peek', 'o']);
    expect(h.get('z')).toEqual(['x']);
    expect(h.get('none')).toEqual([]);
  });

  it('끝 화면 개수는 이번 풀이 id들만, 풀이마다 한 번', () => {
    const rows = [
      pick('s1', '2026-11-15T10:00:00Z', false),
      pick('s1', '2026-11-15T10:00:05Z', true),
      pick('s2', '2026-11-15T10:01:00Z', true, { peeked: true }),
      pick('s3', '2026-11-15T10:02:00Z', true),
      pick('s3', '2026-11-15T10:02:01Z', true),
      pick('other', '2026-11-15T10:03:00Z', false),
    ];
    expect(tallySolves(rows, ['s1', 's2', 's3', 'missing'])).toEqual({ o: 1, peek: 1, x: 1 });
    expect(tallySolves(rows, [])).toEqual({ o: 0, peek: 0, x: 0 });
  });
});

describe('마지막 풀이 결과로 묶음·숙련도', () => {
  it('latestResults: △는 맞음, 고쳐 맞힌 X는 틀림, 버전 다르면 안 푼', () => {
    const rows = [
      pick('s1', '2026-11-15T10:00:00Z', true, { quizId: 'a', contentHash: 'ha', peeked: true }),
      pick('s2', '2026-11-15T10:00:00Z', false, { quizId: 'b', contentHash: 'hb' }),
      pick('s2', '2026-11-15T10:00:09Z', true, { quizId: 'b', contentHash: 'hb' }),
      pick('s3', '2026-11-15T10:00:00Z', true, { quizId: 'c', contentHash: 'old' }),
    ];
    const quizzes = [{ id: 'a', contentHash: 'ha' }, { id: 'b', contentHash: 'hb' }, { id: 'c', contentHash: 'hc' }];
    const r = latestResults(rows, quizzes);
    expect(r.get('a')).toBe(true);
    expect(r.get('b')).toBe(false);
    expect(r.has('c')).toBe(false);
    // quizzes를 안 주면 버전을 보지 않는다(예전 호출)
    expect(latestResults(rows).get('c')).toBe(true);
  });

  it('시드: 고친 버전 기록은 감추고, △·고쳐 맞힘이 묶음·링·활동에 맞게 잡힌다', async () => {
    const snap = await createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);
    const quiz = (i: number) => snap.quizzes[i - 1]!;
    // 3번: O 다음 △ → 맞음. 9번: O X O. 10번: 틀리고 고쳐 맞힘 → X. 12번: 옛 버전 기록만 → 안 푼
    expect(solveHistory([quiz(3), quiz(9), quiz(10), quiz(12)], snap.attempts)).toEqual(new Map([
      [quiz(3).id, ['o', 'peek']], [quiz(9).id, ['o', 'x', 'o']], [quiz(10).id, ['x']], [quiz(12).id, []],
    ]));
    const b = quizBuckets(snap);
    const ids = (qs: { id: string }[]) => qs.map((q) => q.id);
    expect(ids(b.correct)).toContain(quiz(3).id);
    expect(ids(b.wrong)).toContain(quiz(10).id);
    expect(ids(b.unsolved)).toContain(quiz(12).id);
    const m = computeMastery(buildTree(snap.nodes), [quiz(12)], snap.attempts);
    expect(m.get(quiz(12).nodeId)).toMatchObject({ correct: 0, wrong: 0, unsolved: 1 });
    // 활동은 고른 줄이 아니라 풀이 수
    const solves = new Set(snap.attempts.map((a) => a.solveId)).size;
    const days = activityByDay(snap.attempts, 60, new Date('2026-11-15T12:00:00+09:00'));
    expect(days.reduce((s, d) => s + d.solved, 0)).toBe(solves);
    expect(snap.attempts.length).toBeGreaterThan(solves);
  });

  it('목: 같은 풀이에 줄을 더하고, 다른 문제의 풀이 id는 막는다', async () => {
    let tick = 0;
    const port = createMockPort({ store: memoryStore(), now: () => new Date(Date.UTC(2026, 10, 15, 0, 0, tick++)).toISOString() });
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const [q1, q2] = snap.quizzes.filter((q) => !q.retired);
    const solveId = crypto.randomUUID();
    const base = { quizId: q1!.id, solveId, contentHash: q1!.contentHash, selectedChoice: 0 };
    await port.addAttempt({ ...base, isCorrect: false, peeked: true });
    await port.addAttempt({ ...base, isCorrect: true, peeked: true });
    await expect(port.addAttempt({ ...base, quizId: q2!.id, isCorrect: true, peeked: false })).rejects.toThrow();
    const after = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(after.attempts.filter((a) => a.solveId === solveId)).toHaveLength(2);
    expect(lastResult(q1!, after.attempts)).toBe('x');
  });
});
