import { describe, expect, it } from 'vitest';
import type { ContentBlock } from '../../../types/schema';
import { buildLecturePlan, lecturePrefix } from './apply3';

const concept = (id: string, nodeId: string, position: string): ContentBlock => ({ id, nodeId, kind: 'concept', position, currentRevisionId: `r-${id}` });

describe('수업 블록 반영 계획', () => {
  let n = 0;
  const plan = () => buildLecturePlan({
    subjectId: 's', chapter: '1장', date: '2026-10-30', now: '2026-11-16T00:00:00.000Z',
    keys: { a01: 'b1', a02: 'b2' },
    blocks: [concept('b1', 'u1', 'a0'), concept('b2', 'u1', 'a1'), concept('x', 'u2', 'a0')],
    notes: [
      { chapter: '1장', key: 'a01', star: true, voice: 'ttak', markdown: '교수님이 시험에 낸다고 하셨어요.' },
      { chapter: '1장', key: 'a02', star: false, voice: 'yaya', markdown: '이거 손에 익혀 두래.' },
      { chapter: '1장', key: 'a99', star: false, voice: 'ttak', markdown: '없는 항목' },
    ],
    lectureIds: ['l1'], newId: () => `id${++n}`,
  });
  it('항목 아래에 날짜·쌤·⭐를 달고, 단원 맨 뒤에 차례로 놓는다', () => {
    const p = plan();
    expect(p.blocks.map((b) => [b.anchorBlockId, b.nodeId, b.note])).toEqual([
      ['b1', 'u1', { style: 'lecture', lectureDate: '2026-10-30', voice: 'ttak', star: true }],
      ['b2', 'u1', { style: 'lecture', lectureDate: '2026-10-30', voice: 'yaya' }],
    ]);
    expect(p.blocks[0]!.position > 'a1' && p.blocks[1]!.position > p.blocks[0]!.position).toBe(true);
    expect(p.revisions.every((r) => r.source === 'lecture')).toBe(true);
    expect(p.job.createdIds.blocks).toHaveLength(2);
    expect(p.appliedLectureIds).toEqual(['l1']);
  });
  it('개념 박스에 없는 키는 붙이지 않고 알려 준다', () => {
    expect(plan().skippedKeys).toEqual(['a99']);
  });
  it('요청 id는 장·날짜마다 따로 — 장 반영의 되돌리기(wf:)와 겹치지 않는다', () => {
    expect(plan().job.requestId.startsWith(lecturePrefix('1장', '2026-10-30'))).toBe(true);
    expect(lecturePrefix('1장').startsWith('wf:')).toBe(false);
  });
});
