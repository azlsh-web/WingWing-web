import { describe, expect, it } from 'vitest';
import type { Quiz } from '../../../types/schema';
import { buildQuizBooks } from './books';
import { toggleWorkbookBook, workbookView, type WorkbookPick } from './workbookOrder';

function quiz(id: string, format: Quiz['format'], authorId?: string): Quiz {
  return {
    id, subjectId: 'subject', nodeId: 'unit', coveredNodeIds: ['unit'], blockIds: [id], authorId,
    question: id, format, source: 'ai', choices: [], answerIndex: 0, retired: false,
    contentHash: id, createdAt: '2026-11-01T00:00:00Z',
  };
}

const all = [quiz('o1', 'ox'), quiz('o2', 'ox', 'a'), quiz('m1', 'mc3'), quiz('m2', 'mc5', 'a')];
const books = buildQuizBooks(all, [{ id: 'a', nickname: '다온' }]);
const starred = new Set(['o1']);
const pick = (over: Partial<WorkbookPick> = {}): WorkbookPick => ({ formats: ['ox', 'mc3', 'mc5'], offBooks: [], results: ['unsolved', 'bookmarked', 'wrong'], ...over });

describe('오답노트 맨 위 세 줄', () => {
  it('버튼 숫자는 자기 줄만 빼고 나머지 두 줄을 적용해 센다', () => {
    const view = workbookView(all, [], starred, books, pick({ formats: ['ox'], results: ['bookmarked'] }));
    expect(view.shown.map((q) => q.id)).toEqual(['o1']);
    // 꺼진 3지도 상태 ★를 적용하면 0개
    expect(view.formatCount).toEqual({ ox: 1, mc3: 0, mc5: 0, short: 0 });
    // 상태 숫자는 유형 OX만 적용 (★ 1, 안 푼 2)
    expect(view.resultCount).toEqual({ unsolved: 2, bookmarked: 1, wrong: 0 });
    expect(view.books.map((b) => b.label)).toEqual(['WingWing I', '다온 I']);
  });

  it('문제집을 끄면 빠지고, 마지막 하나는 끌 수 없다', () => {
    const first = workbookView(all, [], starred, books, pick());
    const wingwing = first.books[0]!.id;
    const off = toggleWorkbookBook(first.books, [], wingwing);
    const view = workbookView(all, [], starred, books, pick({ offBooks: off }));
    expect(view.shown.map((q) => q.id)).toEqual(['o2', 'm2']);
    expect(view.bookCount[wingwing]).toBe(2);
    expect(toggleWorkbookBook(view.books, off, view.books[1]!.id)).toEqual(off);
  });

  it('유형을 바꿔 보이는 문제집이 다 꺼졌으면 다 켠 것으로 본다', () => {
    const ids = workbookView(all, [], starred, books, pick()).books.map((b) => b.id);
    const view = workbookView(all, [], starred, books, pick({ offBooks: ids }));
    expect(view.shown).toHaveLength(4);
    expect(view.books.every((b) => b.on)).toBe(true);
  });
});
