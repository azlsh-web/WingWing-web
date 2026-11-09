/**
 * 페이로드 → DB에 넣을 행(ApplyPlan). 순수 함수. 병합 규칙은 여기 한 곳에만 둔다 (D2의 SQL은 넣기만 한다).
 *
 * 병합 규칙 (UPSERT_SKELETON)
 * - 추가만 한다. 기존 노드·기존 Box 내용은 절대 바꾸지 않는다(요약은 updateSummaries로만).
 * - AI가 기존 노드를 다시 출력하면(같은 부모·같은 kind·같은 label) 새로 만들지 않고 기존 노드로 잇는다.
 * - unit 아래에는 아무것도 붙이지 않는다. 내용은 unit에만.
 * - tempId는 UUID로 바꾼다. 부모가 뒤에 나와도 순서를 맞춰 처리한다.
 * - 그림 key가 과목의 기존 key와 겹치면 비어 있는 fig_N으로 바꾸고 본문 참조도 같이 바꾼다.
 */
import type {
  AIApplyJob,
  AIMappingPayload,
  ApplyPlan,
  Asset,
  BlockRevision,
  ContentBlock,
  ContentDraft,
  Id,
  PromptRequest,
  Quiz,
  SubjectSnapshot,
  TreeNodeRow,
  UpsertSkeletonPayload,
} from '../types/schema';
import { quizHash } from './hash';
import { positionBetween } from './position';
import { buildTree, comparePosition, unitsInScope } from './tree';
import { TEMP_ID_PATTERN } from './validate';

/** 적용할 수 없는 페이로드. path는 parsePayload 오류와 같은 표기(`addNodes[0].parentRef`). */
export class ApplyError extends Error {
  readonly path: string;
  constructor(message: string, path = '') {
    super(path ? `${path}: ${message}` : message);
    this.name = 'ApplyError';
    this.path = path;
  }
}

export type ApplyDeps = { uuid: () => Id; now: () => string };
const defaultDeps: ApplyDeps = { uuid: () => crypto.randomUUID(), now: () => new Date().toISOString() };

const FIG_REF = /\(fig:([\w-]+)\)/g;

/** 마크다운과 mediaKeys 안의 그림 키를 바꾼다 (응답 안의 fig_1 → 과목 안에서 겹치지 않는 키). */
function remapDraft(draft: ContentDraft, keyMap: Map<string, string>): ContentDraft {
  const markdown = draft.markdown.replace(FIG_REF, (m, k: string) => (keyMap.has(k) ? `(fig:${keyMap.get(k)})` : m));
  return { markdown, mediaKeys: draft.mediaKeys.map((k) => keyMap.get(k) ?? k) };
}

/** 본문이 참조하는 그림 key 전부 */
function referencedKeys(markdown: string, mediaKeys: string[] = []): string[] {
  return [...new Set([...[...markdown.matchAll(FIG_REF)].map((m) => m[1]!), ...mediaKeys])];
}

function requireKnownFigures(keys: string[], known: Set<string>, path: string) {
  const missing = keys.filter((k) => !known.has(k));
  if (missing.length) throw new ApplyError(`없는 그림을 참조합니다: ${missing.join(', ')}. figures에 넣거나 참조를 빼 달라고 AI에 요청해 주세요.`, path);
}

/** 같은 노드인지 가르는 label 정규화: 공백·대소문자 차이만 무시한다(번호가 다르면 다른 노드). */
const normLabel = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** 기존 key와 겹치지 않는 그림 key. 응답 안의 다른 key도 피한다. */
function assignFigureKeys(figures: UpsertSkeletonPayload['figures'], assets: Asset[]): Map<string, string> {
  const existing = new Set(assets.map((a) => a.key));
  const reserved = new Set([...existing, ...(figures ?? []).map((f) => f.key)]);
  const keyMap = new Map<string, string>();
  let n = 1;
  for (const f of figures ?? []) {
    let finalKey = f.key;
    if (existing.has(finalKey)) {
      while (reserved.has(`fig_${n}`)) n++;
      finalKey = `fig_${n}`;
      reserved.add(finalKey);
    }
    keyMap.set(f.key, finalKey);
  }
  return keyMap;
}

export function planApply(
  payload: AIMappingPayload,
  request: PromptRequest,
  snap: SubjectSnapshot,
  deps: ApplyDeps = defaultDeps,
): ApplyPlan {
  const subjectId = snap.subject.id;
  if (request.subjectId !== subjectId) throw new ApplyError('다른 과목에서 만든 요청입니다.', 'requestId');
  if (payload.requestId !== request.requestId) throw new ApplyError('다른 요청의 답변입니다.', 'requestId');
  if (payload.action !== request.action) throw new ApplyError(`요청은 ${request.action}인데 답은 ${payload.action}입니다.`, 'action');

  const now = deps.now();
  const job: AIApplyJob = {
    id: deps.uuid(),
    subjectId,
    requestId: request.requestId,
    action: payload.action,
    payload,
    createdIds: { nodes: [], blocks: [], revisions: [], quizzes: [], assets: [] },
    appliedAt: now,
  };
  const plan: ApplyPlan = {
    job,
    nodes: [],
    summaryUpdates: [],
    blocks: [],
    revisions: [],
    blockPointers: [],
    quizzes: [],
    figures: [],
  };

  const allNodes = new Map<Id, TreeNodeRow>(snap.nodes.map((n) => [n.id, n]));
  const blockOf = (nodeId: Id, kind: 'bridge' | 'concept') =>
    snap.blocks.find((b) => b.nodeId === nodeId && b.kind === kind) ?? plan.blocks.find((b) => b.nodeId === nodeId && b.kind === kind);
  const assetKeys = new Set(snap.assets.map((a) => a.key));

  /** unit에 bridge/concept을 새로 만들거나, 있으면 새 리비전으로 올린다. */
  const writeContent = (nodeId: Id, kind: 'bridge' | 'concept', draft: ContentDraft, source: BlockRevision['source']) => {
    const existing = blockOf(nodeId, kind);
    const revision: BlockRevision = {
      id: deps.uuid(),
      blockId: existing?.id ?? deps.uuid(),
      markdown: draft.markdown,
      mediaKeys: draft.mediaKeys,
      source,
      baseRevisionId: existing?.currentRevisionId,
      applyJobId: job.id,
      createdAt: now,
    };
    if (existing) {
      plan.blockPointers.push({ blockId: existing.id, currentRevisionId: revision.id });
    } else {
      const block: ContentBlock = {
        id: revision.blockId,
        nodeId,
        kind,
        position: kind === 'bridge' ? 'a0' : 'a1',
        currentRevisionId: revision.id,
      };
      plan.blocks.push(block);
      job.createdIds.blocks.push(block.id);
    }
    plan.revisions.push(revision);
    job.createdIds.revisions.push(revision.id);
  };

  const requireUnit = (id: Id, path: string): TreeNodeRow => {
    const node = allNodes.get(id);
    if (!node) throw new ApplyError(`목차에 없는 노드입니다 (${id}).`, path);
    if (node.kind !== 'unit') throw new ApplyError(`끝단(unit)이 아닌 곳에는 내용을 붙일 수 없습니다 (${node.label}).`, path);
    return node;
  };

  switch (payload.action) {
    case 'UPSERT_SKELETON': {
      const tempMap = new Map<string, Id>();
      const created = new Set<Id>();
      const sameNode = new Map<string, Id>(snap.nodes.map((n) => [`${n.parentId}|${n.kind}|${normLabel(n.label)}`, n.id]));

      const resolve = (ref: string): Id | undefined => (TEMP_ID_PATTERN.test(ref) ? tempMap.get(ref) : ref);
      const isPendingTemp = (ref: string | null | undefined) => !!ref && TEMP_ID_PATTERN.test(ref) && !tempMap.has(ref);

      // 부모가 뒤에 나와도 되도록, 부모가 준비된 것부터 응답 순서대로 처리한다
      let pending = payload.addNodes.map((n, i) => ({ n, i }));
      while (pending.length) {
        const ready = pending.filter(({ n }) => !isPendingTemp(n.parentRef));
        if (!ready.length) {
          const { i, n } = pending[0]!;
          throw new ApplyError(`부모 ${n.parentRef}가 서로를 가리킵니다(순환).`, `addNodes[${i}].parentRef`);
        }
        for (const { n, i } of ready) {
          const path = `addNodes[${i}]`;
          const parentId = n.parentRef === null ? null : resolve(n.parentRef);
          if (parentId === undefined) throw new ApplyError(`${n.parentRef}는 이 응답에 없는 임시 id입니다.`, `${path}.parentRef`);
          if (parentId !== null) {
            const parent = allNodes.get(parentId);
            if (!parent) throw new ApplyError(`부모 ${n.parentRef}를 목차에서 찾지 못했습니다.`, `${path}.parentRef`);
            if (parent.kind === 'unit') throw new ApplyError(`끝단(${parent.label}) 아래에는 목차를 붙일 수 없습니다.`, path);
          }

          // AI가 기존 노드를 다시 출력한 경우: 새로 만들지 않고 기존 노드로 잇는다
          const sameKey = `${parentId}|${n.kind}|${normLabel(n.label)}`;
          const existingId = sameNode.get(sameKey);
          if (existingId !== undefined && !created.has(existingId)) {
            tempMap.set(n.tempId, existingId);
            continue;
          }

          const siblings = [...allNodes.values()].filter((s) => s.parentId === parentId).sort(comparePosition);
          const afterId = n.afterRef ? resolve(n.afterRef) : undefined;
          const afterIdx = afterId ? siblings.findIndex((s) => s.id === afterId) : -1;
          const position =
            afterIdx >= 0
              ? positionBetween(siblings[afterIdx]!.position, siblings[afterIdx + 1]?.position ?? null)
              : positionBetween(siblings.at(-1)?.position ?? null, null);

          const row: TreeNodeRow = {
            id: deps.uuid(),
            subjectId,
            parentId,
            position,
            kind: n.kind,
            label: n.label,
            oneLineSummary: n.oneLineSummary,
          };
          tempMap.set(n.tempId, row.id);
          created.add(row.id);
          allNodes.set(row.id, row);
          plan.nodes.push(row);
          job.createdIds.nodes.push(row.id);
        }
        const done = new Set(ready.map((r) => r.i));
        pending = pending.filter((p) => !done.has(p.i));
      }

      const summaries = new Map<Id, string>();
      (payload.updateSummaries ?? []).forEach((u, i) => {
        if (TEMP_ID_PATTERN.test(u.nodeId)) throw new ApplyError('새 노드의 요약은 addNodes에 적습니다.', `updateSummaries[${i}].nodeId`);
        if (!snap.nodes.some((n) => n.id === u.nodeId)) throw new ApplyError(`목차에 없는 노드입니다 (${u.nodeId}).`, `updateSummaries[${i}].nodeId`);
        summaries.set(u.nodeId, u.oneLineSummary);
      });
      plan.summaryUpdates = [...summaries].map(([nodeId, oneLineSummary]) => ({ nodeId, oneLineSummary }));

      const keyMap = assignFigureKeys(payload.figures, snap.assets);
      for (const f of payload.figures ?? []) plan.figures.push({ ...f, finalKey: keyMap.get(f.key)! });
      const knownKeys = new Set([...assetKeys, ...keyMap.keys()]);

      payload.boxes.forEach((b, i) => {
        const path = `boxes[${i}]`;
        const nodeId = resolve(b.nodeRef);
        if (nodeId === undefined) throw new ApplyError(`${b.nodeRef}는 이 응답에 없는 임시 id입니다.`, `${path}.nodeRef`);
        requireUnit(nodeId, `${path}.nodeRef`);
        requireKnownFigures(referencedKeys(b.bridge.markdown, b.bridge.mediaKeys), knownKeys, `${path}.bridge`);
        requireKnownFigures(referencedKeys(b.concept.markdown, b.concept.mediaKeys), knownKeys, `${path}.concept`);
        // 추가만: 이미 내용이 있는 Box(사용자 수정 포함)는 건드리지 않고, 비어 있는 쪽만 채운다
        if (!blockOf(nodeId, 'bridge')) writeContent(nodeId, 'bridge', remapDraft(b.bridge, keyMap), 'skeleton');
        if (!blockOf(nodeId, 'concept')) writeContent(nodeId, 'concept', remapDraft(b.concept, keyMap), 'skeleton');
      });
      break;
    }

    case 'UPGRADE_FROM_LECTURE': {
      if (payload.lectureSessionId !== request.lectureSessionId) {
        throw new ApplyError('요청한 수업 기록과 다릅니다.', 'lectureSessionId');
      }
      if (!snap.lectures.some((l) => l.id === payload.lectureSessionId)) {
        throw new ApplyError('수업 기록을 찾지 못했습니다. 지워졌을 수 있습니다.', 'lectureSessionId');
      }
      const scope = request.scopeNodeIds.length ? new Set(unitsInScope(buildTree(snap.nodes), request.scopeNodeIds).map((u) => u.id)) : null;
      payload.boxes.forEach((b, i) => {
        const path = `boxes[${i}]`;
        const node = requireUnit(b.nodeId, `${path}.nodeId`);
        if (scope && !scope.has(b.nodeId)) throw new ApplyError(`요청 범위 밖의 단원입니다 (${node.label}).`, `${path}.nodeId`);
        for (const kind of ['bridge', 'concept'] as const) {
          const draft = b[kind];
          if (!draft) continue;
          requireKnownFigures(referencedKeys(draft.markdown, draft.mediaKeys), assetKeys, `${path}.${kind}`);
          // 프롬프트를 복사한 뒤 사용자가 고쳤다면 덮어쓰지 않는다 — 사용자 수정이 AI보다 우선
          const block = blockOf(b.nodeId, kind);
          const base = block ? request.baseRevisionIds[block.id] : undefined;
          if (block && base !== undefined && block.currentRevisionId !== base) {
            throw new ApplyError(`프롬프트를 만든 뒤 ${node.label}의 ${kind === 'bridge' ? '브릿지' : '개념'}가 바뀌었습니다. 프롬프트를 다시 복사해 주세요.`, `${path}.${kind}`);
          }
          writeContent(b.nodeId, kind, draft, 'lecture');
        }
      });
      plan.lectureAppliedId = payload.lectureSessionId;
      break;
    }

    case 'APPEND_QUIZZES': {
      // 은퇴한 문제도 센다: 사용자가 지운 문제를 다시 살려 내지 않는다
      const seen = new Set(snap.quizzes.map((q) => q.contentHash));
      payload.items.forEach((item, i) => {
        requireUnit(item.nodeId, `items[${i}].nodeId`);
        item.quizzes.forEach((d, j) => {
          const path = `items[${i}].quizzes[${j}]`;
          if (d.assetKey !== undefined && !assetKeys.has(d.assetKey)) {
            throw new ApplyError(`없는 그림 key입니다 (${d.assetKey}). '쓸 수 있는 그림' 목록의 key만 씁니다.`, `${path}.assetKey`);
          }
          requireKnownFigures(referencedKeys(d.question), assetKeys, `${path}.question`);
          const hash = quizHash(d);
          if (seen.has(hash)) return; // 기존 문항·같은 응답 안 중복 제외
          seen.add(hash);
          const covered = (d.coveredNodeIds ?? []).filter((id) => allNodes.get(id)?.kind === 'unit');
          const quiz: Quiz = {
            id: deps.uuid(),
            subjectId,
            nodeId: item.nodeId,
            coveredNodeIds: [...new Set([item.nodeId, ...covered])],
            format: d.format,
            source: d.source,
            pastExamLabel: d.pastExamLabel,
            question: d.question,
            assetKey: d.assetKey,
            choices: d.choices,
            answerIndex: d.answerIndex,
            acceptedAnswers: d.acceptedAnswers,
            explanation: d.explanation,
            contentHash: hash,
            retired: false,
            createdAt: now,
          };
          plan.quizzes.push(quiz);
          job.createdIds.quizzes.push(quiz.id);
        });
      });
      break;
    }
  }

  return plan;
}
