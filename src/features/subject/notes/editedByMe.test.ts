import { describe, expect, it } from 'vitest';
import { editedByMe } from './view';

describe('"내가 고침" 표시', () => {
  const edited = new Set(['b1', 'n1']);
  it('이 블록 글을 고쳤으면', () => {
    expect(editedByMe(edited, { blockId: 'b1', nodeId: 'n9', part: 'supplement', withTitle: false })).toBe(true);
    expect(editedByMe(edited, { blockId: 'b2', nodeId: 'n9', part: 'item', withTitle: true })).toBe(false);
  });
  it('단원 제목은 그 제목을 함께 고치는 개념 · 첫 항목에만', () => {
    expect(editedByMe(edited, { blockId: 'b2', nodeId: 'n1', part: 'item', withTitle: true })).toBe(true);
    expect(editedByMe(edited, { blockId: 'b2', nodeId: 'n1', part: 'concept', withTitle: true })).toBe(true);
    expect(editedByMe(edited, { blockId: 'b3', nodeId: 'n1', part: 'item', withTitle: false })).toBe(false);
    expect(editedByMe(edited, { blockId: 'b4', nodeId: 'n1', part: 'bridge', withTitle: true })).toBe(false);
  });
  it('✏️를 못 쓰면(내 화면 글 없음) 표시 없음', () => {
    expect(editedByMe(undefined, { blockId: 'b1', nodeId: 'n1', part: 'item', withTitle: true })).toBe(false);
  });
});
