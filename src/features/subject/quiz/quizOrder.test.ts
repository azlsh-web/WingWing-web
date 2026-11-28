import { expect, it, vi } from 'vitest';
import type { ContentBlock, Quiz, TreeNodeRow } from '../../../types/schema';
import { quizOrder } from './quizOrder';

const unit = (id: string, position: string): TreeNodeRow => ({ id, position, label: id, parentId: null, subjectId: 's', kind: 'unit' });
const concept = (id: string, nodeId: string, position: string): ContentBlock => ({ id, nodeId, position, kind: 'concept', currentRevisionId: id });
const quiz = (id: string, nodeId: string, blockIds?: string[]): Quiz => ({
  id, nodeId, blockIds, subjectId: 's', coveredNodeIds: [nodeId], question: id, format: 'ox', source: 'ai',
  choices: [], answerIndex: 0, retired: false, contentHash: id, createdAt: '2026-11-28T00:00:00Z',
});

const snap = {
  nodes: [unit('unit-b', 'a1'), unit('unit-a', 'a0')],
  blocks: [concept('concept-2', 'unit-a', 'a1'), concept('concept-3', 'unit-b', 'a0'), concept('concept-1', 'unit-a', 'a0')],
};
const quizzes = [
  quiz('다른 단원', 'unit-b', ['concept-3']),
  quiz('연결 정보 없음', 'unit-a'),
  quiz('두 번째 개념', 'unit-a', ['concept-2']),
  quiz('첫 번째 개념', 'unit-a', ['삭제된 개념', 'concept-1']),
];

it('같은 시각에 생성한 문제도 목차와 연결된 개념 순으로 정렬한다', () => {
  expect(quizOrder(snap, quizzes, false)).toEqual(['첫 번째 개념', '두 번째 개념', '연결 정보 없음', '다른 단원']);
});

it('무작위를 선택하면 문제를 빠뜨리거나 중복시키지 않고 순서를 섞는다', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  try {
    expect(quizOrder(snap, quizzes, true)).toEqual(['연결 정보 없음', '두 번째 개념', '첫 번째 개념', '다른 단원']);
  } finally {
    random.mockRestore();
  }
});
