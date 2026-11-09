import { describe, expect, it } from 'vitest';
import { buildTree, computeMastery, latestResults } from './index';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../data/mock/seed';
import type { Exam, ExamType } from '../types/schema';
import { activityByDay, currentExam, liveSlot, progressUnitId, quizBuckets, ringOf, unappliedLectures } from './insights';

describe('문제 풀이 기록', () => {
  it('재풀이가 누적되고 다시 읽은 최근 결과와 숙련도가 일치한다', async () => {
    const store = memoryStore();
    let tick = 0;
    const port = createMockPort({ store, now: () => new Date(Date.UTC(2026, 10, 9, 0, 0, tick++)).toISOString() });
    const initial = await port.getSnapshot(SEED_SUBJECT_ID);
    const quiz = initial.quizzes.find((q) => q.format === 'ox')!;
    const before = initial.attempts.filter((a) => a.quizId === quiz.id).length;
    await port.addAttempt({ quizId: quiz.id, selectedChoice: 0, isCorrect: false, contentHash: quiz.contentHash });
    const wrong = await createMockPort({ store }).getSnapshot(SEED_SUBJECT_ID);
    expect(latestResults(wrong.attempts).get(quiz.id)).toBe(false);
    await port.addAttempt({ quizId: quiz.id, selectedChoice: quiz.answerIndex, isCorrect: true, contentHash: quiz.contentHash });
    const restored = await createMockPort({ store }).getSnapshot(SEED_SUBJECT_ID);
    expect(restored.attempts.filter((a) => a.quizId === quiz.id)).toHaveLength(before + 2);
    expect(latestResults(restored.attempts).get(quiz.id)).toBe(true);
    const mastery = computeMastery(buildTree(restored.nodes), [quiz], restored.attempts);
    expect(mastery.get(quiz.nodeId)).toMatchObject({ correct: 1, wrong: 0, unsolved: 0, status: 'done' });
  });

  it('단답 자기 채점·별표·메모가 유지되고 삭제해도 시도는 보존된다', async () => {
    const store = memoryStore();
    const port = createMockPort({ store });
    const initial = await port.getSnapshot(SEED_SUBJECT_ID);
    const quiz = initial.quizzes.find((q) => q.format === 'short')!;
    const attempt = await port.addAttempt({ quizId: quiz.id, selectedChoice: null, isCorrect: false, contentHash: quiz.contentHash });
    await port.saveQuizUserState({ quizId: quiz.id, bookmarked: true });
    await port.saveQuizUserState({ quizId: quiz.id, feedbackMemo: '명령어를 다시 확인하기' });
    const restored = await createMockPort({ store }).getSnapshot(SEED_SUBJECT_ID);
    expect(restored.quizStates.find((state) => state.quizId === quiz.id)).toMatchObject({ bookmarked: true, feedbackMemo: '명령어를 다시 확인하기' });
    expect(latestResults(restored.attempts).get(quiz.id)).toBe(false);
    await port.retireQuiz(quiz.id);
    const retired = await createMockPort({ store }).getSnapshot(SEED_SUBJECT_ID);
    expect(retired.quizzes.find((q) => q.id === quiz.id)?.retired).toBe(true);
    expect(retired.attempts.find((a) => a.id === attempt.id)).toEqual(attempt);
    expect(computeMastery(buildTree(retired.nodes), retired.quizzes.filter((q) => q.id === quiz.id), retired.attempts).get(quiz.nodeId)?.status).toBe('empty');
  });
});

describe('기준 시험', () => {
  const ex = (name: string, date: string | undefined, examType: ExamType): Exam => ({ id: name, subjectId: 's', name, date, examType, scopeNodeIds: [] });
  const now = Date.parse('2026-11-09T12:00:00+09:00');
  it('지난 시험보다 다가오는 시험을 고른다', () => {
    const exams = [ex('중간', '2026-10-21T10:00:00+09:00', 'closed-book'), ex('기말', '2026-12-15T10:00:00+09:00', 'open-book')];
    expect(currentExam(exams, now)?.name).toBe('기말');
  });
  it('다가오는 시험이 없으면 날짜 미정, 그것도 없으면 가장 최근 시험', () => {
    expect(currentExam([ex('중간', '2026-10-21T10:00:00+09:00', 'closed-book'), ex('기말', undefined, 'open-book')], now)?.name).toBe('기말');
    expect(currentExam([ex('1차', '2026-09-21T10:00:00+09:00', 'open-book'), ex('2차', '2026-10-21T10:00:00+09:00', 'closed-book')], now)?.name).toBe('2차');
    expect(currentExam([], now)).toBeUndefined();
  });
});

describe('지금 할 일 계산', () => {
  const subject = { id: 's', ownerId: 'u', name: '과목', visibility: 'private' as const, createdAt: '', termStart: '2026-09-01', termEnd: '2026-12-19',
    schedule: [{ dayOfWeek: 2 as const, startTime: '10:30', endTime: '11:45' }] };
  it('시간표 안이면 진행 중인 수업을 찾는다', () => {
    expect(liveSlot(subject, new Date(2026, 10, 10, 10, 40))).not.toBeNull(); // 화요일
    expect(liveSlot(subject, new Date(2026, 10, 10, 11, 45))).toBeNull();
    expect(liveSlot(subject, new Date(2027, 0, 5, 10, 40))).toBeNull(); // 학기 밖
  });
  it('숙련도 링을 나눈다', () => {
    expect(ringOf({ nodeId: 'n', correct: 2, wrong: 0, unsolved: 0, status: 'done' })).toBe('full');
    expect(ringOf({ nodeId: 'n', correct: 0, wrong: 1, unsolved: 1, status: 'warn' })).toBe('half');
    expect(ringOf({ nodeId: 'n', correct: 0, wrong: 0, unsolved: 3, status: 'neutral' })).toBe('none');
    expect(ringOf(undefined)).toBe('empty');
  });
  it('샘플 과목에서 진도·오답·미반영을 계산한다', async () => {
    const snap = await createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);
    expect(progressUnitId(snap)).not.toBeNull();
    const b = quizBuckets(snap);
    expect(b.unsolved.length + b.wrong.length + b.correct.length).toBe(snap.quizzes.filter((q) => !q.retired).length);
    expect(unappliedLectures(snap.lectures).length).toBe(1);
    expect(activityByDay(snap.attempts, 14, new Date()).length).toBe(14);
  });
});
