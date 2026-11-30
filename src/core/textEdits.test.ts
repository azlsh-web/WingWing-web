import { describe, expect, it } from 'vitest';
import type { BlockRevision, SubjectSnapshot, TextEdit, TreeNodeRow } from '../types/schema';
import { editedIds, withTextEdits } from './textEdits';

const rev = (blockId: string, markdown: string) => ({ id: `r-${blockId}`, blockId, markdown, mediaKeys: [] } as unknown as BlockRevision);
const node = (id: string, label: string) => ({ id, label } as unknown as TreeNodeRow);
const snap = {
  nodes: [node('n1', '1.1 세포막'), node('n2', '1.2 핵')],
  revisions: { b1: rev('b1', '원래 개념'), b2: rev('b2', '원래 펫쌤') },
} as unknown as SubjectSnapshot;
const edit = (e: Partial<TextEdit>) => ({ id: 'e', userId: 'u', subjectId: 's', text: '', updatedAt: '', ...e } as TextEdit);

describe('내 화면 글 덮기', () => {
  it('고친 블록 글과 목차 이름만 바뀌고 공식 데이터는 그대로', () => {
    const mine = withTextEdits(snap, [edit({ blockId: 'b2', text: '내 펫쌤' }), edit({ nodeId: 'n1', text: '세포막!' })]);
    expect(mine.revisions.b1!.markdown).toBe('원래 개념');
    expect(mine.revisions.b2!.markdown).toBe('내 펫쌤');
    expect(mine.revisions.b2!.id).toBe('r-b2');
    expect(mine.nodes.map((n) => n.label)).toEqual(['세포막!', '1.2 핵']);
    expect(snap.revisions.b2!.markdown).toBe('원래 펫쌤');
    expect(snap.nodes[0]!.label).toBe('1.1 세포막');
  });
  it('고친 것이 없으면 같은 객체, 사라진 블록의 글은 무시', () => {
    expect(withTextEdits(snap, [])).toBe(snap);
    expect(withTextEdits(snap, [edit({ blockId: 'gone', text: 'x' })]).revisions.gone).toBeUndefined();
  });
  it('고친 자리 id 모음', () => {
    expect([...editedIds([edit({ blockId: 'b1' }), edit({ nodeId: 'n2' })])]).toEqual(['b1', 'n2']);
  });
});
