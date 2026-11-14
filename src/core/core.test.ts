import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID, seedUnitId, sid } from '../data/mock/seed';
import type { QuizAttempt, TreeNodeRow } from '../types/schema';
import { buildTextPrompt, buildTree, promptFigures, computeMastery, latestResults, positionBetween, positionsBetween } from '.';

function newPort() {
  let n = 0;
  return createMockPort({ store: memoryStore(), uuid: () => `test-${++n}`, now: () => '2026-11-09T12:00:00Z' });
}
const seedSnap = () => newPort().getSnapshot(SEED_SUBJECT_ID);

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
    // 줄마다 다른 풀이(예전 기록처럼 한 줄 = 풀이 하나)
    let n = 0;
    const a = (at: string, isCorrect: boolean): QuizAttempt => { const id = `a${++n}`; return { id, userId: 'u', quizId: 'q', solveId: id, peeked: false, selectedChoice: 0, isCorrect, at, contentHash: '' }; };
    // 09:30+09:00 = 00:30Z → 01:00Z가 더 나중
    expect(latestResults([a('2026-11-09T01:00:00Z', true), a('2026-11-09T09:30:00+09:00', false)]).get('q')).toBe(true);
    // 같은 시각이면 나중에 쌓인 풀이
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

describe('프롬프트 (구분자 텍스트)', () => {
  it('세 가지 할 일 모두 자리표시자를 남기지 않고, 필요한 자료를 담는다', async () => {
    const snap = await seedSnap();
    const material = buildTextPrompt({ mode: 'material', materials: [{ name: 'a.pdf', pages: [{ page: 3, text: '인지질 이중층' }] }], quizPerUnit: 0 }, snap);
    const lecture = buildTextPrompt({ mode: 'lecture', lecture: { date: '2026-11-05', transcript: '충돌은 시험에 낸다', memo: '메모' } }, snap);
    const quiz = buildTextPrompt({ mode: 'quiz', scopeNodeIds: [sid(2, 6)], quizMode: 'append', quizFormats: ['OX'] }, snap);
    for (const t of [material, lecture, quiz]) {
      expect(t).not.toMatch(/\{\{[A-Z_]+\}\}/);
      expect(t).toContain('===NODE:');
    }
    expect(material).toContain('[3쪽]\n인지질 이중층');
    expect(lecture).toContain('충돌은 시험에 낸다');
    expect(quiz).toContain('## 기존 문제');
  });

  it('문제 프롬프트는 범위 단원의 채워진 그림을 이름과 함께 알려 준다', async () => {
    const snap = await seedSnap();
    const unit = seedUnitId(6);
    const concept = snap.blocks.find((b) => b.nodeId === unit && b.kind === 'concept')!;
    const rev = snap.revisions[concept.id]!;
    const withFig = {
      ...snap,
      assets: [...snap.assets, { id: 'a1', subjectId: snap.subject.id, key: 'fig_cell', storagePath: 'x/a1', caption: '세포막 단면' }, { id: 'a2', subjectId: snap.subject.id, key: 'fig_empty', storagePath: '' }],
      revisions: { ...snap.revisions, [concept.id]: { ...rev, mediaKeys: ['fig_cell', 'fig_empty'] } },
    };
    const input = { mode: 'quiz' as const, scopeNodeIds: [unit], quizMode: 'append' as const, quizFormats: ['OX'] };
    expect(promptFigures(withFig, input).map((a) => a.key)).toEqual(['fig_cell']);
    const text = buildTextPrompt(input, withFig);
    expect(text).toContain('- fig_cell — 세포막 단면');
    expect(text).toContain('IMAGE_REF: fig_cell');
    expect(text).not.toContain('fig_empty');
  });
});
