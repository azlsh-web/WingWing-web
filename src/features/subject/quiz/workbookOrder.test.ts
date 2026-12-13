import { describe, expect, it } from 'vitest';
import { buildTree, currentExam, examScopeTree, quizTally, unitsInScope, withExamQuizzes, WORKBOOK_QUIZ_FORMATS } from '../../../core';
import { createMockPort, memoryStore } from '../../../data/mock/mockPort';
import { SEED_SUBJECT_ID } from '../../../data/mock/seed';
import type { Quiz, QuizAttempt, TreeNodeRow } from '../../../types/schema';
import { unitsWithContent, type Unit } from '../notes/content';
import { buildQuizBooks } from './books';
import { EMPTY_PICK, firstWorkbookQuiz, isQuickWorkbookPick, quickWorkbookPick, revealInPick, toggleWorkbookFilter, toWorkbookPick, WORKBOOK_FORMATS, WORKBOOK_RESULTS, workbookGroups, workbookJumpTarget, workbookNumbers, workbookView, workbookViewOf, type WorkbookPick } from './workbookOrder';

function quiz(id: string, format: Quiz['format'], authorId?: string): Quiz {
  return {
    id, subjectId: 'subject', nodeId: 'unit', coveredNodeIds: ['unit'], blockIds: [id], authorId,
    question: id, format, source: 'ai', choices: [], answerIndex: 0, retired: false,
    contentHash: id, createdAt: '2026-11-01T00:00:00Z',
  };
}
function attempt(quizId: string, correct: boolean): QuizAttempt {
  return { id: 'a-' + quizId, quizId, userId: 'me', solveId: 's-' + quizId, contentHash: quizId, selectedChoice: 0, isCorrect: correct, peeked: false, at: '2026-11-02T00:00:00Z' };
}

const all = [quiz('o1', 'ox'), quiz('o2', 'ox', 'a'), quiz('m1', 'mc3'), quiz('m2', 'mc5', 'a')];
const books = buildQuizBooks(all, [{ id: 'a', nickname: '다온' }]);
const [wingwing, daon] = [...books.labels.keys()];
const starred = new Set(['o1']);
const every: WorkbookPick = { books: [wingwing!, daon!], formats: ['ox', 'mc3', 'mc5'], results: [...WORKBOOK_RESULTS] };

describe('문제집 필터 (문제집 → 유형 → 상태)', () => {
  it('처음엔 아무것도 안 골라서 문제가 안 나온다', () => {
    const view = workbookView(all, [], starred, books, EMPTY_PICK);
    expect(view.shown).toEqual([]);
    expect(view.books.map((b) => b.label)).toEqual(['WingWing', '다온']);
    // 문제집 숫자는 범위 전체에서 센다
    expect(view.bookCount).toEqual({ [wingwing!]: 2, [daon!]: 2 });
  });

  it('버튼 숫자는 앞 단계까지 거른 기준으로 센다', () => {
    const view = workbookView(all, [attempt('m1', true)], starred, books, { books: [wingwing!], formats: ['ox'], results: ['bookmarked'] });
    expect(view.shown.map((q) => q.id)).toEqual(['o1']);
    // 유형은 WingWing 안에서 (OX 1 · 3지 1)
    expect(view.formatCount).toEqual({ ox: 1, mc3: 1, mc5: 0 });
    // 상태는 WingWing · OX 안에서
    expect(view.resultCount).toEqual({ unsolved: 1, o: 0, peek: 0, wrong: 0, bookmarked: 1 });
    expect(view.left).toEqual({ books: 2, formats: 1, results: 1 });
  });

  it('안 푼 · O · △ · X 넷을 고르면 전체가 나온다', () => {
    const view = workbookView(all, [attempt('o2', true), attempt('m1', false)], starred, books, { ...every, results: ['unsolved', 'o', 'peek', 'wrong'] });
    expect(view.shown).toHaveLength(4);
    expect(view.resultCount.o).toBe(1);
    expect(view.resultCount.wrong).toBe(1);
  });

  it('마지막 하나도 끌 수 있다', () => {
    expect(toggleWorkbookFilter(['ox', 'mc3'], ['ox'], 'ox')).toEqual([]);
  });

  it('저장된 값에서 모르는 유형·상태는 버린다', () => {
    expect(toWorkbookPick({ books: ['author:wingwing:1', 3], formats: ['ox', 'short', 'essay'], results: ['wrong', 'all'] }))
      .toEqual({ books: ['author:wingwing:1'], formats: ['ox'], results: ['wrong'] });
    expect(toWorkbookPick('x')).toBeNull();
  });
});

describe('문제집 목차 이동 (문제가 없는 단원은 그리지 않음)', () => {
  const row = (id: string, parentId: string | null): TreeNodeRow => ({ id, subjectId: 's', parentId, position: id, kind: parentId ? 'unit' : 'chapter', label: id });
  // 1장: u11 u12 / 2장: u21 u22 / 3장: u31
  const nodes = [row('c1', null), row('u11', 'c1'), row('u12', 'c1'), row('c2', null), row('u21', 'c2'), row('u22', 'c2'), row('c3', null), row('u31', 'c3')];
  const units = nodes.filter((n) => n.parentId).map((n) => ({ node: { ...n, children: [] } }) as unknown as Unit);

  it('보이는 단원 · 보이는 단원이 있는 장은 그대로', () => {
    const shown = new Set(['u12', 'u22']);
    expect(workbookJumpTarget(nodes, units, shown, 'u12')).toBe('u12');
    expect(workbookJumpTarget(nodes, units, shown, 'c1')).toBe('c1');
  });
  it('안 보이는 단원 · 장은 그 뒤 첫 보이는 단원으로', () => {
    const shown = new Set(['u12', 'u22']);
    expect(workbookJumpTarget(nodes, units, shown, 'u11')).toBe('u12');
    expect(workbookJumpTarget(nodes, units, shown, 'u21')).toBe('u22');
  });
  it('뒤에 없으면 앞쪽 마지막 보이는 단원으로', () => {
    const shown = new Set(['u12', 'u22']);
    expect(workbookJumpTarget(nodes, units, shown, 'u31')).toBe('u22');
    expect(workbookJumpTarget(nodes, units, shown, 'c3')).toBe('u22');
  });
});

describe('문제 번호 · 첫 문제', () => {
  const unit = (id: string): Unit => ({ node: { id, subjectId: 's', parentId: null, position: id, kind: 'unit', label: id, children: [] }, blocks: { items: [] } } as unknown as Unit);
  const units = [unit('u1'), unit('u2')];
  const q = (id: string, nodeId: string) => ({ ...quiz(id, 'ox'), nodeId, coveredNodeIds: [nodeId] });
  const scoped = [q('a', 'u1'), q('b', 'u1'), q('c', 'u2'), q('d', 'u2')];

  it('필터로 몇 문제만 보여도 범위 안 전체로 매긴 원래 번호를 쓴다', () => {
    const numbers = workbookNumbers(units, scoped);
    const shown = workbookGroups(units, [scoped[1]!, scoped[3]!], numbers);
    expect([...shown.values()].flatMap((groups) => groups.flatMap((g) => g.entries.map((e) => [e.quiz.id, e.number])))).toEqual([['b', 2], ['d', 4]]);
  });

  it('[N문제 풀기]는 목록에서 맨 처음 그려지는 문제로', () => {
    expect(firstWorkbookQuiz(units, [scoped[3]!, scoped[2]!])?.id).toBe('d');
    expect(firstWorkbookQuiz(units, [])).toBeUndefined();
  });

  it('양옆이면 읽던 단원부터 찾고, 그 뒤에 없으면 맨 앞', () => {
    expect(firstWorkbookQuiz(units, scoped, 'u2')?.id).toBe('c');
    expect(firstWorkbookQuiz(units, [scoped[0]!], 'u2')?.id).toBe('a');
    expect(firstWorkbookQuiz(units, scoped, 'nope')?.id).toBe('a');
  });
});

describe('빠른 선택 · 방금 만든 문제 보이기', () => {
  it('[틀린 것만] · [★만]은 모든 문제집 · 유형에서 그 상태만, 숫자도 전체에서 센다', () => {
    const narrow: WorkbookPick = { books: [daon!], formats: ['mc5'], results: ['unsolved'] };
    const view = workbookView(all, [attempt('o1', false), attempt('m1', false)], starred, books, narrow);
    expect(view.quick).toEqual({ wrong: 2, bookmarked: 1 });
    const wrongOnly = quickWorkbookPick(view, 'wrong');
    expect(wrongOnly).toEqual({ books: [wingwing, daon], formats: ['ox', 'mc3', 'mc5'], results: ['wrong'] });
    expect(isQuickWorkbookPick(view, wrongOnly, 'wrong')).toBe(true);
    expect(isQuickWorkbookPick(view, narrow, 'wrong')).toBe(false);
    expect(workbookView(all, [attempt('o1', false), attempt('m1', false)], starred, books, wrongOnly).shown.map((q) => q.id)).toEqual(['o1', 'm1']);
  });

  it('필터에 안 걸리는 새 문제는 그 문제집 · 유형 · 안 푼 상태를 더해 보이게 한다 (고른 값은 그대로)', () => {
    const made = quiz('new', 'mc3', 'me');
    const withMine = buildQuizBooks([...all, made], [{ id: 'a', nickname: '다온' }]);
    const mine = withMine.byQuiz.get('new')!;
    expect(withMine.labels.get(mine)?.label).toBe('익명'); // 닉네임이 없는 작성자
    const pick: WorkbookPick = { books: [wingwing!], formats: ['ox'], results: ['wrong'] };
    const next = revealInPick(pick, withMine, [made]);
    expect(next).toEqual({ books: [wingwing, mine], formats: ['ox', 'mc3'], results: ['wrong', 'unsolved'] });
    expect(workbookView([...all, made], [], new Set(), withMine, next).shown.map((q) => q.id)).toContain('new');
    // 이미 보이면 그대로
    expect(revealInPick(next, withMine, [made])).toEqual(next);
  });
});

describe('샘플 과목: 홈 숫자 · 문제집 칩 · 목록이 같은 정의', () => {
  it('문제집 유형은 core와 같은 목록', () => {
    expect([...WORKBOOK_FORMATS]).toEqual([...WORKBOOK_QUIZ_FORMATS]);
  });

  it('홈 카드 숫자 = 문제집 칩 합 = 목록 수, 홈 "틀린 문제 N개" = X만 고른 목록 수', async () => {
    const port = createMockPort({ store: memoryStore() });
    const raw = await port.getSnapshot(SEED_SUBJECT_ID);
    // 과목 화면(index.tsx)과 같은 순서로: 시험 범위 가지 → 범위 단원 → 범위 안 문제
    const scopeTree = examScopeTree(buildTree(raw.nodes), currentExam(raw.exams)?.scopeNodeIds);
    const snap = withExamQuizzes(raw, new Set(unitsInScope(scopeTree).map((u) => u.id)));
    const units = unitsWithContent(unitsInScope(scopeTree), snap.blocks, snap.revisions);
    const books = buildQuizBooks(snap.quizzes, snap.authors);
    const every = { books: [...books.labels.keys()], formats: [...WORKBOOK_FORMATS], results: [...WORKBOOK_RESULTS] };
    const view = workbookViewOf(snap, units, books, every);
    const stats = (await port.getHomeStats([])).subjects.find((x) => x.subjectId === SEED_SUBJECT_ID)!;
    const home = quizTally(stats.quizzes, stats.attempts);
    expect(home).toMatchObject({ total: 11, wrong: 1 });

    expect(Object.values(view.bookCount).reduce((a, b) => a + b, 0)).toBe(home.total);
    expect(view.shown).toHaveLength(home.total);
    expect(view.left.results).toBe(home.total);
    expect(workbookViewOf(snap, units, books, { ...every, results: ['wrong'] }).shown).toHaveLength(home.wrong);
  });
});
