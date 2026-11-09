/**
 * 붙여넣은 페이로드의 런타임 검증(zod). schema.ts 타입과 같은 모양이어야 한다 — validate.test.ts의 타입 테스트가 보장한다.
 * 여기 스키마에서 JSON Schema를 뽑아 프롬프트의 {{OUTPUT_SCHEMA}}로 쓴다(outputJsonSchema).
 *
 * 관대함의 기준: AI가 자주 빼먹는 빈 목록(mediaKeys, choices)은 기본값으로 채우고, 모르는 칸은 버린다.
 * 그 밖의 모양 오류는 고치지 않고 "어느 칸이 왜"를 알려 준다.
 */
import { z } from 'zod';
import { PROTOCOL } from '../types/schema';
import type { AIAction, AIMappingPayload, QuizFormat } from '../types/schema';

const text = (what: string) => z.string().trim().min(1, `${what}이(가) 비어 있습니다.`);

export const TEMP_ID_PATTERN = /^new_[1-9]\d*$/;
/** 그림 키는 마크다운 `(fig:key)` 안에 들어가므로 영문·숫자·_·-만 */
export const ASSET_KEY_PATTERN = /^[A-Za-z0-9_-]+$/;

export const tempNodeIdSchema = z
  .templateLiteral(['new_', z.int()])
  .refine((s) => TEMP_ID_PATTERN.test(s), '임시 id는 new_1, new_2…처럼 써야 합니다.')
  .describe('새 노드의 임시 id. new_1, new_2…');

/** 기존 노드의 [id] 또는 이 응답의 tempId */
const nodeRefSchema = text('노드 참조').describe('기존 노드는 목차의 [ ] 안 id 그대로, 이 응답의 새 노드는 tempId');
const idSchema = text('id').describe('목차의 [ ] 안 id 그대로');

export const nodeKindSchema = z.enum(['chapter', 'section', 'subsection', 'unit']);
export const quizFormatSchema = z.enum(['ox', 'mc3', 'mc5', 'short']);

export const bboxSchema = z
  .object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
  .describe('쪽 전체를 0~1로 본 정규화 좌표. 왼쪽 위가 (0,0)');

export const contentDraftSchema = z.object({
  markdown: z.string().describe('마크다운. 그림은 ![설명](fig:key), HTML 금지'),
  mediaKeys: z.array(z.string()).default([]).describe('본문 위에 먼저 보여 줄 그림 key'),
});

export const figureDraftSchema = z.object({
  key: z.string().regex(ASSET_KEY_PATTERN, '그림 key는 영문·숫자·_·-만 쓸 수 있습니다 (예: fig_1).').describe('응답 안에서 고유. fig_1, fig_2…'),
  page: z.int('쪽 번호는 정수여야 합니다.').min(1, '쪽 번호는 1부터입니다.').describe('PDF 쪽 번호, 1부터'),
  bbox: bboxSchema.optional(),
  caption: z.string(),
});

export const quizChoiceSchema = z.object({
  text: z.string(),
  explanation: z.string().default('').describe('왜 맞는지/틀리는지. 채점 후에만 공개'),
});

const CHOICE_COUNT: Record<Exclude<QuizFormat, 'short'>, number> = { ox: 2, mc3: 3, mc5: 5 };

export const quizDraftSchema = z
  .object({
    format: quizFormatSchema,
    source: z.enum(['ai', 'past-exam']),
    pastExamLabel: z.string().optional(),
    question: text('문제 지문'),
    assetKey: z.string().optional(),
    choices: z.array(quizChoiceSchema).default([]),
    answerIndex: z.int('answerIndex는 정수(0부터) 또는 null이어야 합니다.').nullable(),
    acceptedAnswers: z.array(z.string()).optional(),
    explanation: z.string().optional(),
    coveredNodeIds: z.array(idSchema).optional().describe('대표 unit 말고 이 문제가 더 덮는 unit id'),
  })
  .superRefine((q, ctx) => {
    if (q.format === 'short') {
      if (q.choices.length > 0) ctx.addIssue({ code: 'custom', path: ['choices'], message: '단답(short)은 choices가 []여야 합니다.' });
      if (q.answerIndex !== null) ctx.addIssue({ code: 'custom', path: ['answerIndex'], message: '단답(short)은 answerIndex가 null이어야 합니다.' });
      if (!q.acceptedAnswers?.some((a) => a.trim()))
        ctx.addIssue({ code: 'custom', path: ['acceptedAnswers'], message: '단답(short)은 인정 답(acceptedAnswers)이 하나 이상 있어야 합니다.' });
      return;
    }
    const need = CHOICE_COUNT[q.format];
    if (q.choices.length !== need) {
      ctx.addIssue({ code: 'custom', path: ['choices'], message: `${q.format}는 선지가 ${need}개여야 합니다 (받은 것 ${q.choices.length}개).` });
    }
    if (q.answerIndex === null) {
      ctx.addIssue({ code: 'custom', path: ['answerIndex'], message: '정답 번호(answerIndex, 0부터)가 없습니다.' });
    } else if (q.answerIndex < 0 || q.answerIndex >= q.choices.length) {
      ctx.addIssue({ code: 'custom', path: ['answerIndex'], message: `정답 번호 ${q.answerIndex}가 선지 범위(0~${q.choices.length - 1}) 밖입니다.` });
    }
  });

const envelope = <A extends AIAction>(action: A) => ({
  protocol: z.literal(PROTOCOL, `protocol은 "${PROTOCOL}"이어야 합니다.`),
  requestId: text('requestId').describe('프롬프트에 적힌 값 그대로'),
  action: z.literal(action),
});

export const upsertSkeletonSchema = z
  .object({
    ...envelope('UPSERT_SKELETON'),
    addNodes: z.array(
      z.object({
        tempId: tempNodeIdSchema,
        parentRef: nodeRefSchema.nullable().describe('부모. 기존 노드 id 또는 tempId, 최상위는 null'),
        afterRef: nodeRefSchema.optional().describe('이 형제 바로 뒤에 넣는다. 없으면 맨 뒤'),
        kind: nodeKindSchema.describe('chapter → section → subsection → unit. unit 아래에는 아무것도 붙이지 않는다'),
        label: text('label'),
        oneLineSummary: z.string(),
      }),
    ),
    updateSummaries: z.array(z.object({ nodeId: idSchema, oneLineSummary: z.string() })).optional(),
    figures: z.array(figureDraftSchema).optional(),
    boxes: z.array(z.object({ nodeRef: nodeRefSchema.describe('내용을 붙일 unit'), bridge: contentDraftSchema, concept: contentDraftSchema })),
  })
  .superRefine((p, ctx) => {
    // 응답 안에서만 알 수 있는 참조 오류. 기존 노드와의 관계는 planApply가 스냅숏으로 본다.
    const kindByTemp = new Map<string, string>();
    p.addNodes.forEach((n, i) => {
      if (kindByTemp.has(n.tempId)) ctx.addIssue({ code: 'custom', path: ['addNodes', i, 'tempId'], message: `임시 id ${n.tempId}가 두 번 나옵니다.` });
      kindByTemp.set(n.tempId, n.kind);
    });
    const checkRef = (ref: string, path: (string | number)[]) => {
      if (TEMP_ID_PATTERN.test(ref) && !kindByTemp.has(ref)) {
        ctx.addIssue({ code: 'custom', path, message: `${ref}는 addNodes에 없는 임시 id입니다.` });
        return false;
      }
      return true;
    };
    p.addNodes.forEach((n, i) => {
      if (n.parentRef !== null && checkRef(n.parentRef, ['addNodes', i, 'parentRef'])) {
        if (n.parentRef === n.tempId) ctx.addIssue({ code: 'custom', path: ['addNodes', i, 'parentRef'], message: '자기 자신을 부모로 둘 수 없습니다.' });
        else if (kindByTemp.get(n.parentRef) === 'unit')
          ctx.addIssue({ code: 'custom', path: ['addNodes', i, 'parentRef'], message: `끝단(unit) ${n.parentRef} 아래에는 목차를 붙일 수 없습니다.` });
      }
      if (n.afterRef !== undefined) checkRef(n.afterRef, ['addNodes', i, 'afterRef']);
    });
    const figureKeys = new Set<string>();
    p.figures?.forEach((f, i) => {
      if (figureKeys.has(f.key)) ctx.addIssue({ code: 'custom', path: ['figures', i, 'key'], message: `그림 key ${f.key}가 두 번 나옵니다.` });
      figureKeys.add(f.key);
    });
    const boxed = new Set<string>();
    p.boxes.forEach((b, i) => {
      if (!checkRef(b.nodeRef, ['boxes', i, 'nodeRef'])) return;
      if (boxed.has(b.nodeRef)) ctx.addIssue({ code: 'custom', path: ['boxes', i, 'nodeRef'], message: `${b.nodeRef}의 Box가 두 번 나옵니다.` });
      boxed.add(b.nodeRef);
      const kind = kindByTemp.get(b.nodeRef);
      if (kind !== undefined && kind !== 'unit')
        ctx.addIssue({ code: 'custom', path: ['boxes', i, 'nodeRef'], message: `내용은 unit에만 붙입니다 (${b.nodeRef}는 ${kind}).` });
    });
  });

export const upgradeFromLectureSchema = z
  .object({
    ...envelope('UPGRADE_FROM_LECTURE'),
    lectureSessionId: text('lectureSessionId').describe('프롬프트에 적힌 값 그대로'),
    boxes: z.array(
      z.object({
        nodeId: idSchema,
        bridge: contentDraftSchema.optional(),
        concept: contentDraftSchema.optional(),
        reason: z.string().describe('왜 바꾸는지 한 줄'),
      }),
    ),
  })
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.boxes.forEach((b, i) => {
      if (!b.bridge && !b.concept) ctx.addIssue({ code: 'custom', path: ['boxes', i], message: 'bridge와 concept 중 하나는 있어야 합니다.' });
      if (seen.has(b.nodeId)) ctx.addIssue({ code: 'custom', path: ['boxes', i, 'nodeId'], message: '같은 unit이 두 번 나옵니다.' });
      seen.add(b.nodeId);
    });
  });

export const appendQuizzesSchema = z.object({
  ...envelope('APPEND_QUIZZES'),
  items: z.array(z.object({ nodeId: idSchema.describe('대표 unit id'), quizzes: z.array(quizDraftSchema) })),
});

export const PAYLOAD_SCHEMAS = {
  UPSERT_SKELETON: upsertSkeletonSchema,
  UPGRADE_FROM_LECTURE: upgradeFromLectureSchema,
  APPEND_QUIZZES: appendQuizzesSchema,
} as const satisfies Record<AIAction, z.ZodType<AIMappingPayload>>;

export const payloadSchema = z.discriminatedUnion('action', [upsertSkeletonSchema, upgradeFromLectureSchema, appendQuizzesSchema]);

// ── 오류 문장 ────────────────────────────────────────────

/** zod 경로 → `addNodes[0].kind` */
export function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((acc, seg) => {
    if (typeof seg === 'number') return `${acc}[${seg}]`;
    const s = String(seg);
    return acc ? `${acc}.${s}` : s;
  }, '');
}

const TYPE_NAME: Record<string, string> = {
  string: '문자열',
  number: '숫자',
  int: '정수',
  boolean: 'true/false',
  array: '목록([ ... ])',
  object: '객체({ ... })',
  null: 'null',
  undefined: '없음',
};

function received(input: unknown): string {
  if (input === undefined) return '없음';
  if (input === null) return 'null';
  if (Array.isArray(input)) return '목록';
  return TYPE_NAME[typeof input] ?? typeof input;
}

type Issue = z.core.$ZodIssue;

function issueMessage(issue: Issue): string {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.input === undefined) return `필수 칸이 없습니다 (${TYPE_NAME[issue.expected] ?? issue.expected}).`;
      return `${TYPE_NAME[issue.expected] ?? issue.expected}이어야 합니다 (받은 것: ${received(issue.input)}).`;
    case 'invalid_value':
      return `다음 중 하나여야 합니다: ${issue.values.map((v) => JSON.stringify(v)).join(', ')} (받은 것: ${JSON.stringify(issue.input)}).`;
    case 'invalid_union':
      return '알 수 있는 모양이 아닙니다.';
    default:
      // custom·too_small 등은 스키마에 한국어 문장을 직접 달아 두었다
      return issue.message;
  }
}

export type ValidationError = { path: string; message: string };

export function toValidationErrors(error: z.ZodError): ValidationError[] {
  return error.issues.map((issue) => ({ path: formatPath(issue.path), message: issueMessage(issue as Issue) }));
}

// ── JSON Schema ──────────────────────────────────────────

/**
 * 프롬프트의 {{OUTPUT_SCHEMA}}. 요청마다 requestId(와 lectureSessionId)를 const로 박아 AI가 그대로 돌려주게 한다.
 * io: 'input' — 기본값이 있는 칸(mediaKeys 등)은 필수가 아님을 AI에 알린다.
 */
export function outputJsonSchema(action: AIAction, fixed: { requestId: string; lectureSessionId?: string }): Record<string, unknown> {
  const schema = z.toJSONSchema(PAYLOAD_SCHEMAS[action], { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  delete schema.$schema;
  const props = schema.properties as Record<string, Record<string, unknown>> | undefined;
  if (props?.requestId) props.requestId = { type: 'string', const: fixed.requestId };
  if (props?.lectureSessionId && fixed.lectureSessionId) props.lectureSessionId = { type: 'string', const: fixed.lectureSessionId };
  return schema;
}
