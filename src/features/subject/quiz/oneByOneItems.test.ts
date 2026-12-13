import { describe, expect, it } from 'vitest';
import type { Quiz, TreeNode } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { flattenWorkbook, jumpIndex, tallyResults, trackStart } from './oneByOneItems';
import type { WorkbookGroup } from './workbookOrder';

function quiz(id: string, nodeId: string): Quiz {
  return {
    id, subjectId: 'subject', nodeId, coveredNodeIds: [nodeId], blockIds: [id],
    question: id, format: 'ox', source: 'ai', choices: [], answerIndex: 0, retired: false,
    contentHash: 'h-' + id, createdAt: '2026-11-01T00:00:00Z',
  };
}
const unit = (id: string): Unit => ({ node: { id, label: id } as TreeNode, blocks: { items: [] } as unknown as Unit['blocks'] });
const units = [unit('u1'), unit('u2'), unit('u3')];
const groups = new Map<string, WorkbookGroup[]>([
  ['u1', [{ topic: '처음', entries: [{ quiz: quiz('a', 'u1'), number: 1 }, { quiz: quiz('b', 'u1'), number: 2, blockId: 'blk' }] }]],
  ['u3', [{ entries: [{ quiz: quiz('c', 'u3'), number: 5 }] }, { itemId: 'i', topic: '둘째', entries: [{ quiz: quiz('d', 'u3'), number: 6 }] }]],
]);

describe('한 문제씩 보기', () => {
  it('문제집 목록과 같은 순서 · 번호로 한 줄로 편다 (문제 없는 단원은 건너뜀)', () => {
    const items = flattenWorkbook(units, groups);
    expect(items.map(({ quiz, number, node }) => [quiz.id, number, node.id])).toEqual([['a', 1, 'u1'], ['b', 2, 'u1'], ['c', 5, 'u3'], ['d', 6, 'u3']]);
    // 열쇠는 문제집 풀이 상태와 같다 (id + 내용)
    expect(items[0]!.key).toBe('a:h-a');
    expect(items[1]).toMatchObject({ blockId: 'blk', topic: '처음' });
    expect(items[2]).not.toHaveProperty('topic');
    expect(items[3]!.topic).toBe('둘째');
  });

  it('진행도 점은 지금 문제를 가운데 두고 몇 개만 (처음 · 끝에서는 붙는다)', () => {
    expect(trackStart(0, 9, 5)).toBe(0);
    expect(trackStart(4, 9, 5)).toBe(2);
    expect(trackStart(8, 9, 5)).toBe(4);
    expect(trackStart(1, 3, 5)).toBe(0);
    expect(trackStart(5, 9, 3)).toBe(4);
  });

  it('목차 · 문제 자리 명령을 몇 번째 문제로 바꾼다', () => {
    const items = flattenWorkbook(units, groups);
    expect(jumpIndex(items, 'u3')).toBe(2);
    expect(jumpIndex(items, 'u1', 'd:q')).toBe(3);
    expect(jumpIndex(items, null)).toBe(0);
    expect(jumpIndex(items, 'u2')).toBe(-1);
    expect(jumpIndex([], null)).toBe(-1);
  });

  it('이번에 푼 결과를 센다', () => {
    expect(tallyResults(['o', undefined, 'x', 'o', 'peek'])).toEqual({ o: 2, peek: 1, x: 1 });
  });
});
