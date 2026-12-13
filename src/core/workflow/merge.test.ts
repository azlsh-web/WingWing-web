import { describe, expect, it } from 'vitest';
import type { BlockRevision, ContentBlock, SubjectSnapshot } from '../../types/schema';
import { buildLectureMerge, buildMergePlan, buildPlan, cutQuizzes, readResult, type WfConfig, type WfPlan } from './index';

// 장을 다시 반영해도 id가 그대로인지 (2026-12-08, L-reapply). DB 쪽 시험은 server/tests/migrations.postgres.ts
const cfg: WfConfig = { materials: { 교재: { from: 1, through: 20 } }, figures: [], lectureDates: [] };
const skeleton = (a1 = '원핵세포는 핵막이 없다.') => `# 1장 세포 {교재 1-20}
## 1.1 세포의 종류
▸ a1 {교재 2}
${a1}
▸ a2 {교재 3}
진핵세포는 핵막이 있다.
## 1.2 세포막
▸ b1 {교재 5}
인지질 이중층
`;
const pets = '▸ a1 브릿지\n세포부터 볼게요.\n▸ a1 설명\n핵막 차이예요.\n▸ b1 브릿지\n막을 볼게요.\n▸ b1 설명\n두 겹이에요.';
const quizzes = 'Q ox | a1\n원핵세포는 핵막이 있다.\n- [ ] O | 없어요\n- [x] X | 맞아요\nQ ox | b1\n세포막은 한 겹이다.\n- [ ] O | 두 겹\n- [x] X | 맞아요';
const parse = (s: string, q = quizzes) => readResult({ skeleton: s, pets: { ttak: pets }, quizzes: q }, cfg).parsed;

/** buildPlan을 그대로 넣은 과목 = 처음 반영한 뒤의 스냅숏 */
function snapOf(plan: WfPlan): Pick<SubjectSnapshot, 'nodes' | 'blocks' | 'revisions' | 'quizzes'> {
  const revisions: Record<string, BlockRevision> = {};
  for (const r of plan.revisions) revisions[r.blockId] = r;
  return { nodes: plan.nodes, blocks: plan.blocks, revisions, quizzes: plan.quizzes };
}
let n = 0;
const ctx = { subjectId: 's', materialIds: { 교재: 'm' }, requestId: 'wf:1장:x', now: '2026-12-08T00:00:00Z', newId: () => `id${++n}` };
const first = () => buildPlan(parse(skeleton()), { ...ctx, afterPosition: null });

describe('장 다시 반영 = 겹치기 (buildMergePlan)', () => {
  it('같은 결과를 다시 넣으면 아무것도 새로 만들거나 지우지 않는다', () => {
    const p1 = first();
    const plan = buildMergePlan({ parsed: parse(skeleton()), snap: snapOf(p1), rootId: p1.nodes[0]!.id, parts: ['개념', '설명', '문제'], ctx });
    expect(plan.nodes).toEqual([]);
    expect(plan.blocks).toEqual([]);
    expect(plan.revisions).toEqual([]);
    expect(plan.removeBlockIds).toEqual([]);
    expect(plan.removeNodeIds).toEqual([]);
    expect(plan.quizzes).toEqual([]);
    expect(plan.retireQuizIds).toEqual([]);
    expect(plan.keyToBlockId).toEqual(p1.keyToBlockId);
  });

  it('글만 바뀌면 같은 블록에 새 리비전 — 블록 id·단원 id는 그대로', () => {
    const p1 = first();
    const plan = buildMergePlan({ parsed: parse(skeleton('원핵세포에는 핵막이 없다(고침).')), snap: snapOf(p1), rootId: p1.nodes[0]!.id, parts: ['개념'], ctx });
    expect(plan.blocks).toEqual([]);
    expect(plan.revisions.map((r) => [r.blockId, r.markdown, r.baseRevisionId])).toEqual([[p1.keyToBlockId.a1, '원핵세포에는 핵막이 없다(고침).', p1.blocks.find((b) => b.id === p1.keyToBlockId.a1)!.currentRevisionId]]);
    expect(plan.blockPointers).toEqual([{ blockId: p1.keyToBlockId.a1, currentRevisionId: plan.revisions[0]!.id }]);
  });

  it('목차가 바뀌어도 같은 키는 같은 블록: 옮기고, 새 항목만 새로, 빠진 항목은 빼기 후보', () => {
    const p1 = first();
    const moved = `# 1장 세포 {교재 1-20}
## 1.1 세포의 종류와 구조
▸ a1 {교재 2}
원핵세포는 핵막이 없다.
## 1.2 세포막
▸ a2 {교재 3}
진핵세포는 핵막이 있다.
▸ b1 {교재 5}
인지질 이중층
▸ c1 {교재 6}
막단백질
`;
    const q = quizzes + '\nQ ox | c1\n막단백질은 없다.\n- [ ] O | 있어요\n- [x] X | 맞아요';
    const snap = snapOf(p1);
    const unit11 = p1.nodes.find((x) => x.label === '1.1 세포의 종류')!.id;
    const unit12 = p1.nodes.find((x) => x.label === '1.2 세포막')!.id;
    const plan = buildMergePlan({ parsed: parse(moved, q), snap, rootId: p1.nodes[0]!.id, parts: ['개념', '설명', '문제'], ctx });
    expect(plan.nodes).toEqual([]); // 단원 둘 다 그대로 (1.1은 이름만 바뀜)
    expect(plan.nodeUpdates).toEqual([expect.objectContaining({ id: unit11, label: '1.1 세포의 종류와 구조' })]);
    expect(plan.blockUpdates).toEqual(expect.arrayContaining([expect.objectContaining({ id: p1.keyToBlockId.a2, nodeId: unit12, itemKey: 'a2' })]));
    expect(plan.blocks.filter((b) => b.kind === 'concept').map((b) => [b.itemKey, b.nodeId])).toEqual([['c1', unit12]]);
    expect(plan.keyToBlockId.a1).toBe(p1.keyToBlockId.a1);
    expect(plan.removeBlockIds).toEqual([]);
    // 문제: 같은 문제는 그대로, 새 문제만 넣고 새 블록·단원을 가리킨다
    expect(plan.retireQuizIds).toEqual([]);
    expect(plan.quizzes).toHaveLength(1);
    expect(plan.quizzes[0]!.blockIds).toEqual([plan.keyToBlockId.c1]);
    expect(plan.quizzes[0]!.nodeId).toBe(unit12);

    // 다음 반영에서 a2가 빠지면: 빼기 후보로 알리고, 그 항목을 묻는 문제가 숨겨질 것을 센다
    const gone = `# 1장 세포 {교재 1-20}\n## 1.1 세포의 종류\n▸ a1 {교재 2}\n원핵세포는 핵막이 없다.\n## 1.2 세포막\n▸ b1 {교재 5}\n인지질 이중층\n`;
    const quizOnA2 = { ...p1.quizzes[0]!, id: 'friend-q', authorId: 'u2', blockIds: [p1.keyToBlockId.a2!] };
    const snap2 = { ...snap, quizzes: [...snap.quizzes, quizOnA2] };
    const plan2 = buildMergePlan({ parsed: parse(gone), snap: snap2, rootId: p1.nodes[0]!.id, parts: ['개념', '설명', '문제'], ctx });
    expect(plan2.impact.removedItems).toEqual([p1.keyToBlockId.a2]);
    expect(cutQuizzes(snap2, plan2.removeBlockIds!, plan2.removeNodeIds!)).toEqual(['friend-q']);
    // 기록이 달려 남는 블록이면 문제도 안 끊긴다
    expect(cutQuizzes(snap2, plan2.removeBlockIds!, plan2.removeNodeIds!, { blocks: [p1.keyToBlockId.a2!], nodes: [] })).toEqual([]);
  });

  it('웹과제·기출(past-exam) 문제는 문제.md에 없어도 숨기지 않는다 — 문제.md에서 온 문제만 갈아 끼운다', () => {
    const p1 = first();
    const webhw = { ...p1.quizzes[0]!, id: 'webhw-13-01', source: 'past-exam' as const, pastExamLabel: '웹과제 1장 01번', question: '웹과제 문제', contentHash: 'webhw', blockIds: [p1.keyToBlockId.a1!] };
    const snap = { ...snapOf(p1), quizzes: [...p1.quizzes, webhw] };
    // 글만 바뀌고(그림 줄 추가) 문제.md는 같다
    const plan = buildMergePlan({ parsed: parse(skeleton('원핵세포는 핵막이 없다.\n![그림](fig:i1-a1-1)')), snap, rootId: p1.nodes[0]!.id, parts: ['개념', '설명', '문제'], ctx });
    expect(plan.retireQuizIds).toEqual([]);
    expect(plan.quizzes).toEqual([]);
    // 문제.md 문제가 바뀌면 그 문제만 갈아 끼운다 (웹과제는 그대로)
    const changed = quizzes.replace('원핵세포는 핵막이 있다.', '원핵세포에는 핵막이 있다.');
    const plan2 = buildMergePlan({ parsed: parse(skeleton(), changed), snap, rootId: p1.nodes[0]!.id, parts: ['개념', '설명', '문제'], ctx });
    expect(plan2.retireQuizIds).toEqual([p1.quizzes[0]!.id]);
  });

  it('따로 넣은 WingWing III(book 3) 문제는 문제.md를 다시 반영해도 숨기지 않는다', () => {
    const p1 = first();
    const third = { ...p1.quizzes[0]!, id: 'ww3-1', book: 3, question: 'WingWing III 문제', contentHash: 'ww3', blockIds: [p1.keyToBlockId.a1!] };
    const snap = { ...snapOf(p1), quizzes: [...p1.quizzes, third] };
    const changed = quizzes.replace('원핵세포는 핵막이 있다.', '원핵세포에는 핵막이 있다.');
    const plan = buildMergePlan({ parsed: parse(skeleton(), changed), snap, rootId: p1.nodes[0]!.id, parts: ['개념', '설명', '문제'], ctx });
    expect(plan.retireQuizIds).toEqual([p1.quizzes[0]!.id]);
  });

  it('사이트에서 따로 넣은 기출 단원(뼈대에 없음)은 빼지 않는다 — 문제 없는 빈 단원만 뺀다', () => {
    const p1 = first();
    const root = p1.nodes[0]!.id;
    const unit = (id: string, label: string, position: string) => ({ ...p1.nodes.find((x) => x.kind === 'unit')!, id, parentId: root, label, position });
    const concept = p1.blocks.find((b) => b.kind === 'concept')!;
    const block = { ...concept, id: 'past-block', nodeId: 'past-unit', itemKey: undefined, currentRevisionId: 'past-rev' };
    const rev = { ...p1.revisions.find((r) => r.blockId === concept.id)!, id: 'past-rev', blockId: 'past-block', markdown: '**생명의 기원**' };
    const past = { ...p1.quizzes[0]!, id: 'past-q', source: 'past-exam' as const, nodeId: 'past-unit', blockIds: ['past-block'], contentHash: 'past' };
    const base = snapOf(p1);
    const snap = {
      ...base,
      nodes: [...base.nodes, unit('past-unit', '생명의 기원', 'y'), unit('empty-unit', '빈 단원', 'z')],
      blocks: [...base.blocks, block],
      revisions: { ...base.revisions, 'past-block': rev },
      quizzes: [...base.quizzes, past],
    };
    const plan = buildMergePlan({ parsed: parse(skeleton('원핵세포는 핵막이 없다.\n![그림](fig:i1-a1-1)')), snap, rootId: root, parts: ['개념', '설명', '문제'], ctx });
    expect(plan.removeNodeIds).toEqual(['empty-unit']);
    expect(plan.removeBlockIds).toEqual([]);
    expect(cutQuizzes(snap, plan.removeBlockIds!, plan.removeNodeIds!)).toEqual([]);
  });

  it('키를 적기 전에 반영한 장(블록에 itemKey 없음)도 같은 글이면 같은 블록으로 잇는다', () => {
    const p1 = first();
    const snap = snapOf(p1);
    snap.blocks = snap.blocks.map((b): ContentBlock => { const c = { ...b }; delete c.itemKey; return c; });
    const renamed = skeleton().replace(/▸ a1/, '▸ x1').replace(/▸ a2/, '▸ x2').replace(/▸ b1/, '▸ y1');
    const plan = buildMergePlan({ parsed: readResult({ skeleton: renamed }, cfg).parsed, snap, rootId: p1.nodes[0]!.id, parts: ['개념'], ctx });
    expect(plan.blocks).toEqual([]);
    expect(plan.keyToBlockId).toEqual({ x1: p1.keyToBlockId.a1, x2: p1.keyToBlockId.a2, y1: p1.keyToBlockId.b1 });
    expect(plan.blockUpdates!.map((u) => u.itemKey).sort()).toEqual(['x1', 'x2', 'y1']); // 이번에 키를 적는다
  });

  it('개념을 다시 만들지 않았는데 목차가 다르면 멈춘다 (설명·문제만 갈아 끼울 때)', () => {
    const p1 = first();
    const other = skeleton() + '▸ z9 {교재 7}\n새 항목\n';
    expect(() => buildMergePlan({ parsed: parse(other), snap: snapOf(p1), rootId: p1.nodes[0]!.id, parts: ['문제'], ctx })).toThrow('개념도 함께');
  });
});

describe('수업 블록 맞추기 (buildLectureMerge)', () => {
  const unit = 'u1';
  const concept = (id: string, position: string): ContentBlock => ({ id, nodeId: unit, kind: 'concept', position, currentRevisionId: `r-${id}` });
  const keys = { a01: 'b1', a02: 'b2' };
  const line = (key: string, markdown: string, star = false) => ({ date: '2026-10-30', key, star, voice: 'ttak' as const, markdown });
  const base = { subjectId: 's', chapter: '1장', now: '2026-12-08T00:00:00Z', keys, lectureIds: ['l1'], requestPrefix: 'lec:1장:' };
  let k = 0;
  const newId = () => `n${++k}`;

  it('처음엔 붙이고, 다시 맞추면 같은 블록(글만 새 리비전) · 없어진 것만 뺀다 · 없는 키는 알린다', () => {
    const blocks = [concept('b1', 'a0'), concept('b2', 'a1')];
    const p1 = buildLectureMerge({ ...base, blocks, revisions: {}, lines: [line('a01', '시험에 낸대요', true), line('a02', '손에 익혀요'), line('a99', '없음')], newId });
    expect(p1.blocks.map((b) => [b.anchorBlockId, b.note])).toEqual([
      ['b1', { style: 'lecture', lectureDate: '2026-10-30', voice: 'ttak', star: true }],
      ['b2', { style: 'lecture', lectureDate: '2026-10-30', voice: 'ttak' }],
    ]);
    expect(p1.skippedKeys).toEqual(['a99']);
    expect(p1.job.requestId.startsWith('lec:1장:')).toBe(true);
    const revisions = Object.fromEntries(p1.revisions.map((r) => [r.blockId, r]));
    const after = [...blocks, ...p1.blocks];
    const p2 = buildLectureMerge({ ...base, blocks: after, revisions, lines: [line('a01', '시험에 꼭 낸대요', true)], newId });
    expect(p2.blocks).toEqual([]);
    expect(p2.revisions.map((r) => [r.blockId, r.markdown])).toEqual([[p1.blocks[0]!.id, '시험에 꼭 낸대요']]);
    expect(p2.removeBlockIds).toEqual([p1.blocks[1]!.id]);
  });
});
