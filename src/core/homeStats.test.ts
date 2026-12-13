import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../data/mock/seed';
import type { QuizAttempt, QuizFormat } from '../types/schema';
import { examUnitIds } from './examQuizzes';
import { quizTally, studyStreak } from './homeStats';
import { activityByDay } from './insights';
import { noteFilters, workbookQuizzes } from './workbook';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const pick = (solveId: string, when: string, ok = true): QuizAttempt =>
  ({ id: solveId, userId: 'u', quizId: 'q', solveId, selectedChoice: 0, isCorrect: ok, peeked: false, at: when, contentHash: 'h' });

describe('홈 요약 셈', () => {
  it('홈 요약(getHomeStats)으로 센 값이 문제집과 같은 정의(시험 범위 · 문제집 유형) · 날짜별 풀이와 같다', async () => {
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
    const counted = workbookQuizzes(snap.quizzes, examUnitIds(snap.nodes, snap.exams));
    const f = noteFilters(counted, snap.attempts, new Set());
    expect(quizTally(home.quizzes, home.attempts)).toEqual({
      total: counted.length,
      right: counted.length - f.unsolved.length - f.wrong.length,
      wrong: f.wrong.length,
    });
    expect(activityByDay(home.attempts, 7, now)).toEqual(activityByDay(snap.attempts, 7, now));
    expect(activityByDay(home.attempts, 7, now).at(-1)!.solved).toBeGreaterThanOrEqual(4);
  });

  it('샘플 과목: 홈 숫자가 문제집과 같다 — 시험 범위 밖(1.2) · 단답 · 내린 문제는 세지 않는다', async () => {
    const port = createMockPort({ store: memoryStore() });
    const home = (await port.getHomeStats([])).subjects.find((s) => s.subjectId === SEED_SUBJECT_ID)!;
    // 씨앗 16문제 중 1.2(범위 밖) 4문제 · 범위 안 단답 1문제를 빼면 11. 틀린 문제는 범위 안 2.1.1의 1문제뿐
    expect(quizTally(home.quizzes, home.attempts)).toMatchObject({ total: 11, wrong: 1 });
  });

  it('문제 수 정의: 내린 문제 · 단답 · 시험 범위 밖은 빼고, 유형 · 단원을 모르면 그 조건은 건너뛴다', () => {
    type Row = { id: string; contentHash: string; retired?: boolean; format?: QuizFormat; nodeId?: string; coveredNodeIds?: string[] };
    const q = (id: string, more: Omit<Row, 'id' | 'contentHash'> = {}): Row => ({ id, contentHash: 'h', ...more });
    const scope = new Set(['u1', 'u2']);
    const list = [
      q('ok', { format: 'ox', nodeId: 'u1', coveredNodeIds: ['u1', 'u2'] }),
      q('retired', { format: 'ox', nodeId: 'u1', coveredNodeIds: [], retired: true }),
      q('short', { format: 'short', nodeId: 'u1', coveredNodeIds: [] }),
      q('outside', { format: 'mc5', nodeId: 'u1', coveredNodeIds: ['u3'] }),
      q('bare'),
    ];
    expect(workbookQuizzes(list, scope).map((x) => x.id)).toEqual(['ok', 'bare']);
    expect(workbookQuizzes(list).map((x) => x.id)).toEqual(['ok', 'outside', 'bare']);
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
