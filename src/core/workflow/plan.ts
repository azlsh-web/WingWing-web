/**
 * 검사를 통과한 결과 → ApplyPlan (apply_plan DB 함수가 한 트랜잭션으로 넣는다).
 * 장 하나 = 반영 하나. 처음 반영할 때만 쓴다 — 이미 있는 장은 merge.ts(buildMergePlan)로 id를 지키며 겹친다.
 */
import type { AIApplyJob, ApplyPlan, BlockRevision, ContentBlock, Id, IsoDateTime, Quiz, TreeNodeRow } from '../../types/schema';
import { PROTOCOL } from '../../types/schema';
import { quizHash } from '../hash';
import { positionBetween, positionsBetween } from '../position';
import type { WfParsed } from './check';
import type { WfHeading, WfSource } from './format';

export type WfPlanContext = {
  subjectId: Id;
  /** 자료 짧은 이름(교재) → Material id */
  materialIds: Record<string, Id>;
  /** 과목의 최상위 노드 중 이 장 바로 앞 노드의 position (없으면 null = 맨 앞) */
  afterPosition: string | null;
  /** 바로 뒤 노드의 position (없으면 null = 맨 뒤) */
  beforePosition?: string | null;
  requestId: string;
  now: IsoDateTime;
  /** 미리 올린 그림 키 — 이 반영에 묶어 되돌릴 때 함께 지운다 */
  figureKeys?: string[];
  /** 반영 기록에 남길 메모 */
  note?: string;
  newId?: () => Id;
};

/** apply_plan에 넘길 때 ApplyPlan 바깥에 함께 보내는 값 */
export type WfPlan = ApplyPlan & { figureKeys: string[]; keyToBlockId: Record<string, Id> };

export function buildPlan(r: WfParsed, ctx: WfPlanContext): WfPlan {
  const newId = ctx.newId ?? (() => crypto.randomUUID());
  const jobId = newId();
  const nodes: TreeNodeRow[] = [];
  const blocks: ContentBlock[] = [];
  const revisions: BlockRevision[] = [];
  const quizzes: Quiz[] = [];
  const keyToBlockId: Record<string, Id> = {};
  const keyToUnitId: Record<string, Id> = {};

  const refs = (sources: WfSource[]) =>
    sources.map((s) => ({ materialId: ctx.materialIds[s.material]!, from: s.from, ...(s.through ? { through: s.through } : {}) }));

  const addRevision = (blockId: Id, markdown: string, source: BlockRevision['source'], sources?: WfSource[]) => {
    const id = newId();
    revisions.push({ id, blockId, markdown, mediaKeys: [], source, applyJobId: jobId, createdAt: ctx.now, ...(sources?.length ? { sources: refs(sources) } : {}) });
    return id;
  };

  const addNode = (h: WfHeading, parentId: Id | null, position: string) => {
    const id = newId();
    const kind: TreeNodeRow['kind'] = h.level === 1 ? 'chapter' : h.items.length ? 'unit' : h.level === 2 ? 'section' : 'subsection';
    nodes.push({ id, subjectId: ctx.subjectId, parentId, position, kind, label: h.label, ...(h.sources.length ? { sources: refs(h.sources) } : {}) });
    const itemPos = positionsBetween(null, null, h.items.length);
    h.items.forEach((item, i) => {
      const blockId = newId();
      keyToBlockId[item.key] = blockId;
      keyToUnitId[item.key] = id;
      const revId = addRevision(blockId, item.markdown, 'skeleton', item.sources);
      blocks.push({ id: blockId, nodeId: id, kind: 'concept', position: itemPos[i]!, currentRevisionId: revId, itemKey: item.key, ...(item.group ? { note: { group: item.group } } : {}) });
    });
    const childPos = positionsBetween(null, null, h.children.length);
    h.children.forEach((c, i) => addNode(c, id, childPos[i]!));
  };

  let prev = ctx.afterPosition;
  for (const ch of r.chapters) {
    prev = positionBetween(prev, ctx.beforePosition ?? null);
    addNode(ch, null, prev);
  }

  // 펫쌤 설명: 붙는 항목과 같은 단원, 항목 뒤 순서 (화면은 anchorBlockId로 항목 아래에 모은다)
  const lastPos = new Map<Id, string>();
  for (const b of blocks) if (!lastPos.has(b.nodeId) || b.position > lastPos.get(b.nodeId)!) lastPos.set(b.nodeId, b.position);
  const firstPos = new Map<Id, string>();
  for (const b of blocks) if (!firstPos.has(b.nodeId) || b.position < firstPos.get(b.nodeId)!) firstPos.set(b.nodeId, b.position);
  for (const s of r.supplements) {
    const anchor = keyToBlockId[s.anchor]!;
    const nodeId = keyToUnitId[s.anchor]!;
    const blockId = newId();
    // 날짜가 있으면 수업 전사본으로 보정한 것(lecture), 없으면 AI 기본 설명(skeleton)
    const revId = addRevision(blockId, s.markdown, s.lectureDate ? 'lecture' : 'skeleton');
    const note = { ...(s.lectureDate ? { lectureDate: s.lectureDate } : {}), ...(s.voice ? { voice: s.voice } : {}) };
    if (s.style === 'bridge') {
      // 단원 브릿지: 단원 맨 앞 (화면·🎧가 항목보다 먼저)
      const position = positionBetween(null, firstPos.get(nodeId) ?? null);
      firstPos.set(nodeId, position);
      blocks.push({ id: blockId, nodeId, kind: 'bridge', position, currentRevisionId: revId, note: { style: 'explain', ...note } });
      continue;
    }
    const position = positionBetween(lastPos.get(nodeId) ?? null, null);
    lastPos.set(nodeId, position);
    blocks.push({ id: blockId, nodeId, kind: 'supplement', position, currentRevisionId: revId, anchorBlockId: anchor, note: { style: s.style, ...note } });
  }

  for (const q of r.quizzes) {
    const blockIds = q.keys.map((k) => keyToBlockId[k]!);
    const coveredNodeIds = [...new Set(q.keys.map((k) => keyToUnitId[k]!))];
    const choices = q.choices.map((c) => {
      const review = c.review ?? (c.answer ? undefined : q.keys[0]);
      return { text: c.text, explanation: c.explanation, ...(review ? { reviewBlockId: keyToBlockId[review]! } : {}) };
    });
    const answerIndex = q.choices.findIndex((c) => c.answer);
    quizzes.push({
      id: newId(),
      subjectId: ctx.subjectId,
      nodeId: coveredNodeIds[0]!,
      coveredNodeIds,
      blockIds,
      format: q.format,
      source: 'ai',
      question: q.question,
      choices,
      answerIndex,
      ...(q.explanation ? { explanation: q.explanation } : {}),
      contentHash: quizHash({ question: q.question, choices, answerIndex }),
      retired: false,
      // 같은 시각이면 서버가 id(무작위) 순으로 내보내 파일 순서가 섞인다 → 1ms씩 늦춰 올린 순서를 남긴다
      createdAt: new Date(Date.parse(ctx.now) + quizzes.length).toISOString(),
    });
  }

  const job: AIApplyJob = {
    id: jobId,
    subjectId: ctx.subjectId,
    requestId: ctx.requestId,
    action: 'APPLY_TEXT',
    payload: { protocol: PROTOCOL, requestId: ctx.requestId, action: 'APPLY_TEXT', mode: 'auto', text: ctx.note ?? `워크플로 ${ctx.requestId}` },
    createdIds: {
      nodes: nodes.map((n) => n.id),
      blocks: blocks.map((b) => b.id),
      revisions: revisions.map((v) => v.id),
      quizzes: quizzes.map((q) => q.id),
      assets: [],
      keys: keyToBlockId,
    },
    appliedAt: ctx.now,
  };

  return { job, nodes, summaryUpdates: [], blocks, revisions, blockPointers: [], quizzes, figureKeys: ctx.figureKeys ?? [], keyToBlockId };
}
