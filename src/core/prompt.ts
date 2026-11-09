/**
 * 프롬프트 만들기: prompts/*.md 템플릿의 {{자리표시자}}를 채운다. 계약은 docs/WORKPLAN.md §6.
 * [L0 임시 구현] OUTPUT_SCHEMA는 손으로 쓴 예시다. D1이 zod → JSON Schema로 바꾼다.
 */
import { customAlphabet } from 'nanoid';
import skeletonTemplate from '../../prompts/upsert-skeleton.md?raw';
import quizzesTemplate from '../../prompts/append-quizzes.md?raw';
import lectureTemplate from '../../prompts/upgrade-from-lecture.md?raw';
import styleGuide from '../../prompts/_shared/style.md?raw';
import { PROTOCOL } from '../types/schema';
import type { AIAction, Id, PromptInput, PromptRequest, SubjectSnapshot, TreeNode } from '../types/schema';
import { buildTree, unitsInScope } from './tree';

const TEMPLATES: Record<AIAction, string> = {
  UPSERT_SKELETON: skeletonTemplate,
  APPEND_QUIZZES: quizzesTemplate,
  UPGRADE_FROM_LECTURE: lectureTemplate,
};

const nonce = customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 6);
export const newRequestId = () => `rq_${nonce()}`;

/** 한 줄: `- [id] (kind) label — oneLineSummary`, 깊이만큼 들여쓴다. */
export function treeOutline(tree: TreeNode[], depth = 0): string {
  return tree
    .map((n) => {
      const line = `${'  '.repeat(depth)}- [${n.id}] (${n.kind}) ${n.label}${n.oneLineSummary ? ` — ${n.oneLineSummary}` : ''}`;
      return n.children.length ? `${line}\n${treeOutline(n.children, depth + 1)}` : line;
    })
    .join('\n');
}

const SCHEMA_EXAMPLES: Record<AIAction, string> = {
  UPSERT_SKELETON: `{
  "protocol": "${PROTOCOL}", "requestId": "<그대로>", "action": "UPSERT_SKELETON",
  "addNodes": [
    { "tempId": "new_1", "parentRef": null, "kind": "chapter", "label": "3장 Git 기초", "oneLineSummary": "..." },
    { "tempId": "new_2", "parentRef": "new_1", "kind": "unit", "label": "3.1 버전 관리란", "oneLineSummary": "..." }
  ],
  "figures": [ { "key": "fig_1", "page": 4, "bbox": { "x": 0.1, "y": 0.25, "w": 0.8, "h": 0.5 }, "caption": "..." } ],
  "boxes": [ { "nodeRef": "new_2", "bridge": { "markdown": "...", "mediaKeys": [] }, "concept": { "markdown": "![설명](fig:fig_1)\\n...", "mediaKeys": ["fig_1"] } } ]
}`,
  APPEND_QUIZZES: `{
  "protocol": "${PROTOCOL}", "requestId": "<그대로>", "action": "APPEND_QUIZZES",
  "items": [ { "nodeId": "<unit id>", "quizzes": [
    { "format": "mc5", "source": "ai", "question": "...", "choices": [ { "text": "...", "explanation": "..." } ], "answerIndex": 2, "explanation": "...", "coveredNodeIds": [] }
  ] } ]
}`,
  UPGRADE_FROM_LECTURE: `{
  "protocol": "${PROTOCOL}", "requestId": "<그대로>", "action": "UPGRADE_FROM_LECTURE", "lectureSessionId": "<그대로>",
  "boxes": [ { "nodeId": "<unit id>", "bridge": { "markdown": "...", "mediaKeys": [] }, "concept": { "markdown": "...", "mediaKeys": [] }, "reason": "강의에서 강조" } ]
}`,
};

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (m, name: string) => vars[name] ?? m);
}

function unitContent(snap: SubjectSnapshot, unitId: Id, kind: 'bridge' | 'concept'): string {
  const block = snap.blocks.find((b) => b.nodeId === unitId && b.kind === kind);
  return (block && snap.revisions[block.id]?.markdown) || '(없음)';
}

export function buildPrompt(
  input: PromptInput,
  snap: SubjectSnapshot,
  now: Date = new Date(),
): { request: PromptRequest; text: string } {
  const tree = buildTree(snap.nodes);
  const units = unitsInScope(tree, input.scopeNodeIds);
  const unitIds = new Set(units.map((u) => u.id));

  const baseRevisionIds: Record<Id, Id> = {};
  for (const b of snap.blocks) {
    if (unitIds.has(b.nodeId) && b.kind !== 'postit') baseRevisionIds[b.id] = b.currentRevisionId;
  }

  const request: PromptRequest = {
    requestId: newRequestId(),
    subjectId: snap.subject.id,
    action: input.action,
    scopeNodeIds: input.scopeNodeIds ?? [],
    baseRevisionIds,
    lectureSessionId: input.lectureSessionId,
    materialId: input.material?.id,
    createdAt: now.toISOString(),
  };

  const lecture = snap.lectures.find((l) => l.id === input.lectureSessionId);
  const liveQuizzes = snap.quizzes.filter((q) => !q.retired);

  const vars: Record<string, string> = {
    PROTOCOL,
    REQUEST_ID: request.requestId,
    SUBJECT_NAME: snap.subject.name,
    OUTPUT_SCHEMA: SCHEMA_EXAMPLES[input.action],
    TREE_OUTLINE: tree.length ? treeOutline(tree) : '(아직 목차가 없습니다)',
    STYLE_GUIDE: styleGuide,
    MATERIAL_NAME: input.material?.name ?? '',
    MATERIAL_PAGE_COUNT: String(input.material?.pageCount ?? ''),
    EXISTING_ASSET_KEYS: snap.assets.map((a) => a.key).join(', ') || '(없음)',
    QUIZ_FORMAT: input.quizFormat ?? 'mc5',
    SCOPE_UNITS: units
      .filter((u) => input.quizMode !== 'empty-only' || !liveQuizzes.some((q) => q.nodeId === u.id))
      .map((u) => `### [${u.id}] ${u.label}\n${unitContent(snap, u.id, 'concept')}`)
      .join('\n\n'),
    EXISTING_QUESTIONS:
      liveQuizzes
        .filter((q) => q.coveredNodeIds.some((id) => unitIds.has(id)) || unitIds.has(q.nodeId))
        .map((q) => `- ${q.question.replace(/\s+/g, ' ').slice(0, 120)}`)
        .join('\n') || '(없음)',
    AVAILABLE_ASSETS: snap.assets.map((a) => `- ${a.key}: ${a.caption ?? ''}`).join('\n') || '(없음)',
    LECTURE_SESSION_ID: lecture?.id ?? '',
    LECTURE_DATE: lecture?.date ?? '',
    LIVE_SCRATCHPAD: lecture?.liveScratchpad || '(없음)',
    TRANSCRIPT: lecture?.transcriptText || '(없음)',
    SCOPE_UNITS_WITH_CONTENT: units
      .map(
        (u) =>
          `### [${u.id}] ${u.label}\n#### 브릿지\n${unitContent(snap, u.id, 'bridge')}\n#### 개념\n${unitContent(snap, u.id, 'concept')}`,
      )
      .join('\n\n'),
    NEIGHBOR_SUMMARIES: units.map((u) => `- ${u.label}: ${u.oneLineSummary ?? ''}`).join('\n'),
  };

  return { request, text: fill(TEMPLATES[input.action], vars) };
}
