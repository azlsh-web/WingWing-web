import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../../data/mock/seed';
import { labelNumber, parseText, planFromText } from './textFormat';

let n = 0;
const deps = { uuid: () => `00000000-0000-4000-8000-9${String(++n).padStart(11, '0')}`, now: () => '2026-11-10T00:00:00.000Z', tag: () => 'ab12' };

// 목업 과목에 1 · 2 · 3장이 있어 새 장은 4장 (샘플 3장은 예전 9장, 2026-12-13)
const NEW_CHAPTER = `
네, 아래처럼 정리했어요.
\`\`\`
===NODE: 4 | Git 심화===
[SUMMARY] 브랜치 전략과 되돌리기
===NODE: 4.1 | 되돌리기===
===NODE: 4.1.1 | reset과 revert===
[SUMMARY] 커밋을 되돌리는 두 방법
[IMAGE_SLOT: fig_1 | reset과 revert 비교 그림 (강의노트 7p)]
[BRIDGE]
커밋을 잘못했을 때 "되돌리기"는 두 가지예요.
[CONCEPT]
- **reset**: 기록 자체를 지움
- **revert**: 되돌리는 새 커밋
[QUIZ: 5지선다]
Q: 공유 브랜치에서 안전한 되돌리기는?
IMAGE_REF: fig_1
1) reset --hard | 기록을 지워 협업에 위험
2) revert | 새 커밋으로 되돌려 안전
3) rm -rf .git | 저장소를 지움
4) checkout | 되돌리기가 아님
5) stash | 임시 보관
ANSWER: 2
[QUIZ: OX]
Q: revert는 기록을 지운다.
ANSWER: X
[QUIZ: 3지선다]
Q: 새 커밋으로 되돌리는 명령은?
1) git reset | 기록을 지움
2) git revert | 새 커밋으로 되돌림
3) git stash | 임시 보관
ANSWER: 2
\`\`\`
`;

describe('구분자 텍스트 형식', () => {
  it('단답 문제는 만들지 않는다 (OX·3지선다·5지선다만)', () => {
    const { errors } = parseText(['===NODE: 1 | 장===', '===NODE: 1.1 | 단원===', '[QUIZ: 단답]', 'Q: 무엇?', 'ANSWER: 답'].join('\n'));
    expect(errors.some((e) => e.message.includes('OX, 3지선다, 5지선다'))).toBe(true);
  });

  it('라벨 번호를 읽는다', () => {
    expect(labelNumber('1.1.1 인지질 이중층')).toBe('1.1.1');
    expect(labelNumber('1장 리눅스 기초')).toBe('1');
    expect(labelNumber('2.2 브랜치와 협업')).toBe('2.2');
    expect(labelNumber('부록')).toBeNull();
  });

  it('노드·그림 자리·문제를 읽는다', () => {
    const { nodes, errors } = parseText(NEW_CHAPTER);
    expect(errors).toEqual([]);
    expect(nodes.map((x) => x.num)).toEqual(['4', '4.1', '4.1.1']);
    expect(nodes[2]!.slots[0]).toMatchObject({ key: 'fig_1', caption: 'reset과 revert 비교 그림 (강의노트 7p)' });
    expect(nodes[2]!.quizzes.map((q) => q.format)).toEqual(['mc5', 'ox', 'mc3']);
  });

  it('새 장을 만들고 그림 자리와 문제를 잇는다', async () => {
    const snap = await createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);
    const r = planFromText(NEW_CHAPTER, snap, 'material', deps);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.summary).toMatchObject({ newNodes: 3, newUnits: 1, quizzes: 3, slots: 1 });
    const [ch, sec, unit] = r.plan.nodes;
    expect([ch!.kind, sec!.kind, unit!.kind]).toEqual(['chapter', 'section', 'unit']);
    expect(sec!.parentId).toBe(ch!.id);
    expect(unit!.label).toBe('4.1.1 reset과 revert');
    expect(r.plan.slots).toEqual([expect.objectContaining({ key: 'ab12_fig_1' })]);
    const concept = r.plan.revisions.find((x) => x.mediaKeys.length);
    expect(concept?.mediaKeys).toEqual(['ab12_fig_1']);
    expect(r.plan.quizzes[0]).toMatchObject({ answerIndex: 1, assetKey: 'ab12_fig_1' });
    expect(r.plan.quizzes[1]).toMatchObject({ format: 'ox', answerIndex: 1 });
    expect(r.plan.quizzes[2]).toMatchObject({ format: 'mc3', answerIndex: 1 });
  });

  it('기존 단원은 번호로 찾아 새 리비전으로 올리고, 반영·되돌리기가 된다', async () => {
    const port = createMockPort({ store: memoryStore() });
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    const text = `===NODE: 2.2.2 | 병합과 충돌===\n[CONCEPT]\n- ==충돌은 시험에 나옴==\n[IMAGE_SLOT: fig_1 | 충돌 표시 예시]`;
    const r = planFromText(text, snap, 'lecture', deps);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.summary).toMatchObject({ newNodes: 0, updatedUnits: 1, slots: 1 });
    expect(r.plan.blockPointers).toHaveLength(1);
    expect(r.plan.revisions[0]?.source).toBe('lecture');
    const job = await port.applyPlan(r.plan);
    let after = await port.getSnapshot(SEED_SUBJECT_ID);
    const slot = after.assets.find((a) => a.key === 'ab12_fig_1')!;
    expect(slot.storagePath).toBe('');
    const filled = await port.fillAsset(slot, new Blob(['x'], { type: 'image/png' }));
    expect(filled.storagePath).not.toBe('');
    await port.undoApplyJob(job.id);
    after = await port.getSnapshot(SEED_SUBJECT_ID);
    expect(after.assets.some((a) => a.key === 'ab12_fig_1')).toBe(false);
    expect(Object.values(after.revisions).some((x) => x.markdown.includes('시험에 나옴'))).toBe(false);
  });

  it('틀린 곳을 줄 번호와 함께 알려 준다', async () => {
    const snap = await createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);
    const bad = `===NODE: 2.2.2 | x===\n[QUIZ: 5지선다]\nQ: 질문\n1) a\n2) b\nANSWER: 1\n===NODE: 2 | Git===\n[CONCEPT]\n내용`;
    const r = planFromText(bad, snap, 'quiz', deps);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.map((e) => e.message).join(' ')).toMatch(/선지가 2개/);
    expect(r.errors.map((e) => e.message).join(' ')).toMatch(/묶음이라 내용을 달 수 없어요/);
    expect(planFromText('그냥 글', snap, 'material', deps).ok).toBe(false);
  });
});

describe('번호 순서', () => {
  it('7장을 먼저 넣고 3장을 넣으면 3장이 앞에 온다', async () => {
    const port = createMockPort({ store: memoryStore(), seed: false });
    const s = await port.createSubject({ name: '생명과학', schedule: [] });
    let snap = await port.getSnapshot(s.id);
    const a = planFromText('===NODE: 7 | 세포 호흡===\n===NODE: 7.1 | 해당과정===\n[CONCEPT]\n- 내용', snap, 'auto');
    if (!a.ok) throw new Error(JSON.stringify(a.errors));
    await port.applyPlan(a.plan);
    snap = await port.getSnapshot(s.id);
    const b = planFromText('===NODE: 3 | 세포===\n===NODE: 3.1 | 세포막===\n[CONCEPT]\n- 내용', snap, 'auto');
    if (!b.ok) throw new Error(JSON.stringify(b.errors));
    await port.applyPlan(b.plan);
    snap = await port.getSnapshot(s.id);
    const top = snap.nodes.filter((n) => n.parentId === null).sort((x, y) => (x.position < y.position ? -1 : 1)).map((n) => n.label);
    expect(top).toEqual(['3 세포', '7 세포 호흡']);
  });
});

describe('출처 표시', () => {
  it('[cite: 1]·[cite_start]는 지운다', () => {
    const { nodes } = parseText('===NODE: 8.1.1 | 종===\n[CONCEPT]\n- [cite_start]**형태학적 종**: 형태로 구분함[cite: 1, 3]');
    expect(nodes[0]!.concept).toEqual(['- **형태학적 종**: 형태로 구분함']);
  });
});
