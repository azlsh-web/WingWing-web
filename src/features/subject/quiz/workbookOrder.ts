/** 📒 문제집 목록 순서와 필터 패널(문제집 → 유형 → 상태) 거르기 */
import { ancestorsOf, noteFilters, quizBlockIds, workbookQuizzes } from '../../../core';
import type { Id, Quiz, QuizAttempt, QuizFormat, SubjectSnapshot, TreeNode, TreeNodeRow } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { RAIL_FORMATS, type RailFormat } from '../railFormat';
import { byCreation, WEB_ASSIGNMENT_BOOK, type Book, type QuizBooks } from './books';

/** 필터에서 고르는 유형 — 사람이 만들 수 있는 OX · 3지 · 5지만 (단답은 만든 적이 없다, 사용자 2026-12-01) */
export const WORKBOOK_FORMATS = RAIL_FORMATS;
const FORMAT_ORDER: readonly QuizFormat[] = [...RAIL_FORMATS, 'short'];
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 범위의 문제를 목차 순서로: 단원 순서 → 묻는 항목의 본문 순서 → 올린 순서 → 유형 (한 번에 올린 문제는 생성 시각이 같아 서버 순서가 섞인다).
 * 어떤 문제를 세는지는 홈 숫자와 같은 정의(core workbookQuizzes: 내린 문제 · 단답 빼고) */
export function workbookOrder(snap: SubjectSnapshot, units: TreeNode[], formats?: readonly QuizFormat[]): Quiz[] {
  const unitRank = new Map(units.map((u, i) => [u.id, i]));
  const blockPos = new Map(snap.blocks.map((b) => [b.id, b.position]));
  const posOf = (q: Quiz) => blockPos.get(q.blockIds?.[0] ?? '') ?? '￿';
  return workbookQuizzes(snap.quizzes).filter((q) => unitRank.has(q.nodeId) && (!formats || formats.includes(q.format)))
    .sort((a, b) => unitRank.get(a.nodeId)! - unitRank.get(b.nodeId)! || cmp(posOf(a), posOf(b)) || cmp(a.createdAt, b.createdAt) || FORMAT_ORDER.indexOf(a.format) - FORMAT_ORDER.indexOf(b.format));
}

/** 상태: 안 푼 · O · △ · X 는 마지막 결과로 나뉘고(넷을 다 고르면 전체), ★는 따로 겹친다 */
export const WORKBOOK_RESULTS = ['unsolved', 'o', 'peek', 'wrong', 'bookmarked'] as const;
export type WorkbookResult = typeof WORKBOOK_RESULTS[number];

/** 여러 개 고르기 — 아무것도 안 고른 것도 된다(그러면 문제가 안 나온다, 사용자 2026-11-30) */
export function toggleWorkbookFilter<T>(options: readonly T[], selected: readonly T[], option: T): T[] {
  const active = selected.includes(option);
  return options.filter((value) => value === option ? !active : selected.includes(value));
}

/** 필터 패널에서 고른 값 — 문제집 → 유형 → 상태. 처음엔 셋 다 비어 있다. 계정에 과목마다 기억한다 */
export type WorkbookPick = { books: readonly string[]; formats: readonly RailFormat[]; results: readonly WorkbookResult[] };
export const EMPTY_PICK: WorkbookPick = { books: [], formats: [], results: [] };
export type WorkbookBook = { id: string; label: string };
export type WorkbookView = {
  /** 세 단계를 모두 적용한 문제 (목차 순서 그대로) */
  shown: Quiz[];
  /** 범위 안 문제집 (처음 만든 순서) */
  books: WorkbookBook[];
  /** 버튼 숫자는 앞 단계까지 거른 기준: 문제집은 범위 전체, 유형은 고른 문제집 안, 상태는 고른 문제집·유형 안 */
  bookCount: Record<string, number>;
  formatCount: Record<RailFormat, number>;
  hasFourChoices: boolean;
  resultCount: Record<WorkbookResult, number>;
  /** 단계마다 남은 문제 수: 문제집까지 · 유형까지 · 상태까지(= 풀 문제) */
  left: { books: number; formats: number; results: number };
  /** 빠른 선택 [틀린 것만] · [★만]: 모든 문제집 · 유형에서 센 수 */
  quick: Record<QuickResult, number>;
};

/** 빠른 선택 — 칩을 여러 번 끄고 켜지 않아도 한 번에 고른다 (사용자 2026-12-13) */
export const QUICK_RESULTS = ['wrong', 'bookmarked'] as const;
export type QuickResult = typeof QUICK_RESULTS[number];

/** [틀린 것만] · [★만]: 모든 문제집 · 모든 유형에서 그 상태만 */
export function quickWorkbookPick(view: Pick<WorkbookView, 'books'>, result: QuickResult): WorkbookPick {
  return { books: view.books.map((b) => b.id), formats: [...WORKBOOK_FORMATS], results: [result] };
}

/** 지금 고른 값이 그 빠른 선택과 같은가 (버튼을 눌린 모양으로) */
export function isQuickWorkbookPick(view: Pick<WorkbookView, 'books'>, pick: WorkbookPick, result: QuickResult): boolean {
  const quick = quickWorkbookPick(view, result);
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
  return same(pick.books, quick.books) && same(pick.formats, quick.formats) && same(pick.results, quick.results);
}

/** 범위 안 문제를 필터로 거른 결과 — 왼쪽 줄 숫자 · 필터 패널 · 목록이 같은 값을 쓴다. all = 거르기 전 범위 안 문제(번호를 매길 때 쓴다) */
export function workbookViewOf(snap: SubjectSnapshot, units: Unit[], books: QuizBooks, pick: WorkbookPick, retained?: ReadonlySet<Id>): WorkbookView & { scoped: number; all: Quiz[] } {
  const ordered = workbookOrder(snap, units.map(({ node }) => node));
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  return { ...workbookView(ordered, snap.attempts, starred, books, pick, retained), scoped: ordered.length, all: ordered };
}

export type WorkbookEntry = { quiz: Quiz; number: number; blockId?: Id };
export type WorkbookGroup = { itemId?: Id; topic?: string; entries: WorkbookEntry[] };

/**
 * 목록에 그리는 순서: 단원 → 묻는 항목(본문 순서, 항목 위 소제목과 함께) → 항목에 안 이어진 문제(옛 문제 · 단원 전체를 묻는 문제)는 단원 끝.
 * 번호는 numbers(범위 안 전체로 매긴 번호)를 쓴다 — 필터로 몇 문제만 보여도 원래 번호 그대로 (사용자 2026-12-13). 없으면 보이는 것끼리 1부터
 */
export function workbookGroups(units: Unit[], quizzes: Quiz[], numbers?: ReadonlyMap<Id, number>): Map<Id, WorkbookGroup[]> {
  const byUnit = new Map<Id, Quiz[]>();
  for (const quiz of quizzes) {
    const list = byUnit.get(quiz.nodeId) ?? [];
    if (!list.length) byUnit.set(quiz.nodeId, list);
    list.push(quiz);
  }
  const result = new Map<Id, WorkbookGroup[]>();
  let number = 0;
  const entry = (quiz: Quiz, blockId?: Id): WorkbookEntry => ({ quiz, number: numbers?.get(quiz.id) ?? ++number, ...(blockId ? { blockId } : {}) });
  for (const { node, blocks: { items } } of units) {
    const conceptBlocks = items.map(({ block }) => block);
    const itemIds = new Set(conceptBlocks.map((block) => block.id));
    const byItem = new Map<Id | undefined, Quiz[]>();
    for (const quiz of byUnit.get(node.id) ?? []) {
      const itemId = quizBlockIds(quiz, conceptBlocks).find((id) => itemIds.has(id));
      const list = byItem.get(itemId) ?? [];
      if (!list.length) byItem.set(itemId, list);
      list.push(quiz);
    }
    const groups: WorkbookGroup[] = [];
    let topic: string | undefined;
    for (const { block } of items) {
      topic = block.note?.group ?? topic;
      const linked = byItem.get(block.id);
      if (!linked?.length) continue;
      groups.push({ itemId: block.id, topic, entries: linked.map((quiz) => entry(quiz, block.id)) });
      topic = undefined;
    }
    // 옛 문제와 단원 전체를 묻는 문제도 해당 단원에서 한 번씩 보여 준다.
    const loose = byItem.get(undefined);
    if (loose?.length) groups.push({ entries: loose.map((quiz) => entry(quiz)) });
    result.set(node.id, groups);
  }
  return result;
}

/** 범위 안 문제의 번호 (목록에 그리는 순서로 1부터) */
export function workbookNumbers(units: Unit[], quizzes: Quiz[]): Map<Id, number> {
  const out = new Map<Id, number>();
  for (const groups of workbookGroups(units, quizzes).values()) for (const { entries } of groups) for (const { quiz, number } of entries) out.set(quiz.id, number);
  return out;
}

/** 목록에서 맨 처음 그려지는 문제 — [N문제 풀기]가 그 문제로 간다. fromUnitId(양옆에서 읽던 단원)가 있으면 그 단원부터 찾고, 뒤에 없으면 맨 앞 */
export function firstWorkbookQuiz(units: Unit[], quizzes: Quiz[], fromUnitId?: Id | null): Quiz | undefined {
  const groups = workbookGroups(units, quizzes);
  const from = Math.max(0, units.findIndex(({ node }) => node.id === fromUnitId));
  for (const { node } of [...units.slice(from), ...units.slice(0, from)]) {
    const first = groups.get(node.id)?.[0]?.entries[0]?.quiz;
    if (first) return first;
  }
  return undefined;
}

/** 방금 만든 문제가 지금 필터에 걸리지 않으면 필터를 넓힌다 — 그 문제집 · 유형 · 안 푼 상태를 더한다 (고른 다른 값은 그대로) */
export function revealInPick(pick: WorkbookPick, books: QuizBooks, made: readonly Quiz[]): WorkbookPick {
  const add = <T,>(list: readonly T[], more: readonly T[]) => [...list, ...more.filter((x, i) => !list.includes(x) && more.indexOf(x) === i)];
  const bookIds = made.flatMap((q) => { const id = books.byQuiz.get(q.id); return id ? [id] : []; });
  const formats = made.flatMap((q) => (WORKBOOK_FORMATS as readonly QuizFormat[]).includes(q.format) ? [q.format as RailFormat] : []);
  return { books: add(pick.books, bookIds), formats: add(pick.formats, formats), results: add(pick.results, ['unsolved'] as const) };
}

/** 저장된 값(계정 · 브라우저) → 고른 값. 모르는 값은 버린다 */
export function toWorkbookPick(raw: unknown): WorkbookPick | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  const list = <T extends string>(x: unknown, ok?: readonly T[]): T[] =>
    Array.isArray(x) ? x.filter((s): s is T => typeof s === 'string' && (!ok || ok.includes(s as T))) : [];
  const books = [...new Set(list<string>(v.books).map((id) => id === 'past-exam:web-assignment' ? WEB_ASSIGNMENT_BOOK : id))];
  return { books, formats: list<RailFormat>(v.formats, WORKBOOK_FORMATS), results: list<WorkbookResult>(v.results, WORKBOOK_RESULTS) };
}

/** 범위 안 문제(workbookOrder)를 문제집 → 유형 → 상태 순서로 거르고, 단계마다 몇 문제인지 센다. retained = 방금 답해서 상태가 바뀌어도 그대로 둘 문제 */
export function workbookView(scoped: Quiz[], attempts: QuizAttempt[], starred: ReadonlySet<Id>, books: QuizBooks, pick: WorkbookPick, retained?: ReadonlySet<Id>): WorkbookView {
  const buckets = noteFilters(scoped, attempts, starred);
  const ids = (list: Quiz[]) => new Set(list.map((q) => q.id));
  const sets = { unsolved: ids(buckets.unsolved), wrong: ids(buckets.wrong), peek: ids(buckets.peek), bookmarked: ids(buckets.bookmarked) };
  const inResult = (q: Quiz, r: WorkbookResult) => r === 'o'
    ? !sets.unsolved.has(q.id) && !sets.wrong.has(q.id) && !sets.peek.has(q.id)
    : sets[r].has(q.id);
  const bookOf = (q: Quiz) => books.byQuiz.get(q.id) ?? '';

  const bookIds: string[] = [];
  for (const q of [...scoped].sort(byCreation)) { const id = bookOf(q); if (id && !bookIds.includes(id)) bookIds.push(id); }
  const list: WorkbookBook[] = bookIds.map((id) => ({ id, label: books.labels.get(id as Book)?.label ?? id }));

  const isBook = (q: Quiz) => pick.books.includes(bookOf(q));
  const isFormat = (q: Quiz) => (pick.formats as readonly QuizFormat[]).includes(q.format);
  const isResult = (q: Quiz) => pick.results.some((r) => inResult(q, r));
  const afterBooks = scoped.filter(isBook);
  const afterFormats = afterBooks.filter(isFormat);
  const count = <K extends string>(keys: readonly K[], from: Quiz[], match: (q: Quiz, k: K) => boolean) =>
    Object.fromEntries(keys.map((k) => [k, from.filter((q) => match(q, k)).length])) as Record<K, number>;
  return {
    shown: afterFormats.filter((q) => isResult(q) || retained?.has(q.id)),
    books: list,
    bookCount: count(bookIds, scoped, (q, id) => bookOf(q) === id),
    formatCount: count(WORKBOOK_FORMATS, afterBooks, (q, f) => q.format === f),
    hasFourChoices: afterBooks.some((q) => q.format === 'mc5' && q.choices.length === 4),
    resultCount: count(WORKBOOK_RESULTS, afterFormats, inResult),
    left: { books: afterBooks.length, formats: afterFormats.length, results: afterFormats.filter(isResult).length },
    quick: count(QUICK_RESULTS, scoped.filter((q) => (WORKBOOK_FORMATS as readonly QuizFormat[]).includes(q.format)), inResult),
  };
}

/** ☰ 목차에서 고른 단원 · 장이 문제집에 안 그려졌으면(보여 줄 문제가 없음) 그 뒤 첫 보이는 단원으로, 뒤에 없으면 앞쪽 마지막 단원으로.
 * 그대로 두면 눌러도 아무 일이 없어 고장처럼 보이고, "여기부터 풀기"라는 뜻은 뒤 단원이 가장 가깝다 */
export function workbookJumpTarget(nodes: TreeNodeRow[], units: Unit[], shown: ReadonlySet<Id>, target: Id): Id {
  const under = ({ node }: Unit) => node.id === target || ancestorsOf(nodes, node.id).some((n) => n.id === target);
  const visible = ({ node }: Unit) => shown.has(node.id);
  if (units.some((u) => visible(u) && under(u))) return target;
  const at = units.findIndex(under);
  if (at < 0) return target;
  const next = units.slice(at).find(visible) ?? units.slice(0, at).reverse().find(visible);
  return next?.node.id ?? target;
}
