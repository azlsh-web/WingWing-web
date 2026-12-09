import { describe, expect, it } from 'vitest';
import guide from '../../../tools/workflow/지시서/게임.md?raw';
import type { BlockRevision } from '../../types/schema';
import { buildPlan } from './plan';
import { readResult } from './index';
import { buildGamePlan, gameFigureKey, gameTexts, readGameChapter, readGameItem, readGameUnit, splitGameFile } from './game';

// 지시서의 예시 세 덩어리(장 머리 · 단원 · 항목)를 이으면 그대로 한 장짜리 게임.md가 된다 — 지시서와 읽는 코드가 어긋나면 여기서 깨진다
const example = [...guide.replace(/\r\n/g, '\n').matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');

const skeleton = `# 7장 진화 사상과 소진화

## 7.1 진화사상의 발전

### 7.1.1 진화적 변화 인지

▸ a01
**아리스토텔레스** — 자연사 연구를 시작한 고대 그리스 철학자다.
`;

function chapter() {
  let n = 0;
  const newId = () => `id-${++n}`;
  const plan = buildPlan(readResult({ skeleton }, { materials: {}, figures: [], lectureDates: [] }).parsed, { subjectId: 's', materialIds: {}, afterPosition: null, requestId: 'r', now: '2026-12-09T00:00:00.000Z', newId });
  const revisions: Record<string, BlockRevision> = Object.fromEntries(plan.revisions.map((r) => [r.blockId, r]));
  const rootId = plan.nodes.find((x) => !x.parentId)!.id;
  return { snap: { nodes: plan.nodes, blocks: plan.blocks, revisions }, rootId, newId };
}

const ctx = (newId: () => string) => ({ subjectId: 's', requestId: 'game:7장:t', now: '2026-12-09T01:00:00.000Z', newId });

describe('게임 글 읽기', () => {
  const file = splitGameFile(example);

  it('지시서 예시를 장 머리 · 단원 · 항목으로 나눈다', () => {
    expect(file.title).toBe('7장 진화 사상과 소진화');
    expect(file.units.map((u) => u.title)).toEqual(['7.1.1 진화적 변화 인지']);
    expect(file.units[0]!.items.map((i) => i.key)).toEqual(['a01']);
  });

  it('장 머리: 보스 · 전리품 · 흐름 · 사례', () => {
    const c = readGameChapter(file.head)!;
    expect(c).toMatchObject({ emoji: '👑', name: '고정사다리 대왕', subtitle: '소진화의 문을 지키는 자' });
    expect(c.loot).toMatchObject({ emoji: '🧬', rarity: '전설' });
    expect(c.flow).toHaveLength(5);
    expect(c.caseTitle).toBe('항생제를 이기는 세균');
    expect(c.caseSteps).toHaveLength(3);
    expect(c.next).toContain('8장');
  });

  it('단원: 소보스 · 안내원 질문 · 정리', () => {
    const u = readGameUnit(file.units[0]!.markdown)!;
    expect(u.name).toBe('사다리 수문장');
    expect(u.guideQuestion.endsWith('?')).toBe(true);
    expect(u.summary).toHaveLength(5);
    expect(u.loot?.rarity).toBe('희귀');
  });

  it('항목: 몹 · 대사 · 왜 · OX(풀이 포함)', () => {
    const it2 = readGameItem(file.units[0]!.items[0]!.markdown)!;
    expect(it2.name).toBe('고정사다리 정령');
    expect(it2.talk.hint).toContain('무기물');
    expect(it2.why.length).toBeGreaterThan(60);
    expect(it2.ox.map((q) => q.answer)).toEqual([true, false, false, true]);
    expect(it2.ox.every((q) => q.why)).toBe(true);
  });

  it('그림 키는 단원 이름 대신 항목 키로', () => {
    expect(gameFigureKey(7, 'boss')).toBe('game7-boss');
    expect(gameFigureKey(7, { unit: 'a01' })).toBe('game7-u-a01');
    expect(gameFigureKey(7, { item: 'a01' })).toBe('game7-a01');
  });
});

describe('게임 글 반영 계획', () => {
  it('처음: 장 노드 · 단원 노드 · 개념 블록(anchor)마다 game 블록 하나', () => {
    const { snap, rootId, newId } = chapter();
    const { plan, problems } = buildGamePlan({ text: example, snap, rootId, ctx: ctx(newId) });
    expect(problems).toEqual([]);
    expect(plan!.blocks.map((b) => b.kind)).toEqual(['game', 'game', 'game']);
    const concept = snap.blocks.find((b) => b.itemKey === 'a01')!;
    expect(plan!.blocks[0]!.nodeId).toBe(rootId);
    expect(plan!.blocks[1]).toMatchObject({ nodeId: concept.nodeId });
    expect(plan!.blocks[1]!.anchorBlockId).toBeUndefined();
    expect(plan!.blocks[2]).toMatchObject({ nodeId: concept.nodeId, anchorBlockId: concept.id });
    expect(plan!.stats).toMatchObject({ created: 3, units: 1, items: 1, ox: 4 });
    // 게임 화면이 읽는 모양
    const texts = gameTexts({ blocks: [...snap.blocks, ...plan!.blocks], revisions: { ...snap.revisions, ...Object.fromEntries(plan!.revisions.map((r) => [r.blockId, r])) } });
    expect(readGameChapter(texts.byNode.get(rootId)!)?.name).toBe('고정사다리 대왕');
    expect(readGameItem(texts.byConcept.get(concept.id)!)?.ox).toHaveLength(4);
  });

  it('다시: 같은 글은 그대로, 바뀐 글은 같은 블록에 새 리비전', () => {
    const { snap, rootId, newId } = chapter();
    const first = buildGamePlan({ text: example, snap, rootId, ctx: ctx(newId) }).plan!;
    const after = {
      nodes: snap.nodes,
      blocks: [...snap.blocks, ...first.blocks],
      revisions: { ...snap.revisions, ...Object.fromEntries(first.revisions.map((r) => [r.blockId, r])) },
    };
    const same = buildGamePlan({ text: example, snap: after, rootId, ctx: ctx(newId) }).plan!;
    expect(same.stats).toMatchObject({ created: 0, changed: 0, same: 3, removed: 0 });
    const edited = buildGamePlan({ text: example.replace('몹: 🪜 고정사다리 정령', '몹: 🪜 사다리 고집쟁이'), snap: after, rootId, ctx: ctx(newId) }).plan!;
    expect(edited.stats).toMatchObject({ created: 0, changed: 1, same: 2 });
    expect(edited.blockPointers[0]!.blockId).toBe(first.blocks[2]!.id);
  });

  it('사이트에 없는 항목 키 · 모자란 OX는 반영하지 않는다', () => {
    const { snap, rootId, newId } = chapter();
    const wrongKey = buildGamePlan({ text: example.replace('▸ a01', '▸ z99'), snap, rootId, ctx: ctx(newId) });
    expect(wrongKey.plan).toBeNull();
    expect(wrongKey.problems.map((p) => p.message).join()).toContain('z99');
    const fewOx = example.replace(/X\) 아리스토텔레스의 사다리에서는[^\n]*\n→[^\n]*\n/, '');
    const few = buildGamePlan({ text: fewOx, snap, rootId, ctx: ctx(newId) });
    expect(few.plan).toBeNull();
    expect(few.problems[0]!.message).toContain('OX');
  });
});

describe('생명과학 NEW mock에 게임 글', () => {
  it('Work/<장>/게임.md가 있는 장마다 장 머리 · 단원 · 몹 블록이 같은 반영 함수로 들어간다', async () => {
    const { bioNewSubject, BIO_NEW_CHAPTERS } = await import('../../data/mock/bioFixture');
    const s = bioNewSubject('s');
    const games = s.blocks.filter((b) => b.kind === 'game');
    const tops = new Set(s.nodes.filter((n) => !n.parentId).map((n) => n.id));
    expect(games.filter((b) => tops.has(b.nodeId))).toHaveLength(BIO_NEW_CHAPTERS.length);
    const revisions = Object.fromEntries(s.revisions.map((r) => [r.blockId, r]));
    const items = games.filter((b) => b.anchorBlockId).map((b) => readGameItem(revisions[b.id]!.markdown));
    expect(items.length).toBeGreaterThan(250);
    expect(items.every((it) => it && it.ox.length >= 4)).toBe(true);
  });
});
