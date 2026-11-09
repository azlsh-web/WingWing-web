import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type {
  AppendQuizzesPayload,
  BBox,
  ContentDraft,
  FigureDraft,
  NodeKind,
  QuizChoice,
  QuizDraft,
  QuizFormat,
  TempNodeId,
  UpgradeFromLecturePayload,
  UpsertSkeletonPayload,
} from '../types/schema';
import {
  appendQuizzesSchema,
  bboxSchema,
  contentDraftSchema,
  figureDraftSchema,
  formatPath,
  nodeKindSchema,
  outputJsonSchema,
  quizChoiceSchema,
  quizDraftSchema,
  quizFormatSchema,
  tempNodeIdSchema,
  upgradeFromLectureSchema,
  upsertSkeletonSchema,
} from './validate';

/**
 * 같은 모양인가: 서로 대입 가능 + 모든 깊이에서 키 집합이 같음(선택 칸이 한쪽에만 있는 경우를 잡는다).
 * vitest의 toEqualTypeOf는 `Envelope & {...}` 교차 타입을 평평한 객체와 다르게 봐서 페이로드에는 이걸 쓴다.
 */
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type SameKeys<A, B> = [A] extends [readonly (infer X)[]]
  ? [B] extends [readonly (infer Y)[]]
    ? SameKeys<X, Y>
    : false
  : [A] extends [object]
    ? [B] extends [object]
      ? Mutual<keyof A, keyof B> extends true
        ? { [K in keyof A]-?: SameKeys<NonNullable<A[K]>, NonNullable<B[K & keyof B]>> }[keyof A] extends true
          ? true
          : false
        : false
      : false
    : true;
type Same<A, B> = Mutual<A, B> extends true ? SameKeys<A, B> : false;
const same = <A, B>(ok: Same<A, B>) => ok;

// schema.ts의 타입과 zod 스키마가 같은 모양인지. 어느 한쪽만 바뀌면 `npm run build`(tsc)가 여기서 깨진다.
describe('타입: zod 출력 = schema.ts', () => {
  it('부품', () => {
    expectTypeOf<z.output<typeof tempNodeIdSchema>>().toEqualTypeOf<TempNodeId>();
    expectTypeOf<z.output<typeof nodeKindSchema>>().toEqualTypeOf<NodeKind>();
    expectTypeOf<z.output<typeof quizFormatSchema>>().toEqualTypeOf<QuizFormat>();
    expectTypeOf<z.output<typeof bboxSchema>>().toEqualTypeOf<BBox>();
    expectTypeOf<z.output<typeof contentDraftSchema>>().toEqualTypeOf<ContentDraft>();
    expectTypeOf<z.output<typeof figureDraftSchema>>().toEqualTypeOf<FigureDraft>();
    expectTypeOf<z.output<typeof quizChoiceSchema>>().toEqualTypeOf<QuizChoice>();
    expectTypeOf<z.output<typeof quizDraftSchema>>().toEqualTypeOf<QuizDraft>();
  });
  it('페이로드', () => {
    expect(same<z.output<typeof upsertSkeletonSchema>, UpsertSkeletonPayload>(true)).toBe(true);
    expect(same<z.output<typeof upgradeFromLectureSchema>, UpgradeFromLecturePayload>(true)).toBe(true);
    expect(same<z.output<typeof appendQuizzesSchema>, AppendQuizzesPayload>(true)).toBe(true);
    // 검사기가 실제로 차이를 잡는지: 선택 칸 하나가 더 있으면 false
    expect(same<{ a: string; b?: number }, { a: string }>(false)).toBe(false);
    expect(same<{ x: { a: string; b?: number }[] }, { x: { a: string }[] }>(false)).toBe(false);
  });
});

const env = { protocol: 'wingwing/1', requestId: 'rq_x' } as const;
const draft = { markdown: '본문' };

describe('검증 규칙', () => {
  it('임시 id는 new_양의정수', () => {
    expect(tempNodeIdSchema.safeParse('new_1').success).toBe(true);
    for (const bad of ['new_0', 'new_-1', 'new_1.5', 'n1', 'new_']) expect(tempNodeIdSchema.safeParse(bad).success).toBe(false);
  });

  it('빠진 빈 목록은 기본값으로 채운다', () => {
    expect(contentDraftSchema.parse(draft)).toEqual({ markdown: '본문', mediaKeys: [] });
    const q = quizDraftSchema.parse({ format: 'short', source: 'ai', question: '?', answerIndex: null, acceptedAnswers: ['a'] });
    expect(q.choices).toEqual([]);
  });

  it('형식별 선지 개수와 정답 번호', () => {
    const c = (n: number) => Array.from({ length: n }, (_, i) => ({ text: String(i), explanation: '' }));
    const base = { source: 'ai', question: '?' } as const;
    expect(quizDraftSchema.safeParse({ ...base, format: 'mc5', choices: c(5), answerIndex: 4 }).success).toBe(true);
    expect(quizDraftSchema.safeParse({ ...base, format: 'mc5', choices: c(4), answerIndex: 0 }).success).toBe(false);
    expect(quizDraftSchema.safeParse({ ...base, format: 'mc3', choices: c(3), answerIndex: 3 }).success).toBe(false);
    expect(quizDraftSchema.safeParse({ ...base, format: 'ox', choices: c(2), answerIndex: null }).success).toBe(false);
    expect(quizDraftSchema.safeParse({ ...base, format: 'short', choices: [], answerIndex: null }).success).toBe(false);
    expect(quizDraftSchema.safeParse({ ...base, format: 'short', choices: [], answerIndex: 0, acceptedAnswers: ['a'] }).success).toBe(false);
  });

  it('응답 안의 참조: 없는 tempId, unit 아래, unit이 아닌 Box, 중복', () => {
    const r = upsertSkeletonSchema.safeParse({
      ...env,
      action: 'UPSERT_SKELETON',
      addNodes: [
        { tempId: 'new_1', parentRef: null, kind: 'unit', label: 'u', oneLineSummary: '' },
        { tempId: 'new_2', parentRef: 'new_1', kind: 'unit', label: 'v', oneLineSummary: '' },
        { tempId: 'new_3', parentRef: 'new_9', kind: 'unit', label: 'w', oneLineSummary: '' },
        { tempId: 'new_4', parentRef: null, kind: 'chapter', label: 'c', oneLineSummary: '' },
        { tempId: 'new_4', parentRef: null, kind: 'chapter', label: 'd', oneLineSummary: '' },
      ],
      figures: [
        { key: 'fig_1', page: 1, caption: '' },
        { key: 'fig_1', page: 2, caption: '' },
      ],
      boxes: [
        { nodeRef: 'new_4', bridge: draft, concept: draft },
        { nodeRef: 'new_1', bridge: draft, concept: draft },
        { nodeRef: 'new_1', bridge: draft, concept: draft },
      ],
    });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => formatPath(i.path));
    expect(paths).toEqual(
      expect.arrayContaining([
        'addNodes[4].tempId',
        'addNodes[1].parentRef',
        'addNodes[2].parentRef',
        'figures[1].key',
        'boxes[0].nodeRef',
        'boxes[2].nodeRef',
      ]),
    );
  });

  it('수업 반영: bridge·concept 둘 다 없으면 오류', () => {
    const r = upgradeFromLectureSchema.safeParse({ ...env, action: 'UPGRADE_FROM_LECTURE', lectureSessionId: 'l', boxes: [{ nodeId: 'n', reason: '' }] });
    expect(r.success).toBe(false);
    expect(formatPath(r.error!.issues[0]!.path)).toBe('boxes[0]');
  });

  it('formatPath', () => {
    expect(formatPath(['items', 0, 'quizzes', 2, 'choices'])).toBe('items[0].quizzes[2].choices');
    expect(formatPath([])).toBe('');
  });
});

describe('JSON Schema 내보내기', () => {
  it('requestId를 이 요청 값으로 고정하고, 기본값 있는 칸은 필수가 아니다', () => {
    const s = outputJsonSchema('UPSERT_SKELETON', { requestId: 'rq_abc' });
    const props = s.properties as Record<string, Record<string, unknown>>;
    expect(props.requestId).toEqual({ type: 'string', const: 'rq_abc' });
    expect(props.protocol!.const).toBe('wingwing/1');
    expect(props.action!.const).toBe('UPSERT_SKELETON');
    expect(s.required).toEqual(expect.arrayContaining(['protocol', 'requestId', 'action', 'addNodes', 'boxes']));
    expect(JSON.stringify(s)).not.toContain('"required":["markdown","mediaKeys"]');
  });

  it('수업 반영은 lectureSessionId도 고정', () => {
    const s = outputJsonSchema('UPGRADE_FROM_LECTURE', { requestId: 'rq_abc', lectureSessionId: 'lec-1' });
    const props = s.properties as Record<string, Record<string, unknown>>;
    expect(props.lectureSessionId).toEqual({ type: 'string', const: 'lec-1' });
  });
});
