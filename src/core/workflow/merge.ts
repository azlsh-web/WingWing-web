/**
 * 장 다시 반영 = 있던 장 위에 새 결과를 겹친다 (2026-12-08, L-reapply).
 * 예전에는 앞 반영을 되돌리고(지우고) 새 id로 다시 넣어, 블록에 달린 펜·포스트잇·내 화면 글이 함께 지워지고 문제는 사라진 단원을 가리켰다.
 *   같은 항목 키 → 같은 블록 id (글이 바뀌면 새 리비전만), 항목이 모인 단원 → 같은 단원 id (이름·자리가 바뀌어도)
 *   새 키만 새 블록, 빠진 키·단원은 removeBlockIds·removeNodeIds — DB(apply_plan)가 누군가의 기록이 달린 것은 지우지 않고 남긴다
 * 순수 함수 — 사이트 🪄와 CLI(server/scripts/workflow.ts)가 같이 쓴다.
 */
import type { ApplyPlan, BlockRevision, ContentBlock, Id, LectureSession, PetVoice, Quiz, SubjectSnapshot, TreeNodeRow } from '../../types/schema';
import { PROTOCOL } from '../../types/schema';
import { positionBetween } from '../position';
import type { WfParsed } from './check';
import type { WfHeading } from './format';
import { buildPlan, type WfPlanContext } from './plan';

export type MergePart = '개념' | '설명' | '문제';
type Snap = Pick<SubjectSnapshot, 'nodes' | 'blocks' | 'revisions' | 'quizzes'>;

export type MergePlan = ApplyPlan & {
  /** 반영 뒤 항목 키 → 블록 id (작업대·수업 블록이 쓴다) */
  keyToBlockId: Record<string, Id>;
  /** 반영 전 미리보기용: 빼려는 항목(개념 블록)·단원, 새 문제로 갈아 끼워 숨기는 문제 */
  impact: { removedItems: Id[]; removedNodes: Id[]; replacedQuizzes: Id[] };
};

const json = (v: unknown) => JSON.stringify(v ?? null);
const byPos = <T extends { position: string; id: string }>(a: T, b: T) => (a.position < b.position ? -1 : a.position > b.position ? 1 : a.id < b.id ? -1 : 1);

/** 장 최상위 노드 아래 전부 (자기 포함, 앞 순서) */
export function chapterNodes(nodes: TreeNodeRow[], rootId: Id): TreeNodeRow[] {
  const kids = new Map<Id | null, TreeNodeRow[]>();
  for (const n of nodes) kids.set(n.parentId, [...(kids.get(n.parentId) ?? []), n]);
  const root = nodes.find((n) => n.id === rootId);
  if (!root) return [];
  const out: TreeNodeRow[] = [];
  const walk = (n: TreeNodeRow) => { out.push(n); for (const c of [...(kids.get(n.id) ?? [])].sort(byPos)) walk(c); };
  walk(root);
  return out;
}

/** 블록 하나가 든 장의 최상위 노드 */
export function rootOf(nodes: TreeNodeRow[], nodeId: Id | undefined): Id | undefined {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let n = nodeId ? byId.get(nodeId) : undefined;
  for (let guard = 0; n?.parentId && guard < 64; guard++) n = byId.get(n.parentId);
  return n?.id;
}

/** 머리 → 앞 순서 목록 (buildPlan이 노드를 넣는 순서와 같다) */
function preorder(chapters: WfHeading[]): WfHeading[] {
  const out: WfHeading[] = [];
  const walk = (h: WfHeading) => { out.push(h); h.children.forEach(walk); };
  chapters.forEach(walk);
  return out;
}

export function buildMergePlan(input: {
  parsed: WfParsed;
  snap: Snap;
  /** 다시 반영할 장의 최상위 노드 (지금 DB) */
  rootId: Id;
  /** 작업대가 기억한 항목 키 → 블록 id. 블록에 적힌 itemKey가 우선 */
  keys?: Record<string, Id>;
  /** 이번에 다시 만든 종류. 안 만든 종류는 그대로 둔다 */
  parts: MergePart[];
  /** 설명을 다시 만들 때 갈아 끼울 옛 설명 블록 (기본: 수업 블록 빼고 브릿지·설명·강조 전부) */
  supplementScope?: (b: ContentBlock) => boolean;
  ctx: Omit<WfPlanContext, 'afterPosition' | 'beforePosition'>;
}): MergePlan {
  const { parsed, snap, rootId, parts } = input;
  const concept = parts.includes('개념');
  const root = snap.nodes.find((n) => n.id === rootId);
  if (!root) throw new Error('다시 반영할 장을 찾지 못했어요.');
  if (parsed.chapters.length !== 1) throw new Error('장은 하나씩 다시 반영해요.');
  const newId = input.ctx.newId ?? (() => crypto.randomUUID());
  const fresh = buildPlan(parsed, { ...input.ctx, newId, afterPosition: null, beforePosition: null });
  const heads = preorder(parsed.chapters);
  const temps = fresh.nodes; // heads[i] ↔ temps[i]

  const oldNodes = chapterNodes(snap.nodes, rootId);
  const oldNodeById = new Map(oldNodes.map((n) => [n.id, n]));
  const oldBlocks = snap.blocks.filter((b) => oldNodeById.has(b.nodeId));
  const oldConcepts = oldBlocks.filter((b) => b.kind === 'concept').sort(byPos);
  const md = (b: ContentBlock) => snap.revisions[b.id]?.markdown ?? '';

  // ── 1. 항목 짝: 키 → 같은 글 → 같은 이름 단원의 같은 순서(키가 없던 옛 반영)
  const blockOf = new Map<Id, Id>(); // 새 임시 블록 → 있던 블록
  const usedBlock = new Set<Id>();
  const oldByKey = new Map<string, ContentBlock>();
  for (const b of oldConcepts) if (b.itemKey && !oldByKey.has(b.itemKey)) oldByKey.set(b.itemKey, b);
  for (const [k, id] of Object.entries(input.keys ?? {})) {
    const b = oldConcepts.find((x) => x.id === id);
    if (b && !oldByKey.has(k)) oldByKey.set(k, b);
  }
  const tempOfKey = fresh.keyToBlockId;
  const pair = (key: string, b: ContentBlock | undefined) => {
    if (!b || usedBlock.has(b.id) || blockOf.has(tempOfKey[key]!)) return;
    blockOf.set(tempOfKey[key]!, b.id);
    usedBlock.add(b.id);
  };
  heads.forEach((h) => h.items.forEach((it) => pair(it.key, oldByKey.get(it.key))));
  heads.forEach((h) => h.items.forEach((it) => pair(it.key, oldConcepts.find((b) => !usedBlock.has(b.id) && md(b).trim() === it.markdown.trim()))));
  heads.forEach((h) => {
    if (!h.items.length) return;
    const same = oldNodes.filter((n) => n.kind === 'unit' && n.label === h.label);
    for (const n of same) {
      const inUnit = oldConcepts.filter((b) => b.nodeId === n.id);
      if (inUnit.length !== h.items.length) continue;
      h.items.forEach((it, i) => pair(it.key, inUnit[i]));
    }
  });

  // ── 2. 단원 짝: 최상위 = 그 장, 단원 = 항목이 가장 많이 모인 옛 단원, 나머지 = 자식이 모인 옛 부모 → 같은 부모 아래 같은 이름
  const nodeOf = new Map<Id, Id>(); // 임시 노드 → 있던 노드
  const usedNode = new Set<Id>([rootId]);
  nodeOf.set(temps[0]!.id, rootId);
  const take = (t: TreeNodeRow, cands: TreeNodeRow[]) => {
    const c = cands.find((o) => !usedNode.has(o.id) && (o.kind === 'unit') === (t.kind === 'unit'));
    if (!c) return;
    nodeOf.set(t.id, c.id);
    usedNode.add(c.id);
  };
  const vote = (ids: Id[]) => {
    const n = new Map<Id, number>();
    for (const id of ids) n.set(id, (n.get(id) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => oldNodeById.get(id)!).filter(Boolean);
  };
  temps.forEach((t, i) => {
    if (t.kind !== 'unit' || nodeOf.has(t.id)) return;
    const ids = heads[i]!.items.map((it) => blockOf.get(tempOfKey[it.key]!)).filter((x): x is Id => !!x);
    take(t, vote(ids.map((id) => oldConcepts.find((b) => b.id === id)!.nodeId)));
  });
  for (const t of [...temps].reverse()) {
    if (t.kind === 'unit' || nodeOf.has(t.id)) continue;
    const kids = temps.filter((c) => c.parentId === t.id && nodeOf.has(c.id)).map((c) => oldNodeById.get(nodeOf.get(c.id)!)?.parentId).filter((x): x is Id => !!x);
    take(t, vote(kids));
  }
  for (const t of temps) {
    if (nodeOf.has(t.id) || !t.parentId) continue;
    const parent = nodeOf.get(t.parentId);
    if (parent) take(t, oldNodes.filter((o) => o.parentId === parent && o.label === t.label));
  }
  const N = (tempId: Id) => nodeOf.get(tempId) ?? tempId;
  const B = (tempId: Id) => blockOf.get(tempId) ?? tempId;

  const plan: MergePlan = {
    job: fresh.job, nodes: [], summaryUpdates: [], blocks: [], revisions: [], blockPointers: [], quizzes: [],
    nodeUpdates: [], blockUpdates: [], removeBlockIds: [], removeNodeIds: [],
    keyToBlockId: Object.fromEntries(Object.entries(tempOfKey).map(([k, id]) => [k, B(id)])),
    impact: { removedItems: [], removedNodes: [], replacedQuizzes: [] },
  };
  const revOf = new Map(fresh.revisions.map((r) => [r.id, r]));
  const lost = () => new Error('개념 박스의 항목·목차가 지금 사이트와 달라요. 개념도 함께 다시 만들어 주세요.');

  // ── 3. 단원: 새 것은 넣고, 있던 것은 부모·순서·이름이 바뀌었을 때만 고친다 (장 자리는 그대로)
  for (const t of temps) {
    const parentId = t.parentId ? N(t.parentId) : root.parentId;
    const position = t.id === temps[0]!.id ? root.position : t.position;
    const old = oldNodeById.get(nodeOf.get(t.id) ?? '');
    if (!old) {
      if (!concept) throw lost();
      plan.nodes.push({ ...t, parentId, position });
      continue;
    }
    if (!concept) continue;
    const sources = t.sources ?? [];
    if (old.parentId !== parentId || old.position !== position || old.label !== t.label || old.kind !== t.kind || json(old.sources ?? []) !== json(sources))
      plan.nodeUpdates!.push({ id: old.id, parentId, position, kind: t.kind, label: t.label, sources });
  }

  // ── 4. 항목: 같은 블록에 새 리비전, 옮겨졌으면 블록을 옮긴다
  const moved = new Map<Id, Id>(); // 있던 블록 → 새 단원 (설명·수업 블록이 따라간다)
  const keyOfTemp = new Map(Object.entries(tempOfKey).map(([k, id]) => [id, k]));
  const revise = (old: ContentBlock, rev: BlockRevision) => {
    const before = snap.revisions[old.id];
    if (before && before.markdown === rev.markdown && (!rev.sources?.length || json(before.sources ?? []) === json(rev.sources))) return;
    plan.revisions.push({ ...rev, blockId: old.id, baseRevisionId: old.currentRevisionId, ...(!rev.sources?.length && before?.sources?.length ? { sources: before.sources } : {}) });
    plan.blockPointers.push({ blockId: old.id, currentRevisionId: rev.id });
  };
  for (const b of fresh.blocks.filter((x) => x.kind === 'concept')) {
    const key = keyOfTemp.get(b.id)!;
    const nodeId = N(b.nodeId);
    const old = snap.blocks.find((x) => x.id === blockOf.get(b.id));
    if (!old) {
      if (!concept) throw lost();
      plan.blocks.push({ ...b, nodeId });
      plan.revisions.push(revOf.get(b.currentRevisionId)!);
      continue;
    }
    if (!concept) {
      if (old.itemKey !== key) plan.blockUpdates!.push({ id: old.id, nodeId: old.nodeId, position: old.position, itemKey: key, ...(old.note ? { note: old.note } : {}) });
      continue;
    }
    if (old.nodeId !== nodeId) moved.set(old.id, nodeId);
    if (old.nodeId !== nodeId || old.position !== b.position || old.itemKey !== key || json(old.note) !== json(b.note))
      plan.blockUpdates!.push({ id: old.id, nodeId, position: b.position, itemKey: key, ...(b.note ? { note: b.note } : {}) });
    revise(old, revOf.get(b.currentRevisionId)!);
  }
  // 기출·웹과제처럼 문제.md 밖에서 들어온 문제(source가 ai가 아님)가 달린 항목·단원은 뼈대에 없어도 남긴다 —
  // 사이트에서 따로 넣은 것이라 뼈대가 모른다 (2026-12-13: 8장에 학습 그림을 넣다 기출 단원 "생명의 기원"이 빠질 뻔함)
  const held = { blocks: new Set<Id>(), nodes: new Set<Id>() };
  for (const q of snap.quizzes) {
    if (q.retired || q.source === 'ai') continue;
    if (oldNodeById.has(q.nodeId)) held.nodes.add(q.nodeId);
    for (const id of q.blockIds ?? []) held.blocks.add(id);
  }
  for (const b of oldConcepts) if (held.blocks.has(b.id)) held.nodes.add(b.nodeId);
  for (const id of [...held.nodes]) for (let p = oldNodeById.get(id)?.parentId; p && oldNodeById.has(p); p = oldNodeById.get(p)?.parentId) held.nodes.add(p);
  const removedConcepts = concept ? oldConcepts.filter((b) => !usedBlock.has(b.id) && !held.blocks.has(b.id)).map((b) => b.id) : [];
  const removing = new Set(removedConcepts);

  // ── 5. 설명(브릿지·풀어 설명·강조): 같은 항목·종류·쌤이면 같은 블록, 남은 옛 설명은 뺀다
  const last = new Map<Id, string>();
  for (const b of snap.blocks) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  for (const b of plan.blockUpdates!) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  for (const b of plan.blocks) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  const append = (nodeId: Id) => { const p = positionBetween(last.get(nodeId) ?? null, null); last.set(nodeId, p); return p; };
  const first = new Map<Id, string>();
  for (const b of [...snap.blocks, ...plan.blocks]) if (!first.has(b.nodeId) || b.position < first.get(b.nodeId)!) first.set(b.nodeId, b.position);
  const prepend = (nodeId: Id) => { const p = positionBetween(null, first.get(nodeId) ?? null); first.set(nodeId, p); return p; };

  const claimed = new Set<Id>();
  if (parts.includes('설명')) {
    const scope = input.supplementScope ?? ((b: ContentBlock) => b.note?.style !== 'lecture');
    const oldSupp = oldBlocks.filter((b) => (b.kind === 'supplement' || b.kind === 'bridge') && scope(b)).sort(byPos);
    for (const b of fresh.blocks.filter((x) => x.kind !== 'concept')) {
      const anchorBlockId = b.anchorBlockId ? B(b.anchorBlockId) : undefined;
      const nodeId = N(b.nodeId);
      const prior = oldSupp.find((x) => !claimed.has(x.id) && x.kind === b.kind && (x.anchorBlockId ?? null) === (anchorBlockId ?? null)
        && (b.kind !== 'bridge' || x.nodeId === nodeId) && x.note?.style === b.note?.style && x.note?.voice === b.note?.voice);
      const rev = revOf.get(b.currentRevisionId)!;
      if (prior) {
        claimed.add(prior.id);
        const nodeNow = moved.get(prior.anchorBlockId ?? '') ?? prior.nodeId;
        if (nodeNow !== prior.nodeId || json(prior.note) !== json(b.note)) {
          plan.blockUpdates!.push({ id: prior.id, nodeId: nodeNow, position: nodeNow === prior.nodeId ? prior.position : append(nodeNow), ...(b.note ? { note: b.note } : {}) });
        }
        revise(prior, rev);
      } else {
        plan.blocks.push({ ...b, nodeId, position: b.kind === 'bridge' ? prepend(nodeId) : append(nodeId), ...(anchorBlockId ? { anchorBlockId } : {}) });
        plan.revisions.push(rev);
      }
    }
    for (const x of oldSupp) if (!claimed.has(x.id) && !removing.has(x.anchorBlockId ?? '')) plan.removeBlockIds!.push(x.id);
  }
  // 옮겨진 항목에 붙은 설명·수업 블록도 같은 단원으로 따라간다 (단원이 달라지면 화면이 못 모은다)
  const done = new Set([...plan.blockUpdates!.map((u) => u.id), ...plan.removeBlockIds!]);
  for (const x of oldBlocks) {
    const to = x.anchorBlockId ? moved.get(x.anchorBlockId) : undefined;
    if (!to || done.has(x.id) || x.nodeId === to) continue;
    plan.blockUpdates!.push({ id: x.id, nodeId: to, position: append(to), ...(x.note ? { note: x.note } : {}) });
  }

  // ── 6. 빠진 항목·단원 (DB가 기록 달린 것은 남긴다)
  if (concept) {
    plan.removeBlockIds!.push(...removedConcepts);
    plan.removeNodeIds = oldNodes.filter((n) => !usedNode.has(n.id) && !held.nodes.has(n.id)).map((n) => n.id);
    plan.impact.removedItems = removedConcepts;
    plan.impact.removedNodes = plan.removeNodeIds;
  }

  // ── 7. 문제: 같은 문제(해시)는 그대로, 바뀐 문제는 새로 넣고 옛 것은 숨긴다(지우지 않음)
  // 갈아 끼우는 대상은 문제.md에서 온 문제(source 'ai')뿐 — 웹과제·기출(past-exam)은 장 블록을 가리켜도 문제.md에 없으니
  // 건드리지 않는다 (2026-12-12: 13장 학습 그림을 다시 반영하다 웹과제 13장 12문제가 숨겨짐, 15장도 같은 일)
  // 문제.md는 첫 문제집(WingWing I)이라, 따로 넣은 WingWing II · III(book 2 이상)도 갈아 끼우지 않는다
  if (parts.includes('문제')) {
    const ids = new Set(oldConcepts.map((b) => b.id));
    const previous = snap.quizzes.filter((q) => !q.retired && !q.authorId && q.source === 'ai' && (q.book ?? 1) <= 1 && q.blockIds?.some((id) => ids.has(id)));
    const keep = previous.filter((q) => !q.blockIds?.some((id) => removing.has(id)) && fresh.quizzes.some((f) => f.contentHash === q.contentHash));
    const keptHashes = new Set(keep.map((q) => q.contentHash));
    plan.retireQuizIds = previous.filter((q) => !keep.includes(q)).map((q) => q.id);
    plan.impact.replacedQuizzes = plan.retireQuizIds;
    for (const q of fresh.quizzes) {
      if (keptHashes.has(q.contentHash)) continue;
      const mapped: Quiz = {
        ...q, nodeId: N(q.nodeId), coveredNodeIds: q.coveredNodeIds.map(N), blockIds: q.blockIds?.map(B),
        choices: q.choices.map((c) => ({ ...c, ...(c.reviewBlockId ? { reviewBlockId: B(c.reviewBlockId) } : {}) })),
      };
      plan.quizzes.push(mapped);
    }
  }

  plan.job = {
    ...plan.job,
    createdIds: {
      nodes: plan.nodes.map((n) => n.id), blocks: plan.blocks.map((b) => b.id), revisions: plan.revisions.map((r) => r.id),
      quizzes: plan.quizzes.map((q) => q.id), assets: [], retiredQuizzes: plan.retireQuizIds ?? [], keys: plan.keyToBlockId,
    },
  };
  return plan;
}

/** 빠지는 블록·단원 때문에 숨겨질 살아 있는 문제 (친구·내 문제 포함). kept = 기록이 달려 남는 것 */
export function cutQuizzes(snap: Snap, removedBlocks: Id[], removedNodes: Id[], kept: { blocks: Id[]; nodes: Id[] } = { blocks: [], nodes: [] }): Id[] {
  const goneB = new Set(removedBlocks.filter((id) => !kept.blocks.includes(id)));
  const goneN = new Set(removedNodes.filter((id) => !kept.nodes.includes(id)));
  return snap.quizzes.filter((q) => !q.retired && (q.blockIds?.some((id) => goneB.has(id)) || (goneN.has(q.nodeId) && !q.blockIds?.length))).map((q) => q.id);
}

/** 수업 블록 한 줄 (수업 날짜 포함) */
export type LectureLine = { date: string; key: string; star: boolean; voice: PetVoice; markdown: string };

/**
 * 장 하나의 수업 블록을 보관한 글에 맞춘다 (예전: 앞 반영을 되돌리고 새로 붙임 → 수업 블록 위 펜이 지워졌다).
 * 같은 항목·날짜·쌤이면 같은 블록(글이 바뀌면 새 리비전), 새 것은 붙이고, 보관한 글에 없는 옛 수업 블록은 뺀다.
 * 키가 개념 박스에 없으면 붙이지 않는다(skippedKeys).
 */
export function buildLectureMerge(input: {
  subjectId: Id; chapter: string; now: string;
  keys: Record<string, Id>;
  blocks: ContentBlock[];
  revisions: Record<Id, BlockRevision>;
  lines: LectureLine[];
  lectureIds: Id[];
  requestPrefix: string;
  newId?: () => Id;
}): ApplyPlan & { skippedKeys: string[] } {
  const newId = input.newId ?? (() => crypto.randomUUID());
  const jobId = newId();
  const requestId = `${input.requestPrefix}${input.now}`;
  const byId = new Map(input.blocks.map((b) => [b.id, b]));
  const anchors = new Set(Object.values(input.keys));
  const old = input.blocks.filter((b) => b.kind === 'supplement' && b.note?.style === 'lecture' && anchors.has(b.anchorBlockId ?? '')).sort(byPos);
  const last = new Map<Id, string>();
  for (const b of input.blocks) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  const plan: ApplyPlan & { skippedKeys: string[] } = {
    job: {
      id: jobId, subjectId: input.subjectId, requestId, action: 'APPLY_TEXT',
      payload: { protocol: PROTOCOL, requestId, action: 'APPLY_TEXT', mode: 'lecture', text: `${input.chapter} 수업 블록 🪄 반영` },
      createdIds: { nodes: [], blocks: [], revisions: [], quizzes: [], assets: [] }, appliedAt: input.now,
    },
    nodes: [], summaryUpdates: [], blocks: [], revisions: [], blockPointers: [], quizzes: [], blockUpdates: [], removeBlockIds: [],
    appliedLectureIds: input.lectureIds, skippedKeys: [],
  };
  const claimed = new Set<Id>();
  for (const n of input.lines) {
    const anchor = byId.get(input.keys[n.key] ?? '');
    if (!anchor) { if (!plan.skippedKeys.includes(n.key)) plan.skippedKeys.push(n.key); continue; }
    const note = { style: 'lecture' as const, lectureDate: n.date, voice: n.voice, ...(n.star ? { star: true as const } : {}) };
    const revId = newId();
    const prior = old.find((b) => !claimed.has(b.id) && b.anchorBlockId === anchor.id && b.note?.lectureDate === n.date && b.note?.voice === n.voice);
    if (prior) {
      claimed.add(prior.id);
      if (json(prior.note) !== json(note) || prior.nodeId !== anchor.nodeId)
        plan.blockUpdates!.push({ id: prior.id, nodeId: anchor.nodeId, position: prior.nodeId === anchor.nodeId ? prior.position : append(anchor.nodeId), note });
      if (input.revisions[prior.id]?.markdown !== n.markdown) {
        plan.revisions.push({ id: revId, blockId: prior.id, markdown: n.markdown, mediaKeys: [], source: 'lecture', baseRevisionId: prior.currentRevisionId, applyJobId: jobId, createdAt: input.now });
        plan.blockPointers.push({ blockId: prior.id, currentRevisionId: revId });
      }
      continue;
    }
    const id = newId();
    plan.revisions.push({ id: revId, blockId: id, markdown: n.markdown, mediaKeys: [], source: 'lecture', applyJobId: jobId, createdAt: input.now });
    plan.blocks.push({ id, nodeId: anchor.nodeId, kind: 'supplement', position: append(anchor.nodeId), currentRevisionId: revId, anchorBlockId: anchor.id, note });
  }
  plan.removeBlockIds = old.filter((b) => !claimed.has(b.id)).map((b) => b.id);
  plan.job.createdIds = { nodes: [], blocks: plan.blocks.map((b) => b.id), revisions: plan.revisions.map((r) => r.id), quizzes: [], assets: [] };
  return plan;

  function append(nodeId: Id) { const p = positionBetween(last.get(nodeId) ?? null, null); last.set(nodeId, p); return p; }
}

/** 수업 날짜 목록 → 그 날짜의 수업 기록 id */
export const lectureIdsOf = (sessions: Pick<LectureSession, 'id' | 'date'>[], dates: string[]) => sessions.filter((s) => dates.includes(s.date)).map((s) => s.id);
