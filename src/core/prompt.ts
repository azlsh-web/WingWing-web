/**
 * 프롬프트 만들기: prompts/*.md 템플릿의 {{자리표시자}}를 채운다. 계약은 docs/WORKPLAN.md §6.
 * OUTPUT_SCHEMA는 validate.ts의 zod 스키마에서 만든다. 범위가 크면 splitPromptInput으로 나눠 여러 번 요청한다.
 */
import { customAlphabet } from 'nanoid';
import skeletonTemplate from '../../prompts/upsert-skeleton.md?raw';
import quizzesTemplate from '../../prompts/append-quizzes.md?raw';
import lectureTemplate from '../../prompts/upgrade-from-lecture.md?raw';
import styleGuide from '../../prompts/_shared/style.md?raw';
import textTemplate from '../../prompts/text-format.md?raw';
import { PROTOCOL } from '../types/schema';
import type { AIAction, Id, MaterialContent, PromptInput, PromptRequest, Quiz, SubjectSnapshot, TreeNode } from '../types/schema';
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

/**
 * 뼈대 프롬프트의 자료 부분. 브라우저가 PDF에서 글자·그림 위치를 읽어 왔으면 프롬프트에 넣어
 * 사용자가 AI에 PDF를 다시 첨부하지 않게 하고, 못 읽었으면 PDF 첨부를 부탁한다.
 */
function materialVars(material: PromptInput['material'], existingKeys: string): Record<string, string> {
  const name = material?.name ?? '';
  const pages = String(material?.pageCount ?? '');
  const c: MaterialContent | undefined = material?.content;
  const avoid = `   - 이미 쓰인 키는 피한다: ${existingKeys}`;
  if (!c) {
    return {
      MATERIAL_INTRO: `첨부한 PDF "${name}"(${pages}쪽)를 읽고,`,
      MATERIAL_SOURCE: '',
      FIGURE_RULE: [
        '6. **시각 자료 자동 매핑.** PDF 전체를 쪽마다 보고, 개념을 이해하는 데 필요한 도해·그래프·표·사진을 찾는다.',
        '   - `figures`에 하나씩 적는다: `key`(fig_1…), `page`(1부터), `bbox`(그 쪽 전체를 0~1로 본 x, y, w, h — 그림만 꼭 맞게), `caption`(원본 그림 번호가 있으면 앞에).',
        '   - 그 그림이 설명하는 unit의 `concept.mediaKeys`에 key를 넣는다. 본문 마크다운에는 같은 그림을 다시 넣지 않는다.',
        '   - 위치를 확신할 수 없으면 `bbox`를 빼라(그 쪽 전체가 들어간다). 장식용 아이콘·로고·배경은 넣지 않는다.',
        avoid,
      ].join('\n'),
    };
  }
  const candidates = c.figures.length
    ? c.figures.map((f) => `- ${f.key} — ${f.page}쪽, bbox {"x":${f.bbox.x},"y":${f.bbox.y},"w":${f.bbox.w},"h":${f.bbox.h}}${f.near ? ` — 아래 글: "${f.near}"` : ''}`).join('\n')
    : '(없음 — 이 PDF에는 그림 파일이 들어 있지 않다)';
  return {
    MATERIAL_INTRO: `아래 "자료 본문"은 강의 자료 "${name}"(${pages}쪽)에서 쪽마다 뽑은 글자다. 이것을 읽고,`,
    MATERIAL_SOURCE: [
      '## 자료 본문 (쪽마다)',
      ...c.pages.map((p) => `### ${p.page}쪽\n${p.text || '(글자 없음 — 그림만 있는 쪽)'}`),
      '',
      '## 그림 후보 (PDF에서 잰 정확한 위치)',
      candidates,
    ].join('\n'),
    FIGURE_RULE: [
      '6. **시각 자료 자동 매핑.** 맨 아래 "그림 후보"는 PDF에 실제로 들어 있는 그림과 그 정확한 위치다.',
      '   - 개념을 이해하는 데 필요한 것만 골라 `figures`에 넣는다: `key`·`page`·`bbox`는 후보 목록 값을 **그대로 복사**하고, `caption`은 앞뒤 글을 보고 쓴다(원본 그림 번호가 있으면 앞에, 예: "Fig 1.2 세포막 구조").',
      '   - 그 그림이 설명하는 unit의 `concept.mediaKeys`에 key를 넣는다. 개념 Box 맨 위에 그림이 먼저 보인다. 본문 마크다운에는 같은 그림을 다시 넣지 않는다.',
      '   - 후보에 없는데 꼭 필요한 도해(도형으로 그린 그림·표)가 있으면 key를 `p쪽번호`(예: p7)로 하고 `bbox` 없이 넣는다. 그 쪽 전체가 들어간다.',
      '   - 장식용 아이콘·로고·배경은 넣지 않는다.',
      avoid,
    ].join('\n'),
  };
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
    ...materialVars(input.material, snap.assets.map((a) => a.key).join(', ') || '(없음)'),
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

// ───────────────────────────────────────────────────────────
// 구분자 텍스트(.txt) 형식 프롬프트 — 자료 보관함에서 자료를 긁어모아 하나로 합친다
// ───────────────────────────────────────────────────────────

export type QuizGenMode = 'empty' | 'append' | 'overwrite';

/** 구분자 텍스트 형식 프롬프트를 만들 때 화면이 넘기는 값 */
export type TextPromptInput = {
  /** material=🦴 목차·기본 개념 생성, lecture=🪄 마술봉, quiz=⚔️ 선택 범위 문제 생성 */
  mode: 'material' | 'lecture' | 'quiz';
  scopeNodeIds?: Id[]; // 없으면 과목 전체
  /** 보관함 원초 자료(쪽별 글자). attached=true면 글자가 부족해 원본 파일을 AI에 따로 첨부한다 */
  materials?: { name: string; pages: { page: number; text: string }[] }[];
  attached?: boolean;
  lecture?: { date: string; transcript: string; memo: string };
  quizMode?: QuizGenMode;
  quizFormats?: string[];
  quizPerUnit?: number;
};

/** 프롬프트에 넣는 원초 자료 글자 상한 (무료 AI 입력 한도를 넘지 않게) */
export const MATERIAL_TEXT_LIMIT = 60_000;

function materialText(materials: TextPromptInput['materials'], limit = MATERIAL_TEXT_LIMIT): string {
  let used = 0;
  const out: string[] = [];
  for (const m of materials ?? []) {
    out.push(`### 자료: ${m.name}`);
    for (const p of m.pages) {
      const t = p.text.trim();
      if (!t) continue;
      if (used + t.length > limit) { out.push(`(글자 수 한도로 ${p.page}쪽부터는 생략)`); return out.join('\n'); }
      out.push(`[${p.page}쪽]\n${t}`);
      used += t.length;
    }
  }
  return out.join('\n');
}

/** 번호가 보이는 목차 (id 없이). 텍스트 형식은 번호로 노드를 찾는다 */
function numberedOutline(tree: TreeNode[], depth = 0): string {
  return tree
    .map((n) => {
      const line = `${'  '.repeat(depth)}- ${n.label}${n.kind === 'unit' ? '' : ' (묶음)'}${n.oneLineSummary ? ` — ${n.oneLineSummary}` : ''}`;
      return n.children.length ? `${line}\n${numberedOutline(n.children, depth + 1)}` : line;
    })
    .join('\n');
}

/** 범위 안 단원을 프롬프트용으로. 문제 생성에서 "미생성 단원만"이면 문제 없는 단원만 */
export function unitsForTextPrompt(snap: SubjectSnapshot, input: Pick<TextPromptInput, 'mode' | 'scopeNodeIds' | 'quizMode'>): TreeNode[] {
  const tree = buildTree(snap.nodes);
  const units = unitsInScope(tree, input.mode === 'lecture' ? undefined : input.scopeNodeIds);
  if (input.mode !== 'quiz' || input.quizMode !== 'empty') return units;
  const covered = new Set(snap.quizzes.filter((q) => !q.retired).flatMap(quizUnits));
  return units.filter((u) => !covered.has(u.id));
}

/** 구분자 텍스트 형식 프롬프트 (prompts/text-format.md). 답은 src/core/textFormat.ts가 읽는다 */
export function buildTextPrompt(input: TextPromptInput, snap: SubjectSnapshot): string {
  const tree = buildTree(snap.nodes);
  const units = unitsForTextPrompt(snap, input);
  const scopeLabel = input.scopeNodeIds?.length ? unitsInScope(tree, input.scopeNodeIds).map((u) => u.label).join(', ') : '과목 전체';
  const formats = input.quizFormats?.length ? input.quizFormats.join(', ') : '5지선다';
  const per = input.quizPerUnit ?? 2;
  const matText = materialText(input.materials);
  const unitBlock = (withBridge: boolean) =>
    units
      .map((u) => [
        `### ${u.label}${u.oneLineSummary ? `\n[SUMMARY] ${u.oneLineSummary}` : ''}`,
        withBridge ? `#### 브릿지\n${unitContent(snap, u.id, 'bridge')}` : '',
        `#### 개념\n${unitContent(snap, u.id, 'concept')}`,
      ].filter(Boolean).join('\n'))
      .join('\n\n');

  let task: string[];
  let context: string[];
  if (input.mode === 'material') {
    task = [
      input.attached
        ? '사용자가 **이 대화에 첨부한 원본 강의노트(PDF)**와 아래 원초 자료 글자를 읽고, 위 목차에 이어지는 목차 트리와 기본 개념을 만든다.'
        : '아래 **원초 자료**(강의노트에서 쪽마다 뽑은 글자)를 읽고, 위 목차에 이어지는 목차 트리와 기본 개념을 만든다.',
      '- 목차 구조(장 → 절 → 단원)를 원본 순서대로 세우고, 단원마다 [SUMMARY]·[BRIDGE]·[CONCEPT]를 쓴다.',
      '- 원본의 그림·도표가 개념 이해에 필요하면 [IMAGE_SLOT]을 달고 설명에 쪽 번호를 꼭 적는다(사용자가 그 쪽을 캡처해 붙인다).',
      per > 0 ? `- 단원마다 문제를 ${per}개씩 [QUIZ]로 단다(${formats}).` : '- 이번에는 문제를 만들지 않는다.',
    ];
    context = [matText ? `## 원초 자료\n${matText}` : '(원초 자료 글자가 없다 — 첨부한 원본을 읽는다)'];
  } else if (input.mode === 'lecture') {
    const l = input.lecture;
    task = [
      '위 수업 녹음 내용을 분석하여 관련된 끝단 목차(===NODE===)들을 찾아내고, 교수님의 강조점과 예시를 반영해 [BRIDGE](구어체 설명)와 [CONCEPT]를 업그레이드한 구분자 포맷 텍스트를 출력해라.',
      '- 고칠 단원만 목차 번호 그대로 머리줄을 쓰고, 바꾸는 칸([BRIDGE]·[CONCEPT])은 전체를 다시 쓴다. 안 바꾸는 단원·칸은 쓰지 않는다.',
      '- 기존 글의 ==형광펜==과 사용자가 쓴 표현은 유지한다. 시험 언급은 ==형광펜==으로 강조한다.',
      '- 수업에서 다뤘는데 목차에 없는 내용은 이어지는 번호로 새 단원을 만든다.',
      '- 수업에서 강조된 내용으로 문제를 1~2개 [QUIZ]로 더해도 된다.',
    ];
    context = [
      `## ${l?.date ?? ''} 수업 기록`,
      `### 녹음 전사본\n${l?.transcript.trim() || '(없음)'}`,
      `### 라이브 메모\n${l?.memo.trim() || '(없음)'}`,
      '',
      `## 단원별 지금 내용 (요약·개념)\n${unitBlock(false) || '(없음)'}`,
    ];
  } else {
    const mode = input.quizMode ?? 'empty';
    const unitIds = new Set(units.map((u) => u.id));
    const existing = snap.quizzes.filter((q) => !q.retired && quizUnits(q).some((id) => unitIds.has(id)));
    task = [
      `범위(${scopeLabel})${mode === 'empty' ? ' 중 아직 문제가 없는 단원' : '의 단원'}마다 문제를 ${per}개씩 만든다. 형식: ${formats}.`,
      '- 단원마다 목차 번호 그대로 머리줄을 쓰고 [QUIZ]만 단다. [BRIDGE]·[CONCEPT]는 쓰지 않는다.',
      '- 단원 내용과 원초 자료를 근거로 핵심을 묻는다. 오답 선지도 그럴듯하게, 해설은 선지마다.',
      mode === 'append' ? '- 아래 기존 출제 문제들과 절대 중복되지 않는 새로운 개념 포인트나 변형 문제를 출제해라.' : '',
      mode === 'overwrite' ? '- 기존 문제는 모두 지우고 새로 낸다. 범위 전체를 고르게 다룬다.' : '',
    ].filter(Boolean);
    context = [
      `## 문제를 낼 단원 (요약·개념)\n${unitBlock(false) || '(없음 — 범위에 문제가 없는 단원이 없다)'}`,
      matText ? `\n## 참고 원초 자료\n${materialText(input.materials, 30_000)}` : '',
      mode === 'append' && existing.length ? `\n## 기존 출제 문제 (겹치지 말 것)\n${existing.map((q) => `- ${q.question.replace(/\s+/g, ' ').slice(0, 120)}`).join('\n')}` : '',
    ].filter(Boolean);
  }

  return fill(textTemplate, {
    SUBJECT_NAME: snap.subject.name,
    TASK: task.join('\n'),
    TREE_OUTLINE: tree.length ? numberedOutline(tree) : '(아직 목차가 없다. 1부터 시작한다)',
    CONTEXT: context.join('\n'),
    STYLE_GUIDE: styleGuide,
  });
}

