import { describe, expect, it } from 'vitest';
import { buildPlan, readResult } from '../../../core';
import { createMockPort, memoryStore } from '../../../data/mock/mockPort';
import { applyMake } from './apply3';
import { defaultLearningPlan } from './generation';
import { checkMake } from './makeresult';
import { buildMakeZip } from './makezip';
import { recoverPublished } from './recover';
import { nextTask } from './todo';
import { emptyProcessed, readWorkbench, type Workbench } from './workbench';

const cfg = { materials: {}, figures: [], lectureDates: [] };
const skeleton = '# 9장 유전\n## 학습\n▸ a01\n**핵심** — 기본 개념이다.\n';
const files = { '개념.md': skeleton, '설명_딱쌤.md': '▸ a01 브릿지\n기준부터 살펴봐요.\n▸ a01 설명\n핵심을 구별하는 기준은 이것이에요.', '설명_다정쌤.md': '▸ a01 브릿지\n어떻게 다를까요?\n▸ a01 설명\n우선 두 상태를 비교해 볼까요? 조건이 다르기 때문이에요.', '설명_야야쌤.md': '▸ a01 브릿지\n출발점을 보자.\n▸ a01 설명\n이 차이가 결과를 바꾸는 거야. 그 기준을 기억해.' };
const quizzes = ['ox', 'mc3', 'mc5'].map((format, j) => `Q ${format} | a01\n${j}번 기준은?\n${Array.from({ length: [2, 3, 5][j]! }, (_, i) => `- [${i === 0 ? 'x' : ' '}] ${format === 'ox' ? ['O', 'X'][i] : `선지${i}`} | ${i === 0 ? '기준과 일치해요.' : '조건이 달라요. | a01'}`).join('\n')}`).join('\n\n');
const made = { ...files, '문제.md': quizzes };
const wbOf = (): Workbench => ({ processed: { ...emptyProcessed(), chapters: Object.fromEntries(['7장', '8장', '9장'].map((c) => [c, { key: c, title: c, ranges: {}, make: true, lectures: [] }])) }, results: { '7장': made, '8장': made }, applied: {}, runs: [], learning: { ...defaultLearningPlan(), chapters: ['9장'], feedback: '정상 입력과 정상 출력의 의미만 설명한다.' } });

describe('범위·피드백·결과가 이어지는 생성', () => {
  it('7·8장이 있어도 9장만 생성하고 다른 장·새 수업을 끼워 넣지 않는다', () => {
    const wb = wbOf();
    const task = nextTask({ wb, materials: [], lectures: ['2026-11-22'], only: ['9장'] });
    expect(task).toMatchObject({ kind: '만들기', chapters: ['9장'], lectures: [], made: [], ai: 'Gemini' });
    if (task?.kind !== '만들기') throw new Error('생성 작업이 필요해요.');
    const zip = buildMakeZip({ subject: '생명과학', run: 1, task, wb, materials: [], lectureTexts: {} });
    expect(Object.keys(zip).some((f) => /^(7장|8장|수업)\//.test(f))).toBe(false);
    expect(zip['학습피드백.md']).toContain(wb.learning!.feedback);
    expect(zip['9장/README.md']).toContain('문제.md');
  });
  it('이미 만든 개념이 있어도 세 쌤 중 하나나 문제가 없으면 빠진 종류만 요청한다', () => {
    const wb = wbOf(); wb.results['9장'] = { ...files }; delete wb.results['9장']['설명_야야쌤.md'];
    expect(nextTask({ wb, materials: [], lectures: [] })).toMatchObject({ chapters: ['9장'], parts: { '9장': ['설명', '문제'] } });
  });
  it('선택하지 않은 장·종류의 결과를 거부하고 작업 번호와 과목도 확인한다', () => {
    const wb = wbOf();
    const input = { run: 1, subject: '생명과학', chapters: ['9장'], lectures: [], processed: wb.processed, madeConcepts: {}, parts: { '9장': ['문제' as const] }, existing: { '9장': made } };
    const job = JSON.stringify({ 작업: '만들기', 번호: 1, 과목: '생명과학' });
    expect(checkMake({ ...input, texts: { '작업.json': job, '7장/개념.md': skeleton } }).rejected).toContain('범위 밖');
    expect(checkMake({ ...input, texts: { '작업.json': job, '9장/개념.md': skeleton } }).rejected).toContain('범위 밖');
    expect(checkMake({ ...input, subject: '다른 과목', texts: { '작업.json': job } }).rejected).toContain('다른 과목');
    const result = checkMake({ ...input, texts: { '작업.json': job, '9장/문제.md': quizzes } });
    expect(result.chapters[0]?.missing).toEqual([]);
    expect(result.chapters[0]?.report?.errors).toEqual([]);
    expect(result.chapters[0]?.files['개념.md']).toBe(skeleton);
  });
  it('기억한 피드백은 다시 읽어도 남고 검사 오류를 다음 ZIP에 넣는다', () => {
    const wb = wbOf(); wb.runs.push({ n: 1, at: '', kind: '만들기', ai: 'Gemini', chapters: ['9장'], guides: '', plan: '', review: ['a01의 5지 문제가 빠졌어요'] });
    const restored = readWorkbench(JSON.parse(JSON.stringify(wb)) as Record<string, unknown>);
    expect(restored.learning).toEqual(wb.learning);
    const task = nextTask({ wb: restored, materials: [], lectures: [] });
    if (task?.kind !== '만들기') throw new Error('작업 없음');
    expect(buildMakeZip({ subject: '생명과학', run: 2, task, wb: restored, materials: [], lectureTexts: {} })['검사피드백.md']).toContain('5지');
  });
  it('선택한 장의 교재 쪽만 가공한다', () => {
    const wb = wbOf(); wb.processed.materials.book = { materialId: 'book', short: '교재', pageOffset: 8 }; wb.processed.chapters['9장']!.ranges = { 교재: { from: 176, through: 190 } };
    const t = nextTask({ wb, materials: [{ id: 'book', subjectId: 's', name: '교재.pdf', kind: 'textbook', pageCount: 522, createdAt: '' }], lectures: [], only: ['9장'] });
    expect(t).toMatchObject({ kind: '가공', asks: [{ materialId: 'book', pdfPages: Array.from({ length: 15 }, (_, i) => 184 + i) }] });
  });
  it('기본 뼈대부터 나누어 고칠 때 아직 요청하지 않은 설명·문제 때문에 막지 않는다', () => {
    const wb = wbOf();
    const result = checkMake({ run: 1, chapters: ['9장'], lectures: [], processed: wb.processed, madeConcepts: {}, parts: { '9장': ['개념'] }, texts: { '작업.json': JSON.stringify({ 작업: '만들기', 번호: 1 }), '9장/개념.md': skeleton } });
    expect(result.chapters[0]?.missing).toEqual([]);
    expect(result.chapters[0]?.report?.errors).toEqual([]);
  });
  it('목록 속 시험 제외에도 근거를 요구하고 코드 예시는 검사에서 제외한다', () => {
    const check = (body: string) => checkMake({ run: 1, chapters: ['9장'], lectures: [], processed: wbOf().processed, madeConcepts: {}, parts: { '9장': ['개념'] }, texts: { '작업.json': JSON.stringify({ 작업: '만들기', 번호: 1 }), '9장/개념.md': skeleton + body } });
    expect(check('- **[시험 제외]** 배열').chapters[0]?.report?.errors.some((e) => e.message.includes('근거'))).toBe(true);
    expect(check('```text\n- **[시험 제외]** 표시 예시\n```').chapters[0]?.report?.errors).toEqual([]);
  });
});

it('기존 사이트 내용을 복구하고, 개선 반영 후에도 항목·메모·풀이 ID를 유지한다', async () => {
  const port = createMockPort({ seed: false, store: memoryStore() });
  const subject = await port.createSubject({ name: '회귀 확인', schedule: [] });
  const parsed = readResult({ skeleton, pets: { ttak: files['설명_딱쌤.md'], dajeong: files['설명_다정쌤.md'], yaya: files['설명_야야쌤.md'] }, quizzes }, cfg).parsed;
  const initial = buildPlan(parsed, { subjectId: subject.id, materialIds: {}, afterPosition: null, now: '2026-11-22T00:00:00Z', requestId: 'seed' });
  await port.applyPlan(initial);
  let snap = await port.getSnapshot(subject.id);
  const concept = snap.blocks.find((b) => b.kind === 'concept')!;
  const note = await port.addNote({ subjectId: subject.id, nodeId: concept.nodeId, markdown: '내 메모', anchor: { blockId: concept.id, quote: '핵심', occurrence: 0 } });
  const q = snap.quizzes[0]!;
  const attempt = await port.addAttempt({ quizId: q.id, solveId: 'solve', selectedChoice: 0, isCorrect: true, peeked: false, contentHash: q.contentHash });
  snap = await port.getSnapshot(subject.id);
  const wb = recoverPublished({ processed: emptyProcessed(), results: {}, applied: {}, runs: [], learning: { ...defaultLearningPlan(), pending: { '9장': ['설명'] } } }, snap);
  expect(Object.keys(wb.applied['9장']!.keys!).length).toBe(1);
  const existing = wb.results['9장']!;
  const texts = { '작업.json': JSON.stringify({ 작업: '만들기', 번호: 2 }), ...Object.fromEntries(['딱쌤', '다정쌤', '야야쌤'].map((s) => [`9장/설명_${s}.md`, `${existing[`설명_${s}.md`]}\n${s}만의 새 보충.`])) };
  const check = checkMake({ run: 2, chapters: ['9장'], lectures: [], processed: wb.processed, madeConcepts: {}, parts: { '9장': ['설명'] }, existing: wb.results, texts });
  expect(check.chapters[0]?.report?.errors).toEqual([]);
  const after = await applyMake(port, subject.id, wb, check, [], []);
  const end = await port.getSnapshot(subject.id);
  expect(end.blocks.map((b) => b.id).sort()).toEqual(snap.blocks.map((b) => b.id).sort());
  expect(end.quizzes.map((x) => x.id)).toEqual(snap.quizzes.map((x) => x.id));
  expect(end.attempts.some((a) => a.id === attempt.id)).toBe(true);
  expect((await port.listNotes(subject.id)).some((n) => n.id === note.id)).toBe(true);
  expect(after.wb.learning!.pending).toEqual({});
  const changedQuizzes = after.wb.results['9장']!['문제.md']!.replace(/기준은/g, '새 기준은');
  const quizCheck = checkMake({ run: 3, chapters: ['9장'], lectures: [], processed: after.wb.processed, madeConcepts: {}, parts: { '9장': ['문제'] }, existing: after.wb.results, texts: { '작업.json': JSON.stringify({ 작업: '만들기', 번호: 3 }), '9장/문제.md': changedQuizzes } });
  expect(quizCheck.chapters[0]?.report?.errors).toEqual([]);
  await applyMake(port, subject.id, after.wb, quizCheck, [], []);
  const final = await port.getSnapshot(subject.id);
  expect(final.quizzes.find((quiz) => quiz.id === q.id)?.retired).toBe(true);
  expect(final.attempts.some((a) => a.id === attempt.id)).toBe(true);
  expect(final.quizzes.filter((quiz) => !quiz.retired)).toHaveLength(3);
  expect(final.blocks.map((b) => b.id).sort()).toEqual(end.blocks.map((b) => b.id).sort());
});

it('번호 없는 새 프로젝트 장을 기존 목차 뒤에 추가한다', async () => {
  const port = createMockPort({ seed: false, store: memoryStore() });
  const subject = await port.createSubject({ name: '목차 순서 확인', schedule: [] });
  const material = await port.createMaterial({ subjectId: subject.id, name: '강의 안내', kind: 'other', pageCount: 1 });
  const initial = buildPlan(readResult({ skeleton }, cfg).parsed, { subjectId: subject.id, materialIds: {}, afterPosition: null, now: '2026-11-23T00:00:00Z', requestId: 'seed' });
  await port.applyPlan(initial);
  const wb: Workbench = { processed: { ...emptyProcessed(), chapters: { 프로젝트: { key: '프로젝트', title: '프로젝트 안내', make: true, ranges: {}, lectures: [] } } }, applied: {}, results: {}, runs: [] };
  const texts = { '작업.json': JSON.stringify({ 작업: '만들기', 번호: 1 }), ...Object.fromEntries(Object.entries(made).map(([name, text]) => [`프로젝트/${name}`, name === '개념.md' ? text.replace('9장 유전', '프로젝트 안내') : text])) };
  const check = checkMake({ run: 1, chapters: ['프로젝트'], lectures: [], processed: wb.processed, madeConcepts: {}, texts });
  expect(check.chapters[0]?.report?.errors).toEqual([]);
  await applyMake(port, subject.id, wb, check, [material], []);
  const roots = (await port.getSnapshot(subject.id)).nodes.filter((n) => !n.parentId).sort((a, b) => a.position.localeCompare(b.position));
  expect(roots.map((n) => n.label)).toEqual(['9장 유전', '프로젝트 안내']);
  expect(roots[0]!.position).not.toBe(roots[1]!.position);
});
