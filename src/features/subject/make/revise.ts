import { allItems, buildPlan, readResult, positionBetween, type WfParsed } from '../../../core';
import type { ApplyPlan, ContentBlock, SubjectSnapshot } from '../../../types/schema';
import type { MakePart } from './generation';
import type { Workbench } from './workbench';

const shape = (headings: WfParsed['chapters']): string => JSON.stringify(headings.map((h) => ({ keys: h.items.map((i) => i.key), children: shape(h.children) })));
export const sameRevisionStructure = (skeleton: string, parsed: WfParsed) => shape(readResult({ skeleton }, { materials: {}, figures: [], lectureDates: [] }).parsed.chapters) === shape(parsed.chapters);

/** 기존 항목과 사용자 기록을 연결한 ID를 유지한 채 요청한 종류만 갱신한다. */
export function buildRevisionPlan(input: { snap: SubjectSnapshot; wb: Workbench; chapter: string; parsed: WfParsed; parts: MakePart[]; now: string; newId?: () => string }): ApplyPlan & { renames: { id: string; label: string }[] } {
  const { snap, wb, chapter, parsed, parts, now } = input;
  const keys = wb.applied[chapter]?.keys;
  if (!keys) throw new Error(`${chapter}의 기존 항목 연결 정보가 없어요. 먼저 현재 원고와 연결 정보를 복구해야 해요.`);
  const old = readResult({ skeleton: wb.results[chapter]?.['개념.md'] ?? wb.results[chapter]?.['뼈대.md'] ?? '' }, { materials: {}, figures: [], lectureDates: [] }).parsed;
  if (shape(old.chapters) !== shape(parsed.chapters)) throw new Error(`${chapter}의 항목 키·순서·목차 계층이 바뀌었어요. 기존 구조를 유지해 다시 만들어 주세요. 새 주제는 별도 장으로 넣어요.`);
  const newId = input.newId ?? (() => crypto.randomUUID());
  const fresh = buildPlan(parsed, { subjectId: snap.subject.id, materialIds: Object.fromEntries(Object.values(wb.processed.materials).map((m) => [m.short, m.materialId])), afterPosition: null, requestId: `rev:${chapter}:${now}`, now, newId, note: `${chapter} ${parts.join('·')} 개선` });
  const byId = new Map(snap.blocks.map((b) => [b.id, b]));
  const blockMap = new Map<string, string>();
  const nodeMap = new Map<string, string>();
  for (const { item } of allItems(parsed.chapters)) {
    const before = byId.get(keys[item.key] ?? '');
    const temp = fresh.blocks.find((b) => b.id === fresh.keyToBlockId[item.key]);
    if (!before || before.kind !== 'concept' || !temp) throw new Error(`${chapter} ${item.key}의 기존 항목을 찾지 못했어요.`);
    blockMap.set(temp.id, before.id);
    nodeMap.set(temp.nodeId, before.nodeId);
  }
  const renames: { id: string; label: string }[] = [];
  const rename = (before: WfParsed['chapters'][number], after: WfParsed['chapters'][number]): string => {
    const children = before.children.map((child, i) => rename(child, after.children[i]!));
    const id = before.items.length ? byId.get(keys[before.items[0]!.key]!)?.nodeId : snap.nodes.find((n) => n.id === children[0])?.parentId;
    if (!id) throw new Error('목차 연결 정보를 찾지 못했어요.');
    if (before.label !== after.label) renames.push({ id, label: after.label });
    return id;
  };
  if (parts.includes('개념')) old.chapters.forEach((ch, i) => rename(ch, parsed.chapters[i]!));
  const plan: ApplyPlan & { renames: { id: string; label: string }[] } = { job: fresh.job, nodes: [], summaryUpdates: [], blocks: [], revisions: [], blockPointers: [], quizzes: [], renames };
  const last = new Map<string, string>();
  const first = new Map<string, string>();
  for (const b of snap.blocks) {
    if (!last.has(b.nodeId) || last.get(b.nodeId)! < b.position) last.set(b.nodeId, b.position);
    if (!first.has(b.nodeId) || first.get(b.nodeId)! > b.position) first.set(b.nodeId, b.position);
  }
  const claimed = new Set<string>();
  for (const b of fresh.blocks) {
    if (b.kind === 'concept' ? !parts.includes('개념') : !parts.includes('설명')) continue;
    const nodeId = nodeMap.get(b.nodeId);
    if (!nodeId) throw new Error('단원 연결 정보가 없어요.');
    const anchorBlockId = b.anchorBlockId ? blockMap.get(b.anchorBlockId) : undefined;
    const prior = b.kind === 'concept' ? byId.get(blockMap.get(b.id)!) : snap.blocks.find((x) => !claimed.has(x.id) && x.nodeId === nodeId && x.kind === b.kind && x.anchorBlockId === anchorBlockId && x.note?.style === b.note?.style && x.note?.voice === b.note?.voice);
    const rev = fresh.revisions.find((r) => r.id === b.currentRevisionId)!;
    if (prior) {
      if (b.kind === 'concept' && JSON.stringify(prior.note) !== JSON.stringify(b.note)) throw new Error('소주제 묶음은 유지해 주세요.');
      claimed.add(prior.id);
      plan.revisions.push({ ...rev, blockId: prior.id, baseRevisionId: prior.currentRevisionId, ...(snap.revisions[prior.id]?.sources?.length && !rev.sources?.length ? { sources: snap.revisions[prior.id]!.sources } : {}) });
      plan.blockPointers.push({ blockId: prior.id, currentRevisionId: rev.id });
    } else {
      const position = b.kind === 'bridge' ? positionBetween(null, first.get(nodeId) ?? null) : positionBetween(last.get(nodeId) ?? null, null);
      (b.kind === 'bridge' ? first : last).set(nodeId, position);
      const block: ContentBlock = { ...b, nodeId, position, ...(anchorBlockId ? { anchorBlockId } : {}) };
      plan.blocks.push(block);
      plan.revisions.push(rev);
    }
  }
  if (parts.includes('문제')) {
    const ids = new Set(Object.values(keys));
    const previous = snap.quizzes.filter((q) => !q.retired && !q.authorId && q.blockIds?.some((id) => ids.has(id)));
    const hashes = new Set(fresh.quizzes.map((q) => q.contentHash));
    plan.retireQuizIds = previous.filter((q) => !hashes.has(q.contentHash)).map((q) => q.id);
    for (const q of fresh.quizzes) {
      if (previous.some((oldQuiz) => oldQuiz.contentHash === q.contentHash)) continue;
      plan.quizzes.push({ ...q, nodeId: nodeMap.get(q.nodeId)!, coveredNodeIds: q.coveredNodeIds.map((id) => nodeMap.get(id)!), blockIds: q.blockIds?.map((id) => blockMap.get(id)!), choices: q.choices.map((c) => ({ ...c, ...(c.reviewBlockId ? { reviewBlockId: blockMap.get(c.reviewBlockId)! } : {}) })) });
    }
  }
  plan.job = { ...plan.job, createdIds: { nodes: [], blocks: plan.blocks.map((b) => b.id), revisions: plan.revisions.map((r) => r.id), quizzes: plan.quizzes.map((q) => q.id), assets: [], retiredQuizzes: plan.retireQuizIds ?? [] } };
  return plan;
}
