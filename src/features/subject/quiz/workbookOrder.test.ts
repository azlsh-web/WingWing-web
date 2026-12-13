import { describe, expect, it } from 'vitest';
import type { Quiz, QuizAttempt, TreeNodeRow } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { buildQuizBooks } from './books';
import { EMPTY_PICK, toggleWorkbookFilter, toWorkbookPick, WORKBOOK_RESULTS, workbookJumpTarget, workbookView, type WorkbookPick } from './workbookOrder';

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
    expect(view.books.map((b) => b.label)).toEqual(['WingWing I', '다온 I']);
    // 문제집 숫자는 범위 전체에서 센다
    expect(view.bookCount).toEqual({ [wingwing!]: 2, [daon!]: 2 });
  });

  it('버튼 숫자는 앞 단계까지 거른 기준으로 센다', () => {
    const view = workbookView(all, [attempt('m1', true)], starred, books, { books: [wingwing!], formats: ['ox'], results: ['bookmarked'] });
    expect(view.shown.map((q) => q.id)).toEqual(['o1']);
    // 유형은 WingWing I 안에서 (OX 1 · 3지 1)
    expect(view.formatCount).toEqual({ ox: 1, mc3: 1, mc5: 0 });
    // 상태는 WingWing I · OX 안에서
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
