import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID, seedUnitId, sid } from '../data/mock/seed';
import type { AIAction, AppendQuizzesPayload, PromptRequest, Quiz, QuizAttempt, SubjectSnapshot, TreeNodeRow, UpsertSkeletonPayload } from '../types/schema';
import {
  ApplyError,
  buildPrompt,
  buildTree,
  computeMastery,
  extractJson,
  latestResults,
  parsePayload,
  planApply,
  positionBetween,
  positionsBetween,
  relaxJson,
  splitPromptInput,
  unitsInScope,
} from '.';

const files = import.meta.glob<string>('../../fixtures/payloads/**/*.{json,txt}', { query: '?raw', import: 'default', eager: true });
const fixture = (path: string) => {
  const text = files[`../../fixtures/payloads/${path}`];
  if (text === undefined) throw new Error(`fixture 없음: ${path}`);
  return text;
};
const ACTION_BY_DIR: Record<string, AIAction> = {
  'upsert-skeleton': 'UPSERT_SKELETON',
  'append-quizzes': 'APPEND_QUIZZES',
  'upgrade-from-lecture': 'UPGRADE_FROM_LECTURE',
};
const request = (action: AIAction, extra: Partial<PromptRequest> = {}): PromptRequest => ({
  requestId: 'rq_fixture',
  subjectId: SEED_SUBJECT_ID,
  action,
  scopeNodeIds: [],
  baseRevisionIds: {},
  createdAt: '2026-11-09T00:00:00Z',
  ...(action === 'UPGRADE_FROM_LECTURE' ? { lectureSessionId: LECTURE_ID } : {}),
  ...extra,
});
const LECTURE_ID = sid(9, 1);

function newPort() {
  let n = 0;
  return createMockPort({ store: memoryStore(), uuid: () => `test-${++n}`, now: () => '2026-11-09T12:00:00Z' });
}
const seedSnap = () => newPort().getSnapshot(SEED_SUBJECT_ID);

/** 고정 deps로 계획을 세운다 (id가 예측 가능해야 비교가 쉽다) */
function plan(payload: Parameters<typeof planApply>[0], req: PromptRequest, snap: SubjectSnapshot) {
  let n = 0;
  return planApply(payload, req, snap, { uuid: () => `p-${++n}`, now: () => '2026-11-09T12:00:00Z' });
}

/** 같은 내용을 다른 요청의 답으로 바꾼다 (두 번째 왕복 흉내) */
function asRequest<T extends { requestId: string }>(payload: T, requestId: string): T {
  return { ...payload, requestId };
}

function parsedOrThrow(text: string, req: PromptRequest) {
  const r = parsePayload(text, req);
  if (!r.ok) throw new Error(r.errors.map((e) => `${e.path}: ${e.message}`).join('; '));
  return r.payload;
}

const skeleton = (body: Partial<UpsertSkeletonPayload>): UpsertSkeletonPayload => ({
  protocol: 'wingwing/1',
  requestId: 'rq_fixture',
  action: 'UPSERT_SKELETON',
  addNodes: [],
  boxes: [],
  ...body,
});
const box = (nodeRef: string, text: string, mediaKeys: string[] = []) => ({
  nodeRef,
  bridge: { markdown: '브릿지', mediaKeys: [] },
  concept: { markdown: text, mediaKeys },
});

// ───────────────────────────────────────────────────────────

describe('fixtures', () => {
  const expectations = new Map<string, Record<string, { errorPath?: string; stage?: 'parse' | 'apply' }>>();
  for (const [path, text] of Object.entries(files)) {
    if (path.endsWith('/expect.json')) expectations.set(path.split('/').at(-2)!, JSON.parse(text) as Record<string, { errorPath?: string }>);
  }

  for (const [path, text] of Object.entries(files)) {
    const name = path.split('/').at(-1)!;
    const dir = path.split('/').at(-2)!;
    const action = ACTION_BY_DIR[dir];
    if (!action || name === 'expect.json' || name === 'README.md') continue;

    it(`${dir}/${name}`, async () => {
      const port = newPort();
      const snap = await port.getSnapshot(SEED_SUBJECT_ID);
      const req = request(action);
      const parsed = parsePayload(text, req);

      if (name.startsWith('valid')) {
        if (!parsed.ok) throw new Error(parsed.errors.map((e) => `${e.path}: ${e.message}`).join('; '));
        expect(parsed.summary).toBeTruthy();
        await port.applyPlan(planApply(parsed.payload, req, snap));
        return;
      }

      // 오류본: parse 또는 apply 중 한 곳에서 실패해야 하고, expect.json이 있으면 위치까지 맞아야 한다
      let stage: 'parse' | 'apply';
      let paths: string[];
      if (!parsed.ok) {
        stage = 'parse';
        paths = parsed.errors.map((e) => e.path);
        for (const e of parsed.errors) expect(e.message).toMatch(/[가-힣]/);
      } else {
        stage = 'apply';
        try {
          planApply(parsed.payload, req, snap);
          throw new Error('실패해야 하는데 통과했습니다');
        } catch (e) {
          expect(e).toBeInstanceOf(ApplyError);
          paths = [(e as ApplyError).path];
        }
      }
      const want = expectations.get(dir)?.[name];
      if (want?.stage) expect(stage).toBe(want.stage);
      if (want?.errorPath !== undefined) expect(paths.some((p) => p === want.errorPath || p.startsWith(`${want.errorPath}.`))).toBe(true);
    });
  }
});

describe('parsePayload — 관대한 꺼내기', () => {
  const req = request('UPSERT_SKELETON');
  const minimal = '{ "protocol": "wingwing/1", "requestId": "rq_fixture", "action": "UPSERT_SKELETON", "addNodes": [], "boxes": [] }';

  it('잡담 속 중괄호보다 페이로드를 고른다', () => {
    const text = `형식은 {protocol, requestId}입니다.\n${minimal}\n끝! {감사}`;
    expect(extractJson(text)).toBe(minimal);
    expect(parsePayload(text, req).ok).toBe(true);
  });

  it('BOM·보이지 않는 문자를 걷어 낸다', () => {
    expect(parsePayload(String.fromCharCode(0xfeff) + String.fromCharCode(0x200b) + minimal, req).ok).toBe(true);
  });

  it('펜스 안을 먼저 본다', () => {
    expect(parsePayload(`예시: {"a":1}\n\`\`\`json\n${minimal}\n\`\`\``, req).ok).toBe(true);
  });

  it('끝 쉼표·주석·문자열 안 줄바꿈을 고치고, 문자열 안의 ",]"는 건드리지 않는다', () => {
    const relaxed = relaxJson('{ "a": "x,]", // 주석\n "b": [1, 2,], /* 블록 */ "c": "줄\n바꿈", }');
    expect(JSON.parse(relaxed)).toEqual({ a: 'x,]', b: [1, 2], c: '줄\n바꿈' });
    expect(JSON.parse(relaxJson('{"url": "http://a.b/c"}'))).toEqual({ url: 'http://a.b/c' });
  });

  it('잘린 응답, 빈 입력, 깨진 JSON은 이유를 말한다', () => {
    const cut = parsePayload(minimal.slice(0, 40), req);
    expect(cut.ok || cut.errors[0]!.message).toMatch(/끊겼/);
    const empty = parsePayload('   ', req);
    expect(empty.ok || empty.errors[0]!.message).toMatch(/없습니다/);
    const broken = parsePayload('{ "protocol": "wingwing/1",\n "requestId": rq_fixture }', req);
    expect(broken.ok || broken.errors[0]!.message).toMatch(/2번째 줄/);
  });

  it('봉투가 틀리면 본문 오류는 말하지 않는다', () => {
    const r = parsePayload('{ "protocol": "wingwing/1", "requestId": "rq_other", "action": "UPSERT_SKELETON", "addNodes": 3 }', req);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.path)).toEqual(['requestId']);
  });

  it('다른 액션의 답, 대기 요청 없음', () => {
    const r = parsePayload(minimal.replace('UPSERT_SKELETON', 'APPEND_QUIZZES'), req);
    expect(!r.ok && r.errors[0]!.path).toBe('action');
    const none = parsePayload(minimal, null);
    expect(!none.ok && none.errors[0]!.path).toBe('requestId');
  });

  it('본문 오류는 칸 위치와 한국어 이유를 준다', () => {
    const r = parsePayload(
      '{ "protocol": "wingwing/1", "requestId": "rq_fixture", "action": "APPEND_QUIZZES", "items": [ { "nodeId": "x", "quizzes": [ { "format": "mc4", "source": "ai", "question": "?", "choices": [], "answerIndex": 0 } ] } ] }',
      request('APPEND_QUIZZES'),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toEqual({ path: 'items[0].quizzes[0].format', message: expect.stringMatching(/다음 중 하나/) });
    }
  });

  it('모르는 칸은 버리고, requestId 앞뒤 공백은 봐준다', () => {
    const r = parsePayload(minimal.replace('"rq_fixture"', '" rq_fixture "').replace('"boxes": []', '"boxes": [], "note": "추가 설명"'), req);
    expect(r.ok).toBe(true);
    if (r.ok) expect('note' in r.payload).toBe(false);
  });

  it('요약: 형식별 문제 수', () => {
    const r = parsePayload(fixture('append-quizzes/valid-01.json'), request('APPEND_QUIZZES'));
    expect(r.ok && r.summary).toBe('새 문제 2개 (5지선다 1, OX 1)');
  });
});

describe('병합 (UPSERT_SKELETON)', () => {
  it('두 번 병합해도 기존 노드 id와 내용이 그대로다', async () => {
    const port = newPort();
    const before = await port.getSnapshot(SEED_SUBJECT_ID);
    const payload = parsedOrThrow(fixture('upsert-skeleton/valid-01-merge.json'), request('UPSERT_SKELETON'));
    await port.applyPlan(planApply(payload, request('UPSERT_SKELETON'), before));
    const after = await port.getSnapshot(SEED_SUBJECT_ID);

    for (const n of before.nodes) expect(after.nodes.find((x) => x.id === n.id)).toEqual(n);
    expect(after.nodes.length).toBe(before.nodes.length + 3);
    // 태그 unit은 기존 2.2 섹션의 마지막 자식으로 붙는다
    const s22 = buildTree(after.nodes)[1]!.children[1]!;
    expect(s22.children.at(-1)!.label).toBe('2.2.4 태그와 릴리스');

    // 같은 답을 다시 받아도(AI가 기존 노드를 다시 출력) 새 노드·새 Box가 생기지 않는다
    const again = planApply(asRequest(payload, 'rq_2'), request('UPSERT_SKELETON', { requestId: 'rq_2' }), after);
    expect(again.nodes).toHaveLength(0);
    expect(again.blocks).toHaveLength(0);
    expect(again.revisions).toHaveLength(0);
    await port.applyPlan(again);
    const twice = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(twice.nodes).toEqual(after.nodes);
    expect(twice.revisions).toEqual(after.revisions);
  });

  it('기존 unit을 가리키는 Box는 내용이 있으면 덮어쓰지 않는다', async () => {
    const snap = await seedSnap();
    const p = plan(skeleton({ boxes: [box(seedUnitId(1), '덮어쓰기 시도')] }), request('UPSERT_SKELETON'), snap);
    expect(p.revisions).toHaveLength(0);
    expect(p.blockPointers).toHaveLength(0);
  });

  it('unit 아래에는 붙일 수 없다', async () => {
    const snap = await seedSnap();
    const payload = parsedOrThrow(fixture('upsert-skeleton/invalid-01-under-unit.json'), request('UPSERT_SKELETON'));
    expect(() => planApply(payload, request('UPSERT_SKELETON'), snap)).toThrow(ApplyError);
  });

  it('부모가 뒤에 나와도 tempId를 이어 준다', async () => {
    const snap = await seedSnap();
    const p = plan(
      skeleton({
        addNodes: [
          { tempId: 'new_2', parentRef: 'new_1', kind: 'unit', label: '3.1 변수', oneLineSummary: '' },
          { tempId: 'new_1', parentRef: null, kind: 'chapter', label: '3장 Bash', oneLineSummary: '' },
        ],
        boxes: [box('new_2', '변수')],
      }),
      request('UPSERT_SKELETON'),
      snap,
    );
    const chapter = p.nodes.find((n) => n.label === '3장 Bash')!;
    const unit = p.nodes.find((n) => n.label === '3.1 변수')!;
    expect(unit.parentId).toBe(chapter.id);
    expect(p.blocks.every((b) => b.nodeId === unit.id)).toBe(true);
    // 새 장은 기존 두 장 뒤
    const roots = buildTree([...snap.nodes, ...p.nodes]);
    expect(roots.at(-1)!.id).toBe(chapter.id);
  });

  it('afterRef: 지정한 형제 바로 뒤에, 연달아 넣어도 순서가 유지된다', async () => {
    const snap = await seedSnap();
    const p = plan(
      skeleton({
        addNodes: [
          { tempId: 'new_1', parentRef: sid(2, 2), afterRef: seedUnitId(1), kind: 'unit', label: 'A', oneLineSummary: '' },
          { tempId: 'new_2', parentRef: sid(2, 2), afterRef: 'new_1', kind: 'unit', label: 'B', oneLineSummary: '' },
        ],
      }),
      request('UPSERT_SKELETON'),
      snap,
    );
    const s11 = buildTree([...snap.nodes, ...p.nodes])[0]!.children[0]!;
    expect(s11.children.map((c) => c.label)).toEqual(['1.1.1 리눅스와 오픈소스', 'A', 'B', '1.1.2 셸과 터미널', '1.1.3 디렉터리 구조와 경로']);
  });

  it('같은 응답 안 같은 이름의 새 노드는 각각 만든다(기존 노드와만 합친다)', async () => {
    const snap = await seedSnap();
    const p = plan(
      skeleton({
        addNodes: [
          { tempId: 'new_1', parentRef: sid(2, 2), kind: 'unit', label: '실습', oneLineSummary: '' },
          { tempId: 'new_2', parentRef: sid(2, 2), kind: 'unit', label: '실습', oneLineSummary: '' },
          // 기존 노드를 공백·대소문자만 다르게 다시 출력
          { tempId: 'new_3', parentRef: null, kind: 'chapter', label: ' 1장  리눅스 기초 ', oneLineSummary: '' },
          { tempId: 'new_4', parentRef: 'new_3', kind: 'section', label: '1.3 프로세스', oneLineSummary: '' },
        ],
      }),
      request('UPSERT_SKELETON'),
      snap,
    );
    expect(p.nodes.map((n) => n.label)).toEqual(['실습', '실습', '1.3 프로세스']);
    expect(p.nodes[2]!.parentId).toBe(sid(2, 1));
  });

  it('그림 key가 기존과 겹치면 바꾸고 본문 참조도 바꾼다', async () => {
    const snap = await seedSnap();
    const p = plan(
      skeleton({
        addNodes: [{ tempId: 'new_1', parentRef: sid(2, 2), kind: 'unit', label: '그림 단원', oneLineSummary: '' }],
        figures: [
          { key: 'fig_git_areas', page: 1, caption: '겹침' },
          { key: 'fig_1', page: 2, caption: '안 겹침' },
        ],
        boxes: [box('new_1', '![a](fig:fig_git_areas) ![b](fig:fig_1)', ['fig_git_areas'])],
      }),
      request('UPSERT_SKELETON'),
      snap,
    );
    expect(p.figures.map((f) => [f.key, f.finalKey])).toEqual([
      ['fig_git_areas', 'fig_2'],
      ['fig_1', 'fig_1'],
    ]);
    const concept = p.revisions.find((r) => r.markdown.includes('![a]'))!;
    expect(concept.markdown).toBe('![a](fig:fig_2) ![b](fig:fig_1)');
    expect(concept.mediaKeys).toEqual(['fig_2']);
  });

  it('없는 그림을 참조하면 그 Box 위치로 실패한다', async () => {
    const snap = await seedSnap();
    const payload = skeleton({
      addNodes: [{ tempId: 'new_1', parentRef: sid(2, 2), kind: 'unit', label: 'x', oneLineSummary: '' }],
      boxes: [box('new_1', '![a](fig:nope)')],
    });
    expect(() => plan(payload, request('UPSERT_SKELETON'), snap)).toThrow(expect.objectContaining({ path: 'boxes[0].concept' }));
    // 기존 그림은 참조해도 된다
    payload.boxes[0]!.concept.markdown = '![a](fig:fig_git_areas)';
    expect(() => plan(payload, request('UPSERT_SKELETON'), snap)).not.toThrow();
  });

  it('요약 수정: 기존 노드만, 같은 노드는 마지막 값', async () => {
    const snap = await seedSnap();
    const p = plan(
      skeleton({ updateSummaries: [ { nodeId: sid(2, 1), oneLineSummary: 'a' }, { nodeId: sid(2, 1), oneLineSummary: 'b' } ] }),
      request('UPSERT_SKELETON'),
      snap,
    );
    expect(p.summaryUpdates).toEqual([{ nodeId: sid(2, 1), oneLineSummary: 'b' }]);
    expect(() => plan(skeleton({ updateSummaries: [{ nodeId: 'ghost', oneLineSummary: '' }] }), request('UPSERT_SKELETON'), snap)).toThrow(
      expect.objectContaining({ path: 'updateSummaries[0].nodeId' }),
    );
  });

  it('다른 요청·다른 과목의 답은 거부한다', async () => {
    const snap = await seedSnap();
    const r = parsePayload(fixture('upsert-skeleton/valid-01-merge.json'), { ...request('UPSERT_SKELETON'), requestId: 'rq_other' });
    expect(r.ok).toBe(false);
    expect(() => plan(skeleton({}), request('UPSERT_SKELETON', { subjectId: 'other' }), snap)).toThrow(ApplyError);
    expect(() => plan(skeleton({}), request('UPSERT_SKELETON', { requestId: 'rq_x' }), snap)).toThrow(ApplyError);
  });
});

describe('수업 반영 (UPGRADE_FROM_LECTURE)', () => {
  it('되돌리면 원래대로', async () => {
    const port = newPort();
    const before = await port.getSnapshot(SEED_SUBJECT_ID);
    const req = request('UPGRADE_FROM_LECTURE');
    const payload = parsedOrThrow(fixture('upgrade-from-lecture/valid-01.json'), req);
    const job = await port.applyPlan(planApply(payload, req, before));
    const mid = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(mid.lectures[0]!.appliedAt).toBeDefined();
    await port.undoApplyJob(job.id);
    const after = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(after.revisions).toEqual(before.revisions);
    expect(after.lectures[0]!.appliedAt).toBeUndefined();
  });

  it('프롬프트를 만든 뒤 사용자가 고친 Box는 덮어쓰지 않는다', async () => {
    const snap = await seedSnap();
    const payload = parsedOrThrow(fixture('upgrade-from-lecture/valid-01.json'), request('UPGRADE_FROM_LECTURE'));
    const block = snap.blocks.find((b) => b.nodeId === seedUnitId(9) && b.kind === 'concept')!;
    const stale = request('UPGRADE_FROM_LECTURE', { baseRevisionIds: { [block.id]: 'old-revision' } });
    expect(() => plan(payload, stale, snap)).toThrow(expect.objectContaining({ path: 'boxes[0].concept' }));
    const fresh = request('UPGRADE_FROM_LECTURE', { baseRevisionIds: { [block.id]: block.currentRevisionId } });
    const p = plan(payload, fresh, snap);
    expect(p.revisions[0]!.baseRevisionId).toBe(block.currentRevisionId);
    expect(p.blockPointers).toEqual([{ blockId: block.id, currentRevisionId: p.revisions[0]!.id }]);
  });

  it('요청 범위 밖 단원은 거부한다', async () => {
    const snap = await seedSnap();
    const payload = parsedOrThrow(fixture('upgrade-from-lecture/valid-01.json'), request('UPGRADE_FROM_LECTURE'));
    expect(() => plan(payload, request('UPGRADE_FROM_LECTURE', { scopeNodeIds: [sid(2, 1)] }), snap)).toThrow(
      expect.objectContaining({ path: 'boxes[0].nodeId' }),
    );
    expect(() => plan(payload, request('UPGRADE_FROM_LECTURE', { scopeNodeIds: [sid(2, 6)] }), snap)).not.toThrow();
  });
});

describe('문제 (APPEND_QUIZZES)', () => {
  it('같은 문제는 중복 제외하고, 여러 unit을 덮으면 둘 다 반영한다', async () => {
    const port = newPort();
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const payload = parsedOrThrow(fixture('append-quizzes/valid-01.json'), request('APPEND_QUIZZES'));
    const first = planApply(payload, request('APPEND_QUIZZES'), snap);
    expect(first.quizzes).toHaveLength(2);
    await port.applyPlan(first);
    const again = planApply(asRequest(payload, 'rq_2'), request('APPEND_QUIZZES', { requestId: 'rq_2' }), await port.getSnapshot(SEED_SUBJECT_ID));
    expect(again.quizzes).toHaveLength(0);
    expect(first.quizzes[0]!.coveredNodeIds).toEqual([seedUnitId(9), seedUnitId(10)]);
  });

  it('공백만 다른 문제, 은퇴한 문제도 다시 만들지 않는다', async () => {
    const snap = await seedSnap();
    const payload = parsedOrThrow(fixture('append-quizzes/valid-01.json'), request('APPEND_QUIZZES'));
    const first = plan(payload, request('APPEND_QUIZZES'), snap);
    const retired: Quiz[] = first.quizzes.map((q) => ({ ...q, retired: true }));
    const spaced: AppendQuizzesPayload = {
      ...(payload as AppendQuizzesPayload),
      items: (payload as AppendQuizzesPayload).items.map((it) => ({ ...it, quizzes: it.quizzes.map((q) => ({ ...q, question: `  ${q.question}\n` })) })),
    };
    expect(plan(spaced, request('APPEND_QUIZZES'), { ...snap, quizzes: [...snap.quizzes, ...retired] }).quizzes).toHaveLength(0);
  });

  it('없는 그림 key, unit이 아닌 대표 노드는 위치와 함께 실패', async () => {
    const snap = await seedSnap();
    const quiz = { format: 'ox' as const, source: 'ai' as const, question: '새 문제', choices: [{ text: 'O', explanation: '' }, { text: 'X', explanation: '' }], answerIndex: 0 };
    const p = (items: AppendQuizzesPayload['items']): AppendQuizzesPayload => ({ protocol: 'wingwing/1', requestId: 'rq_fixture', action: 'APPEND_QUIZZES', items });
    expect(() => plan(p([{ nodeId: seedUnitId(1), quizzes: [{ ...quiz, assetKey: 'nope' }] }]), request('APPEND_QUIZZES'), snap)).toThrow(
      expect.objectContaining({ path: 'items[0].quizzes[0].assetKey' }),
    );
    expect(() => plan(p([{ nodeId: sid(2, 1), quizzes: [quiz] }]), request('APPEND_QUIZZES'), snap)).toThrow(
      expect.objectContaining({ path: 'items[0].nodeId' }),
    );
    // coveredNodeIds의 모르는 id·unit 아닌 id는 버린다
    const ok = plan(p([{ nodeId: seedUnitId(1), quizzes: [{ ...quiz, coveredNodeIds: ['ghost', sid(2, 1), seedUnitId(2), seedUnitId(1)] }] }]), request('APPEND_QUIZZES'), snap);
    expect(ok.quizzes[0]!.coveredNodeIds).toEqual([seedUnitId(1), seedUnitId(2)]);
  });
});

describe('숙련도', () => {
  it('시드: 오답이 남은 단원은 warn, 상위는 중복 없이 합산', async () => {
    const snap = await seedSnap();
    const tree = buildTree(snap.nodes);
    const m = computeMastery(tree, snap.quizzes, snap.attempts);
    // unit 5(권한): 문제 8번 마지막 오답 → warn
    expect(m.get(seedUnitId(5))!.status).toBe('warn');
    // unit 1: 문제 1 정답, 2 오답→정답 → done
    expect(m.get(seedUnitId(1))!.status).toBe('done');
    // 2장: 문제 10~15. 11번(mc5)은 unit 6·7을 덮지만 한 번만 센다
    const ch2 = m.get(tree[1]!.id)!;
    expect(ch2.correct + ch2.wrong + ch2.unsolved).toBe(6);
    // unit 6은 자기 문제(10) + 덮는 문제(11)
    const u6 = m.get(seedUnitId(6))!;
    expect(u6.correct + u6.wrong + u6.unsolved).toBe(2);
  });

  it('최근 시도는 시간대가 섞여도 실제 시각으로 고른다', () => {
    const a = (at: string, isCorrect: boolean): QuizAttempt => ({ id: at, userId: 'u', quizId: 'q', selectedChoice: 0, isCorrect, at, contentHash: '' });
    // 09:30+09:00 = 00:30Z → 01:00Z가 더 나중
    expect(latestResults([a('2026-11-09T01:00:00Z', true), a('2026-11-09T09:30:00+09:00', false)]).get('q')).toBe(true);
    // 같은 시각이면 나중에 쌓인 행
    expect(latestResults([a('2026-11-09T01:00:00Z', true), a('2026-11-09T01:00:00Z', false)]).get('q')).toBe(false);
  });

  it('은퇴한 문제는 세지 않고, 문제 없는 단원은 empty', async () => {
    const snap = await seedSnap();
    const quizzes = snap.quizzes.map((q) => (q.nodeId === seedUnitId(5) ? { ...q, retired: true } : q));
    const m = computeMastery(buildTree(snap.nodes), quizzes, snap.attempts);
    expect(m.get(seedUnitId(5))!.status).toBe('empty');
    expect(m.get(sid(2, 3))!.status).toBe('done'); // 1.2 = unit 4(문제 6·7 정답) + unit 5(전부 은퇴)
  });
});

describe('트리·순서 키', () => {
  const row = (id: string, parentId: string | null, position: string): TreeNodeRow => ({ id, subjectId: 's', parentId, position, kind: 'section', label: id });

  it('부모 잃은 행과 순환은 숨기지 않고 최상위로 꺼낸다', () => {
    const tree = buildTree([row('a', null, 'a0'), row('b', 'ghost', 'a0'), row('c', 'd', 'a0'), row('d', 'c', 'a1')]);
    const ids = (ns: ReturnType<typeof buildTree>): string[] => ns.flatMap((n) => [n.id, ...ids(n.children)]);
    expect(ids(tree).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(tree[0]!.id).toBe('a');
  });

  it('같은 position은 id로 순서를 고정한다', () => {
    expect(buildTree([row('z', null, 'a0'), row('m', null, 'a0')]).map((n) => n.id)).toEqual(['m', 'z']);
  });

  it('positionBetween: 손상된 키에도 멈추지 않는다', () => {
    expect(positionBetween('a1', 'a0')).toBeTruthy(); // a ≥ b
    expect(positionBetween('???', null)).toBeTruthy();
    const keys = positionsBetween('a0', 'a1', 3);
    expect([...keys].sort()).toEqual(keys);
    expect(keys.every((k) => k > 'a0' && k < 'a1')).toBe(true);
  });
});

describe('프롬프트', () => {
  it('자리표시자를 모두 채우고, OUTPUT_SCHEMA에 이 요청의 requestId를 고정한다', async () => {
    const snap = await seedSnap();
    for (const action of Object.values(ACTION_BY_DIR)) {
      const { request: req, text } = buildPrompt(
        { subjectId: SEED_SUBJECT_ID, action, lectureSessionId: LECTURE_ID, material: { name: 'a.pdf', pageCount: 10 }, quizFormat: 'ox' },
        snap,
      );
      expect(text).not.toMatch(/\{\{[A-Z_]+\}\}/);
      expect(text).toContain(`"const": "${req.requestId}"`);
    }
  });

  it('비어있는 항목만: 덮는 문제가 있는 unit은 뺀다', async () => {
    const snap = await seedSnap();
    // 시드의 모든 unit에는 문제가 있다 → unit 10의 문제만 은퇴시키면 그것만 남는다
    const quizzes = snap.quizzes.map((q) => (q.nodeId === seedUnitId(10) ? { ...q, retired: true } : q));
    const { text } = buildPrompt({ subjectId: SEED_SUBJECT_ID, action: 'APPEND_QUIZZES', quizFormat: 'mc5', quizMode: 'empty-only' }, { ...snap, quizzes });
    const scope = text.split('## 출제 범위')[1]!.split('## 이미 있는 문제')[0]!;
    expect(scope).toContain(`[${seedUnitId(10)}]`);
    expect(scope).not.toContain(`[${seedUnitId(9)}]`);
  });

  it('범위가 크면 나누고, 나눈 묶음을 합치면 원래 범위다', async () => {
    const snap = await seedSnap();
    const input = { subjectId: SEED_SUBJECT_ID, action: 'APPEND_QUIZZES' as const, quizFormat: 'mc5' as const };
    expect(splitPromptInput(input, snap)).toEqual([input]);
    const parts = splitPromptInput(input, snap, 1);
    expect(parts).toHaveLength(10);
    const all = unitsInScope(buildTree(snap.nodes)).map((u) => u.id);
    expect(parts.flatMap((p) => p.scopeNodeIds ?? [])).toEqual(all);
    expect(splitPromptInput({ ...input, action: 'UPSERT_SKELETON' }, snap, 1)).toHaveLength(1);
  });
});
