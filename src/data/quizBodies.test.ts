import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../services/api';
import { computeMastery, buildTree } from '../core';
import { withBiologyExamContent } from '../features/subject/biologyExam';
import { createMockPort, memoryStore } from './mock/mockPort';
import { SEED_SUBJECT_ID } from './mock/seed';
import { bodyOf, hasBody, joinQuizBodies, studyOf } from './quizBodies';
import { orWhole } from './retry';

const BODY_KEYS = ['question', 'choices', 'answerIndex', 'explanation', 'acceptedAnswers', 'assetKey'];

describe('과목 나눠 받기 — 본문 없는 스냅숏 + 문제 본문', () => {
  it('mock: 먼저 받는 것엔 본문이 없고, 본문을 붙이면 getSnapshot과 같다', async () => {
    const port = createMockPort({ store: memoryStore() });
    const [whole, study, bodies] = [await port.getSnapshot(SEED_SUBJECT_ID), await port.getStudySnapshot(SEED_SUBJECT_ID), await port.getQuizBodies(SEED_SUBJECT_ID)];
    expect(whole.quizzes.length).toBeGreaterThan(0);
    for (const q of study.quizzes) {
      expect(hasBody(q)).toBe(false);
      expect(BODY_KEYS.filter((k) => k in q)).toEqual([]);
    }
    expect(study.lectures).toEqual([]);
    expect(joinQuizBodies(study.quizzes, bodies)).toEqual(whole.quizzes);
    // 숙련도는 본문 없이도 같게 센다
    expect(computeMastery(buildTree(study.nodes), study.quizzes, study.attempts)).toEqual(computeMastery(buildTree(whole.nodes), whole.quizzes, whole.attempts));
  });

  it('그 사이 지워져 본문이 없는 문제는 빼고, 본문 쪽 내용 해시를 따른다', async () => {
    const port = createMockPort({ store: memoryStore() });
    const whole = await port.getSnapshot(SEED_SUBJECT_ID);
    const [first, second] = studyOf(whole).quizzes;
    const joined = joinQuizBodies([first!, second!], [{ ...bodyOf(whole.quizzes[1]!), contentHash: '새 해시' }]);
    expect(joined.map((q) => q.id)).toEqual([second!.id]);
    expect(joined[0]!.contentHash).toBe('새 해시');
  });

  it('지문으로 거르는 생명과학 제외 문항은 본문이 온 뒤에 걸린다', () => {
    const node = { id: 'u', subjectId: 's', parentId: null, position: 'a0', kind: 'unit' as const, label: '9.1' };
    const quiz = { nodeId: 'u', coveredNodeIds: ['u'] };
    const text = '편형동물(예: 플라나리아)은 잘 발달한 체강을 가진다';
    const run = (quizzes: (typeof quiz & { question?: string })[]) => withBiologyExamContent({ nodes: [node], blocks: [], revisions: {}, quizzes }).quizzes.length;
    expect(run([quiz])).toBe(1);
    expect(run([{ ...quiz, question: text }])).toBe(0);
  });

  it('나눠 받기가 실패하면 전체로 대신 받고, 시간 초과는 더 무거운 요청을 얹지 않는다', async () => {
    const whole = vi.fn(async () => '전체');
    await expect(orWhole(Promise.resolve('가벼운 것'), whole)).resolves.toBe('가벼운 것');
    expect(whole).not.toHaveBeenCalled();
    await expect(orWhole(Promise.reject(new ApiError(404, '없는 주소')), whole)).resolves.toBe('전체');
    await expect(orWhole(Promise.reject(new ApiError(0, '끊김')), whole)).resolves.toBe('전체');
    whole.mockClear();
    await expect(orWhole(Promise.reject(new ApiError(0, '시간 초과', true)), whole)).rejects.toThrow('시간 초과');
    expect(whole).not.toHaveBeenCalled();
  });
});
