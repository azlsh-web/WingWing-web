/**
 * 프롬프트 만들기: prompts/*.md 템플릿의 {{자리표시자}}를 채운다. 계약은 docs/WORKPLAN.md §6.
 * OUTPUT_SCHEMA는 validate.ts의 zod 스키마에서 만든다. 범위가 크면 splitPromptInput으로 나눠 여러 번 요청한다.
 */
import { customAlphabet } from 'nanoid';
import skeletonTemplate from '../../prompts/upsert-skeleton.md?raw';
import quizzesTemplate from '../../prompts/append-quizzes.md?raw';
import lectureTemplate from '../../prompts/upgrade-from-lecture.md?raw';
import styleGuide from '../../prompts/_shared/style.md?raw';
import { PROTOCOL } from '../types/schema';
import type { AIAction, Id, PromptInput, PromptRequest, Quiz, SubjectSnapshot, TreeNode } from '../types/schema';
import { quizUnits } from './mastery';
import { buildTree, unitsInScope } from './tree';
import { outputJsonSchema } from './validate';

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

/** JSON Schema만으로는 AI가 모양을 자주 틀려서 짧은 예시를 같이 준다. */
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

/** {{OUTPUT_SCHEMA}}: zod에서 뽑은 JSON Schema(이 요청의 requestId 고정) + 예시 */
function outputSchemaText(action: AIAction, request: PromptRequest): string {
  const schema = outputJsonSchema(action, { requestId: request.requestId, lectureSessionId: request.lectureSessionId });
  return [
    '아래 JSON Schema를 지키는 JSON 하나로 답한다.',
    '```json',
    JSON.stringify(schema, null, 2),
    '```',
    '예시 (값은 지어낸 것):',
    '```json',
    SCHEMA_EXAMPLES[action],
    '```',
  ].join('\n');
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (m, name: string) => vars[name] ?? m);
}

function unitContent(snap: SubjectSnapshot, unitId: Id, kind: 'bridge' | 'concept'): string {
  const block = snap.blocks.find((b) => b.nodeId === unitId && b.kind === kind);
  return (block && snap.revisions[block.id]?.markdown) || '(없음)';
}

/** "비어있는 항목만"이면 아직 어떤 문제도 덮지 않는 unit만 (5지선다가 덮는 unit도 찬 것으로 본다). */
function quizUnitsInScope(units: TreeNode[], liveQuizzes: Quiz[], mode: PromptInput['quizMode']): TreeNode[] {
  if (mode !== 'empty-only') return units;
  const covered = new Set(liveQuizzes.flatMap(quizUnits));
  return units.filter((u) => !covered.has(u.id));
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
    OUTPUT_SCHEMA: outputSchemaText(input.action, request),
    TREE_OUTLINE: tree.length ? treeOutline(tree) : '(아직 목차가 없습니다)',
    STYLE_GUIDE: styleGuide,
    MATERIAL_NAME: input.material?.name ?? '',
    MATERIAL_PAGE_COUNT: String(input.material?.pageCount ?? ''),
    EXISTING_ASSET_KEYS: snap.assets.map((a) => a.key).join(', ') || '(없음)',
    QUIZ_FORMAT: input.quizFormat ?? 'mc5',
    SCOPE_UNITS:
      quizUnitsInScope(units, liveQuizzes, input.quizMode)
        .map((u) => `### [${u.id}] ${u.label}\n${unitContent(snap, u.id, 'concept')}`)
        .join('\n\n') || '(범위에 문제를 낼 단원이 없습니다)',
    EXISTING_QUESTIONS:
      liveQuizzes
        .filter((q) => quizUnits(q).some((id) => unitIds.has(id)))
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

/** 한 번에 보내기 좋은 프롬프트 길이(글자). 무료 AI의 입력 한도와 답변 잘림을 피하려는 보수적인 값. */
export const PROMPT_CHUNK_CHARS = 24_000;

/**
 * 범위가 크면 unit을 목차 순서대로 묶어 여러 요청으로 나눈다. 화면은 나온 입력마다 buildPrompt를 부른다.
 * 본문이 범위에 비례하는 액션(APPEND_QUIZZES, UPGRADE_FROM_LECTURE)만 나눈다. 뼈대는 PDF를 통째로 읽어야 해서 나누지 않는다.
 * unit 하나가 한도를 넘으면 그 unit 혼자 한 묶음이 된다.
 */
export function splitPromptInput(input: PromptInput, snap: SubjectSnapshot, maxChars: number = PROMPT_CHUNK_CHARS): PromptInput[] {
  if (input.action === 'UPSERT_SKELETON') return [input];
  const tree = buildTree(snap.nodes);
  const liveQuizzes = snap.quizzes.filter((q) => !q.retired);
  let units = unitsInScope(tree, input.scopeNodeIds);
  if (input.action === 'APPEND_QUIZZES') units = quizUnitsInScope(units, liveQuizzes, input.quizMode);
  if (units.length <= 1) return [input];

  const sizeOf = (u: TreeNode) =>
    u.label.length +
    unitContent(snap, u.id, 'concept').length +
    (input.action === 'UPGRADE_FROM_LECTURE' ? unitContent(snap, u.id, 'bridge').length : 0) +
    liveQuizzes.filter((q) => quizUnits(q).includes(u.id)).reduce((n, q) => n + Math.min(q.question.length, 120), 0);
  // 범위와 상관없이 매번 들어가는 부분(템플릿·목차·스타일·전사본)
  const lecture = snap.lectures.find((l) => l.id === input.lectureSessionId);
  const fixed =
    TEMPLATES[input.action].length +
    styleGuide.length +
    treeOutline(tree).length +
    (input.action === 'UPGRADE_FROM_LECTURE' ? (lecture?.transcriptText.length ?? 0) + (lecture?.liveScratchpad.length ?? 0) : 0);
  const budget = Math.max(maxChars - fixed, 1);

  const chunks: Id[][] = [];
  let current: Id[] = [];
  let used = 0;
  for (const u of units) {
    const size = sizeOf(u);
    if (current.length && used + size > budget) {
      chunks.push(current);
      current = [];
      used = 0;
    }
    current.push(u.id);
    used += size;
  }
  if (current.length) chunks.push(current);
  if (chunks.length === 1) return [input];
  return chunks.map((scopeNodeIds) => ({ ...input, scopeNodeIds }));
}
