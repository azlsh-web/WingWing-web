import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../data/mock/seed';
import type { QuizAttempt } from '../types/schema';
import { quizTally, studyStreak } from './homeStats';
import { activityByDay, quizBuckets } from './insights';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const pick = (solveId: string, when: string, ok = true): QuizAttempt =>
  ({ id: solveId, userId: 'u', quizId: 'q', solveId, selectedChoice: 0, isCorrect: ok, peeked: false, at: when, contentHash: 'h' });

describe('홈 요약 셈', () => {
  it('홈 요약(getHomeStats)으로 센 값이 과목 화면의 묶음(quizBuckets) · 날짜별 풀이와 같다', async () => {
    const store = memoryStore();
    let tick = 0;
    const now = new Date(2026, 11, 11, 15);
    const port = createMockPort({ store, now: () => new Date(now.getTime() + tick++ * 1000).toISOString() });
    const before = await port.getSnapshot(SEED_SUBJECT_ID);
    const [a, b, c] = before.quizzes.filter((q) => !q.retired && q.format !== 'short');
    const solve = (q: typeof a, ok: boolean) => port.addAttempt({ quizId: q!.id, solveId: crypto.randomUUID(), peeked: false, selectedChoice: 0, isCorrect: ok, contentHash: q!.contentHash });
    await solve(a, false);
    await solve(a, true); // 다시 풀어 맞힘 → 맞음
    await solve(b, false);
    await port.addAttempt({ quizId: c!.id, solveId: crypto.randomUUID(), peeked: false, selectedChoice: 0, isCorrect: true, contentHash: 'old-version' }); // 옛 버전 기록은 안 푼 것
    await port.retireQuiz(b!.id); // 은퇴한 문제는 세지 않는다

    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const home = (await port.getHomeStats([])).subjects.find((s) => s.subjectId === SEED_SUBJECT_ID)!;
    const buckets = quizBuckets(snap);
    expect(quizTally(home.quizzes, home.attempts)).toEqual({
      total: buckets.correct.length + buckets.wrong.length + buckets.unsolved.length,
      right: buckets.correct.length,
      wrong: buckets.wrong.length,
    });
    expect(activityByDay(home.attempts, 7, now)).toEqual(activityByDay(snap.attempts, 7, now));
    expect(activityByDay(home.attempts, 7, now).at(-1)!.solved).toBeGreaterThanOrEqual(4);
  });

  it('단원 이름: 지난번 보던 단원과 윗단원. 없는 id는 빠진다', async () => {
    const port = createMockPort({ store: memoryStore() });
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const unit = snap.nodes.find((n) => n.kind === 'unit' && n.parentId)!;
    const parent = snap.nodes.find((n) => n.id === unit.parentId)!;
    const { units } = await port.getHomeStats([unit.id, 'no-such-id']);
    expect(units).toEqual([{ id: unit.id, subjectId: SEED_SUBJECT_ID, label: unit.label, parentLabel: parent.label }]);
  });

  it('연속으로 공부한 날: 오늘부터 거꾸로 이어진 날 수', () => {
    const now = new Date(2026, 11, 11, 9);
    expect(studyStreak([], now)).toBe(0);
    expect(studyStreak([pick('a', at(2026, 12, 11)), pick('b', at(2026, 12, 10)), pick('c', at(2026, 12, 9)), pick('d', at(2026, 12, 7))], now)).toBe(3);
    // 하루에 여러 번 풀어도 하루
    expect(studyStreak([pick('a', at(2026, 12, 11, 1)), pick('b', at(2026, 12, 11, 8))], now)).toBe(1);
  });

  it('오늘 아직 안 풀었으면 어제까지 이어진 수, 그제에서 끊겼으면 0', () => {
    const now = new Date(2026, 11, 11, 9);
    expect(studyStreak([pick('b', at(2026, 12, 10)), pick('c', at(2026, 12, 9))], now)).toBe(2);
    expect(studyStreak([pick('c', at(2026, 12, 9))], now)).toBe(0);
  });
});
