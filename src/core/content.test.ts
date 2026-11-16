import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID, SEED_V2_UNIT_ID, seedUnitId, seedV2ItemId } from '../data/mock/seed';
import type { ContentBlock } from '../types/schema';
import { isItemized, pageLabel, quizBlockIds, unitBlocks } from './content';

const snapshot = () => createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);

describe('콘텐츠 v2 묶기', () => {
  it('항목은 순서대로, 펫쌤 설명은 붙은 항목 아래로', async () => {
    const snap = await snapshot();
    const u = unitBlocks(SEED_V2_UNIT_ID, snap.blocks, snap.revisions);
    expect(u.items.map((i) => i.block.id)).toEqual([seedV2ItemId(0), seedV2ItemId(1), seedV2ItemId(2)]);
    expect(u.items.map((i) => i.supplements.length)).toEqual([1, 1, 0]);
    expect(u.items[1]!.supplements[0]!.block.note).toEqual({ style: 'emphasis', lectureDate: '2026-11-03' });
    expect(u.items[0]!.rev.sources).toEqual([expect.objectContaining({ from: 7, through: 8 })]);
    expect(u.looseSupplements).toEqual([]);
    expect(isItemized(u)).toBe(true);
  });

  it('v1 옛 단원은 브릿지 + 개념 하나 = 항목 하나로 읽는다', async () => {
    const snap = await snapshot();
    const u = unitBlocks(seedUnitId(1), snap.blocks, snap.revisions);
    expect(u.bridge).toBeDefined();
    expect(u.items).toHaveLength(1);
    expect(isItemized(u)).toBe(false);
  });

  it('붙은 항목이 사라진 펫쌤 설명은 단원 끝으로', async () => {
    const snap = await snapshot();
    const blocks = snap.blocks.filter((b) => b.id !== seedV2ItemId(0));
    const u = unitBlocks(SEED_V2_UNIT_ID, blocks, snap.revisions);
    expect(u.looseSupplements).toHaveLength(1);
  });

  it('개념 N개 중 M개 문제 있음: blockIds가 있으면 그 항목만', async () => {
    const snap = await snapshot();
    const asked = new Set(snap.quizzes.filter((q) => !q.retired).flatMap((q) => quizBlockIds(q, snap.blocks)));
    expect([0, 1, 2].map((i) => asked.has(seedV2ItemId(i)))).toEqual([false, true, false]);
  });

  it('수업 블록: 고른 쌤 것만, 기본 설명 뒤에 날짜 순으로', () => {
    const c = { id: 'c', nodeId: 'u', kind: 'concept' as const, position: 'a0', currentRevisionId: 'rc' };
    const sup = (id: string, position: string, note: NonNullable<ContentBlock['note']>): ContentBlock => ({ id, nodeId: 'u', kind: 'supplement', position, currentRevisionId: `r${id}`, anchorBlockId: 'c', note });
    const blocks: ContentBlock[] = [
      c,
      sup('l2', 'a1', { style: 'lecture', lectureDate: '2026-11-04', voice: 'ttak' }),
      sup('l1y', 'a2', { style: 'lecture', lectureDate: '2026-10-30', voice: 'yaya', star: true }),
      sup('l1', 'a3', { style: 'lecture', lectureDate: '2026-10-30', voice: 'ttak', star: true }),
      sup('e', 'a4', { style: 'explain', voice: 'ttak' }),
    ];
    const revisions = Object.fromEntries(blocks.map((b) => [b.id, { id: b.currentRevisionId, blockId: b.id, markdown: b.id, mediaKeys: [], source: 'skeleton' as const, createdAt: '' }]));
    expect(unitBlocks('u', blocks, revisions, 'ttak').items[0]!.supplements.map((p) => p.block.id)).toEqual(['e', 'l1', 'l2']);
    // 야야쌤은 10/30 수업만 있다 — 11/04는 다른 쌤 말투로 채우지 않는다
    expect(unitBlocks('u', blocks, revisions, 'yaya').items[0]!.supplements.map((p) => p.block.id)).toEqual(['l1y']);
  });

  it('출처 쪽 표시', () => {
    expect(pageLabel(72, 73)).toBe('72–73쪽');
    expect(pageLabel(12)).toBe('12쪽');
    expect(pageLabel(5, 5)).toBe('5쪽');
  });
});
