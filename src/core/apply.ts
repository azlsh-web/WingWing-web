/**
 * 페이로드 → DB에 넣을 행(ApplyPlan). 순수 함수. 병합 규칙은 여기 한 곳에만 둔다.
 * [L0 임시 구현] 핵심 규칙은 동작한다. D1이 경계 사례와 테스트를 채운다. 시그니처는 유지.
 */
import type {
  AIApplyJob,
  AIMappingPayload,
  ApplyPlan,
  BlockRevision,
  ContentBlock,
  ContentDraft,
  Id,
  PromptRequest,
  Quiz,
  SubjectSnapshot,
  TreeNodeRow,
} from '../types/schema';
import { quizHash } from './hash';
import { positionBetween } from './position';
import { comparePosition } from './tree';

export class ApplyError extends Error {}

export type ApplyDeps = { uuid: () => Id; now: () => string };
const defaultDeps: ApplyDeps = { uuid: () => crypto.randomUUID(), now: () => new Date().toISOString() };

/** 마크다운과 mediaKeys 안의 그림 키를 바꾼다 (응답 안의 fig_1 → 과목 안에서 겹치지 않는 키). */
function remapDraft(draft: ContentDraft, keyMap: Map<string, string>): ContentDraft {
  const markdown = draft.markdown.replace(/\(fig:([\w-]+)\)/g, (m, k: string) => (keyMap.has(k) ? `(fig:${keyMap.get(k)})` : m));
  return { markdown, mediaKeys: draft.mediaKeys.map((k) => keyMap.get(k) ?? k) };
}

export function planApply(
  payload: AIMappingPayload,
  request: PromptRequest,
  snap: SubjectSnapshot,
  deps: ApplyDeps = defaultDeps,
): ApplyPlan {
  const now = deps.now();
  const subjectId = snap.subject.id;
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
  const blocksOf = (nodeId: Id) => [...snap.blocks, ...plan.blocks].filter((b) => b.nodeId === nodeId);

  /** unit에 bridge/concept을 새로 만들거나, 있으면 새 리비전으로 올린다. */
  const writeContent = (nodeId: Id, kind: 'bridge' | 'concept', draft: ContentDraft, source: BlockRevision['source']) => {
    const existing = blocksOf(nodeId).find((b) => b.kind === kind);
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

  const requireUnit = (id: Id, path: string) => {
    const node = allNodes.get(id);
    if (!node) throw new ApplyError(`${path}: 목차에 없는 노드입니다 (${id}).`);
    if (node.kind !== 'unit') throw new ApplyError(`${path}: 끝단(unit)이 아닌 곳에는 내용을 붙일 수 없습니다 (${node.label}).`);
  };

  switch (payload.action) {
    case 'UPSERT_SKELETON': {
      const tempMap = new Map<string, Id>();
      const resolve = (ref: string | null): Id | null => (ref === null ? null : (tempMap.get(ref) ?? ref));

      payload.addNodes.forEach((n, i) => {
        const path = `addNodes[${i}]`;
        if (tempMap.has(n.tempId)) throw new ApplyError(`${path}: 임시 id ${n.tempId}가 겹칩니다.`);
        const parentId = resolve(n.parentRef);
        if (parentId !== null) {
          const parent = allNodes.get(parentId);
          if (!parent) throw new ApplyError(`${path}: 부모 ${n.parentRef}를 찾지 못했습니다.`);
          if (parent.kind === 'unit') throw new ApplyError(`${path}: 끝단(${parent.label}) 아래에는 목차를 붙일 수 없습니다.`);
        }
        const siblings = [...allNodes.values()].filter((s) => s.parentId === parentId).sort(comparePosition);
        let position: string;
        const afterId = n.afterRef ? resolve(n.afterRef) : null;
        const afterIdx = afterId ? siblings.findIndex((s) => s.id === afterId) : -1;
        if (afterIdx >= 0) {
          position = positionBetween(siblings[afterIdx]!.position, siblings[afterIdx + 1]?.position ?? null);
        } else {
          position = positionBetween(siblings.at(-1)?.position ?? null, null);
        }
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
        allNodes.set(row.id, row);
        plan.nodes.push(row);
        job.createdIds.nodes.push(row.id);
      });

      for (const u of payload.updateSummaries ?? []) {
        if (!allNodes.has(u.nodeId)) throw new ApplyError(`updateSummaries: 목차에 없는 노드입니다 (${u.nodeId}).`);
        plan.summaryUpdates.push(u);
      }

      const usedKeys = new Set(snap.assets.map((a) => a.key));
      const keyMap = new Map<string, string>();
      let n = 1;
      for (const f of payload.figures ?? []) {
        let finalKey = f.key;
        while (usedKeys.has(finalKey)) finalKey = `fig_${n++}`;
        usedKeys.add(finalKey);
        keyMap.set(f.key, finalKey);
        plan.figures.push({ ...f, finalKey });
      }

      payload.boxes.forEach((b, i) => {
        const nodeId = resolve(b.nodeRef)!;
        requireUnit(nodeId, `boxes[${i}]`);
        writeContent(nodeId, 'bridge', remapDraft(b.bridge, keyMap), 'skeleton');
        writeContent(nodeId, 'concept', remapDraft(b.concept, keyMap), 'skeleton');
      });
      break;
    }

    case 'UPGRADE_FROM_LECTURE': {
      if (payload.lectureSessionId !== request.lectureSessionId) {
        throw new ApplyError('lectureSessionId가 요청한 수업 기록과 다릅니다.');
      }
      payload.boxes.forEach((b, i) => {
        requireUnit(b.nodeId, `boxes[${i}]`);
        if (b.bridge) writeContent(b.nodeId, 'bridge', b.bridge, 'lecture');
        if (b.concept) writeContent(b.nodeId, 'concept', b.concept, 'lecture');
      });
      plan.lectureAppliedId = payload.lectureSessionId;
      break;
    }

    case 'APPEND_QUIZZES': {
      const seen = new Set(snap.quizzes.filter((q) => !q.retired).map((q) => q.contentHash));
      payload.items.forEach((item, i) => {
        requireUnit(item.nodeId, `items[${i}]`);
        for (const d of item.quizzes) {
          const hash = quizHash(d);
          if (seen.has(hash)) continue; // 기존 문항 중복 제외
          seen.add(hash);
          const quiz: Quiz = {
            id: deps.uuid(),
            subjectId,
            nodeId: item.nodeId,
            coveredNodeIds: [...new Set([item.nodeId, ...(d.coveredNodeIds ?? [])])].filter((id) => allNodes.has(id)),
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
        }
      });
      break;
    }
  }

  return plan;
}
