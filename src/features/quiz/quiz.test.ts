import { describe, expect, it } from 'vitest';
import { buildTree, computeMastery, latestResults } from '../../core';
import { createMockPort, memoryStore } from '../../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../../data/mock/seed';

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
