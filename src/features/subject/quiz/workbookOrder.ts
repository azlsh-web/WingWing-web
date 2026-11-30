/** 📒 오답노트 목록 순서 — 목록(Workbook)과 범위 판의 문제 수(NotesPick)가 같이 쓴다 */
import { noteFilters, type NoteFilter } from '../../../core';
import type { Id, Quiz, QuizAttempt, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { RAIL_FORMATS, type RailFormat } from '../railFormat';
import { byCreation, type Book, type QuizBooks } from './books';

const FORMAT_RANK: QuizFormat[] = ['ox', 'mc3', 'mc5', 'short'];
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 범위의 문제를 목차 순서로: 단원 순서 → 묻는 항목의 본문 순서 → 올린 순서 → 유형 (한 번에 올린 문제는 생성 시각이 같아 서버 순서가 섞인다) */
export function workbookOrder(snap: SubjectSnapshot, units: TreeNode[], formats?: readonly QuizFormat[]): Quiz[] {
  const unitRank = new Map(units.map((u, i) => [u.id, i]));
  const blockPos = new Map(snap.blocks.map((b) => [b.id, b.position]));
  const posOf = (q: Quiz) => blockPos.get(q.blockIds?.[0] ?? '') ?? '￿';
  return snap.quizzes.filter((q) => !q.retired && unitRank.has(q.nodeId) && (!formats || formats.includes(q.format)))
    .sort((a, b) => unitRank.get(a.nodeId)! - unitRank.get(b.nodeId)! || cmp(posOf(a), posOf(b)) || cmp(a.createdAt, b.createdAt) || FORMAT_RANK.indexOf(a.format) - FORMAT_RANK.indexOf(b.format));
}

export const WORKBOOK_RESULTS = ['unsolved', 'bookmarked', 'wrong'] as const satisfies readonly NoteFilter[];
export type WorkbookResult = typeof WORKBOOK_RESULTS[number];

export function toggleWorkbookFilter<T>(options: readonly T[], selected: T[], option: T): T[] {
  const active = selected.includes(option);
  if (active && selected.length === 1) return selected;
  return options.filter((value) => value === option ? !active : selected.includes(value));
}

/** 오답노트 맨 위 세 줄(유형 · 문제집 · 상태)에서 고른 값. 문제집은 끈 것만 적는다 — 새 문제집은 켜진 채로 나온다 */
export type WorkbookPick = { formats: readonly RailFormat[]; offBooks: readonly string[]; results: readonly WorkbookResult[] };
export type WorkbookBook = { id: string; label: string; on: boolean };
export type WorkbookView = {
  /** 세 줄을 모두 적용한 문제 (목차 순서 그대로) */
  shown: Quiz[];
  /** 고른 유형에 문제가 있는 문제집 (처음 만든 순서) */
  books: WorkbookBook[];
  /** 버튼 숫자: 자기 줄만 빼고 나머지 두 줄을 적용해 센다 */
  formatCount: Record<RailFormat, number>;
  bookCount: Record<string, number>;
  resultCount: Record<WorkbookResult, number>;
};

/** 범위 안 문제(workbookOrder, 유형 거르기 전)를 유형 · 문제집 · 상태로 거르고, 버튼마다 몇 문제인지 센다. */
export function workbookView(scoped: Quiz[], attempts: QuizAttempt[], starred: ReadonlySet<Id>, books: QuizBooks, pick: WorkbookPick): WorkbookView {
  const rail = scoped.filter((q): q is Quiz & { format: RailFormat } => (RAIL_FORMATS as readonly QuizFormat[]).includes(q.format));
  const buckets = noteFilters(rail, attempts, starred);
  const inResult = Object.fromEntries(WORKBOOK_RESULTS.map((r) => [r, new Set(buckets[r].map((q) => q.id))])) as Record<WorkbookResult, Set<Id>>;
  const bookOf = (q: Quiz) => books.byQuiz.get(q.id) ?? '';
  const isFormat = (q: Quiz) => (pick.formats as readonly QuizFormat[]).includes(q.format);
  const isResult = (q: Quiz) => pick.results.some((r) => inResult[r].has(q.id));

  const ids: string[] = [];
  for (const q of rail.filter(isFormat).sort(byCreation)) { const id = bookOf(q); if (id && !ids.includes(id)) ids.push(id); }
  // 보이는 문제집을 다 껐으면(유형을 바꿔서 그렇게 됐을 때) 다 켠 것으로 본다 — 빈 목록이 되지 않게
  const off = new Set(ids.every((id) => pick.offBooks.includes(id)) ? [] : pick.offBooks);
  const isBook = (q: Quiz) => !off.has(bookOf(q));
  const list: WorkbookBook[] = ids.map((id) => ({ id, label: books.labels.get(id as Book)?.label ?? id, on: !off.has(id) }));

  const count = <K extends string>(keys: readonly K[], match: (q: Quiz, k: K) => boolean) =>
    Object.fromEntries(keys.map((k) => [k, rail.filter((q) => match(q, k)).length])) as Record<K, number>;
  return {
    shown: rail.filter((q) => isFormat(q) && isBook(q) && isResult(q)),
    books: list,
    formatCount: count(RAIL_FORMATS, (q, f) => q.format === f && isBook(q) && isResult(q)),
    bookCount: count(ids, (q, id) => bookOf(q) === id && isFormat(q) && isResult(q)),
    resultCount: count(WORKBOOK_RESULTS, (q, r) => inResult[r].has(q.id) && isFormat(q) && isBook(q)),
  };
}

/** 문제집 켜고 끄기 — 보이는 것 중 마지막 하나는 끄지 않는다 */
export function toggleWorkbookBook(books: readonly WorkbookBook[], offBooks: readonly string[], id: string): string[] {
  const book = books.find((b) => b.id === id);
  if (!book) return [...offBooks];
  if (book.on && books.filter((b) => b.on).length === 1) return [...offBooks];
  return book.on ? [...offBooks, id] : offBooks.filter((x) => x !== id);
}
