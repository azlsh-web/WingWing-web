import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID, seedUnitId, sid } from '../data/mock/seed';
import type { AIAction, PromptRequest } from '../types/schema';
import { buildPrompt, buildTree, computeMastery, parsePayload, planApply, ApplyError } from '.';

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
  ...extra,
});
const LECTURE_ID = sid(9, 1);

function newPort() {
  let n = 0;
  return createMockPort({ store: memoryStore(), uuid: () => `test-${++n}`, now: () => '2026-11-09T12:00:00Z' });
}

describe('fixtures', () => {
  for (const [path, text] of Object.entries(files)) {
    const name = path.split('/').at(-1)!;
    const dir = path.split('/').at(-2)!;
    const action = ACTION_BY_DIR[dir];
    if (!action || name === 'expect.json' || name === 'README.md') continue;

    it(`${dir}/${name}`, async () => {
      const port = newPort();
      const snap = await port.getSnapshot(SEED_SUBJECT_ID);
      const req = request(action, action === 'UPGRADE_FROM_LECTURE' ? { lectureSessionId: LECTURE_ID } : {});
      const parsed = parsePayload(text, req);
      const run = () => {
        if (!parsed.ok) throw new Error(parsed.errors.map((e) => e.message).join('; '));
        return planApply(parsed.payload, req, snap);
      };
      if (name.startsWith('valid')) {
        const plan = run();
        await port.applyPlan(plan);
      } else {
        expect(run).toThrow();
      }
    });
  }
});

describe('병합', () => {
  it('두 번 병합해도 기존 노드 id와 내용이 그대로다', async () => {
    const port = newPort();
    const before = await port.getSnapshot(SEED_SUBJECT_ID);
    const parsed = parsePayload(fixture('upsert-skeleton/valid-01-merge.json'), request('UPSERT_SKELETON'));
    if (!parsed.ok) throw new Error('parse');
    await port.applyPlan(planApply(parsed.payload, request('UPSERT_SKELETON'), before));
    const after = await port.getSnapshot(SEED_SUBJECT_ID);

    for (const n of before.nodes) expect(after.nodes.find((x) => x.id === n.id)).toEqual(n);
    expect(after.nodes.length).toBe(before.nodes.length + 3);
    // 태그 unit은 기존 2.2 섹션의 마지막 자식으로 붙는다
    const s22 = buildTree(after.nodes)[1]!.children[1]!;
    expect(s22.children.at(-1)!.label).toBe('2.2.4 태그와 릴리스');
  });

  it('unit 아래에는 붙일 수 없다', async () => {
    const port = newPort();
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const parsed = parsePayload(fixture('upsert-skeleton/invalid-01-under-unit.json'), request('UPSERT_SKELETON'));
    if (!parsed.ok) throw new Error('parse');
    expect(() => planApply(parsed.payload, request('UPSERT_SKELETON'), snap)).toThrow(ApplyError);
  });

  it('다른 요청의 답은 거부한다', () => {
    const r = parsePayload(fixture('upsert-skeleton/valid-01-merge.json'), { ...request('UPSERT_SKELETON'), requestId: 'rq_other' });
    expect(r.ok).toBe(false);
  });

  it('되돌리면 원래대로', async () => {
    const port = newPort();
    const before = await port.getSnapshot(SEED_SUBJECT_ID);
    const req = request('UPGRADE_FROM_LECTURE', { lectureSessionId: LECTURE_ID });
    const parsed = parsePayload(fixture('upgrade-from-lecture/valid-01.json'), req);
    if (!parsed.ok) throw new Error('parse');
    const job = await port.applyPlan(planApply(parsed.payload, req, before));
    const mid = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(mid.lectures[0]!.appliedAt).toBeDefined();
    await port.undoApplyJob(job.id);
    const after = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(after.revisions).toEqual(before.revisions);
    expect(after.lectures[0]!.appliedAt).toBeUndefined();
  });
});

describe('문제', () => {
  it('같은 문제는 중복 제외하고, 여러 unit을 덮으면 둘 다 반영한다', async () => {
    const port = newPort();
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const parsed = parsePayload(fixture('append-quizzes/valid-01.json'), request('APPEND_QUIZZES'));
    if (!parsed.ok) throw new Error('parse');
    const plan = planApply(parsed.payload, request('APPEND_QUIZZES'), snap);
    expect(plan.quizzes).toHaveLength(2);
    await port.applyPlan(plan);
    const again = planApply(parsed.payload, { ...request('APPEND_QUIZZES'), requestId: 'rq_2' }, await port.getSnapshot(SEED_SUBJECT_ID));
    expect(again.quizzes).toHaveLength(0);
    expect(plan.quizzes[0]!.coveredNodeIds).toEqual([seedUnitId(9), seedUnitId(10)]);
  });
});

describe('숙련도', () => {
  it('시드: 오답이 남은 단원은 warn, 상위는 중복 없이 합산', async () => {
    const snap = await newPort().getSnapshot(SEED_SUBJECT_ID);
    const tree = buildTree(snap.nodes);
    const m = computeMastery(tree, snap.quizzes, snap.attempts);
    // unit 5(권한): 문제 8번 마지막 오답 → warn
    expect(m.get(seedUnitId(5))!.status).toBe('warn');
    // unit 1: 문제 1 정답, 2 오답→정답 → done
    expect(m.get(seedUnitId(1))!.status).toBe('done');
    // 2장: 문제 10~15. 11번(mc5)은 unit 6·7을 덮지만 한 번만 센다
    const ch2 = m.get(tree[1]!.id)!;
    expect(ch2.correct + ch2.wrong + ch2.unsolved).toBe(6);
  });
});

describe('프롬프트', () => {
  it('자리표시자를 모두 채운다', async () => {
    const snap = await newPort().getSnapshot(SEED_SUBJECT_ID);
    for (const action of Object.values(ACTION_BY_DIR)) {
      const { request: req, text } = buildPrompt(
        { subjectId: SEED_SUBJECT_ID, action, lectureSessionId: LECTURE_ID, material: { name: 'a.pdf', pageCount: 10 }, quizFormat: 'ox' },
        snap,
      );
      expect(text).not.toMatch(/\{\{[A-Z_]+\}\}/);
      expect(text).toContain(req.requestId);
    }
  });
});
