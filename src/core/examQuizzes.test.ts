import { expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../data/mock/mockPort';
import { SEED_SUBJECT_ID, SEED_V2_UNIT_ID, seedV2ItemId } from '../data/mock/seed';
import { withExamQuizzes } from './examQuizzes';
import { buildTree, quizScopeTree, unitsInScope } from './tree';
import { readResult } from './workflow';

const partial = '- **[시험 제외 · 교수님 명시 · 2026-11-20]** 범위: 복원 시연';
const whole = partial.replace(']**', ' · 항목 전체]**');

it('기존 문항에서 표시된 문제와 제외 항목을 빼고 일부 제외 항목의 문제는 유지한다', async () => {
  const snap = await createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);
  const included = seedV2ItemId(1);
  const excluded = seedV2ItemId(0);
  snap.revisions[included]!.markdown += `\n${partial}`;
  snap.revisions[excluded]!.markdown += `\n${whole}`;
  const base = snap.quizzes.find((q) => q.nodeId === SEED_V2_UNIT_ID)!;
  snap.quizzes = [base,
    { ...base, id: 'marked', question: `${partial}\n지문` },
    { ...base, id: 'mixed', blockIds: [included, excluded] },
    { ...base, id: 'cross-unit', coveredNodeIds: [...base.coveredNodeIds, 'outside'] },
  ];

  const filtered = withExamQuizzes(snap, new Set([SEED_V2_UNIT_ID]));
  expect(filtered.quizzes.map((q) => q.id)).toEqual([base.id]);
  expect(snap.quizzes).toHaveLength(4);
  expect(filtered.attempts).toBe(snap.attempts);
  expect(withExamQuizzes(snap).quizzes.map((q) => q.id)).toEqual([base.id, 'cross-unit']);
});

it('생성 검사에서는 전체 제외 항목에 문제를 요구하지 않고 기존 표시 문제를 거절한다', () => {
  const skeleton = `# 장\n## 절\n### 단원\n▸ skip\n${whole}\n복원 시연`;
  const config = { materials: {}, figures: [], lectureDates: [] };
  const question = (body: string) => `${body}\n- [x] O | 정답 설명\n- [ ] X | 오답 설명 | skip`;

  expect(readResult({ skeleton, quizzes: '# 시험 범위에 해당하는 문제 없음' }, config).report.errors).toEqual([]);
  expect(readResult({ skeleton, quizzes: `Q ox | skip\n${question('지문')}` }, config).report.errors)
    .toEqual([{ file: '문제.md', line: 1, message: '시험 제외 범위를 묻는 문제는 빼 주세요.' }]);
  expect(readResult({ skeleton: skeleton.replace(whole, partial), quizzes: `Q ox | skip\n${question(`${partial}\n지문`)}` }, config).report.errors)
    .toContainEqual({ file: '문제.md', line: 1, message: '시험 제외 범위를 묻는 문제는 빼 주세요.' });
});

it('장을 다시 반영해 시험 범위 ID가 오래됐어도 유효한 단원만 문제 범위에 보인다', async () => {
  const snap = await createMockPort({ store: memoryStore() }).getSnapshot(SEED_SUBJECT_ID);
  const target = snap.nodes.find((node) => node.id === SEED_V2_UNIT_ID)!;
  const tree = buildTree(snap.nodes.map((node) => node.id === target.parentId
    ? { ...node, label: `${node.label} (수업에서 뺌)` }
    : node));
  const kept = unitsInScope(quizScopeTree(tree, ['old-id'])).map((node) => node.id);
  expect(kept.length).toBeGreaterThan(0);
  expect(kept).not.toContain(target.id);
  expect(unitsInScope(quizScopeTree(tree, [kept[0]!, 'old-id'])).map((node) => node.id)).toEqual([kept[0]]);
  expect(quizScopeTree(tree, [target.id])).toEqual([]);
});

it('수업에서 뺀 장 아래의 항목을 묻는 문제도 생성 검사에서 거절한다', () => {
  const skeleton = '# 장 (수업에서 뺌)\n## 절\n### 단원\n▸ skip\n설명';
  const quizzes = 'Q ox | skip\n지문\n- [x] O | 정답 설명\n- [ ] X | 오답 설명 | skip';
  expect(readResult({ skeleton, quizzes }, { materials: {}, figures: [], lectureDates: [] }).report.errors)
    .toContainEqual({ file: '문제.md', line: 1, message: '시험 제외 범위를 묻는 문제는 빼 주세요.' });
});
