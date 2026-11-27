/**
 * 문제 패널의 문제집 · 묶음 (설계 지도 F3, 사용자 2026-11-27).
 * 같은 작성자의 개념별 첫 문제끼리 I, 두 번째 문제끼리 II로 묶는다.
 */
import type { QuizBuckets } from '../../../core';
import type { Id, Quiz, SubjectSnapshot } from '../../../types/schema';

type LegacyBook = 'official' | 'friends' | 'mine';
type BookId = `author:${string}:${number}`;
export type Book = LegacyBook | BookId;
export const isBook = (v: unknown): v is Book => v === 'official' || v === 'friends' || v === 'mine'
  || (typeof v === 'string' && /^author:[^:]+:[1-9]\d*$/.test(v));

type BookLabel = { id: BookId; label: string; authorId?: Id };
export type QuizBooks = { labels: Map<Book, BookLabel>; byQuiz: Map<Id, BookId> };

export function byCreation(a: Quiz, b: Quiz): number {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const;
function roman(n: number): string {
  let label = '';
  for (const [value, symbol] of ROMAN) {
    label += symbol.repeat(Math.floor(n / value));
    n %= value;
  }
  return label;
}

export function buildQuizBooks(quizzes: readonly Quiz[], authors: SubjectSnapshot['authors']): QuizBooks {
  const names = new Map(authors?.map((author) => [author.id, author.nickname]));
  const labels: QuizBooks['labels'] = new Map();
  const byQuiz: QuizBooks['byQuiz'] = new Map();
  const rounds = new Map<string, number>();
  for (const quiz of [...quizzes].sort(byCreation)) {
    const author = quiz.authorId ?? 'wingwing';
    // 여러 개념을 함께 묻는 문제는 대표 개념에서 차수를 한 번만 센다.
    const anchor = quiz.blockIds?.[0] ?? quiz.nodeId;
    const counter = `${author}:${quiz.format}:${anchor}`;
    const round = (rounds.get(counter) ?? 0) + 1;
    rounds.set(counter, round);
    if (quiz.retired) continue;
    const id: BookId = `author:${author}:${round}`;
    byQuiz.set(quiz.id, id);
    if (!labels.has(id)) {
      const name = quiz.authorId ? names.get(quiz.authorId)?.trim() || '익명' : 'WingWing';
      labels.set(id, { id, label: `${name} ${roman(round)}`, authorId: quiz.authorId });
    }
  }
  return { labels, byQuiz };
}

/** 화면 순서는 현재 범위에서 묶음의 첫 문제가 만들어진 순서다. */
export function booksInScope(buckets: QuizBuckets, books: QuizBooks): (BookLabel & { count: number })[] {
  const visible = new Map<BookId, BookLabel & { count: number }>();
  for (const quiz of [...buckets.unsolved, ...buckets.wrong, ...buckets.correct].sort(byCreation)) {
    const id = books.byQuiz.get(quiz.id);
    if (!id) continue;
    const found = visible.get(id);
    const label = books.labels.get(id);
    if (found) found.count++;
    else if (label) visible.set(id, { ...label, count: 1 });
  }
  return [...visible.values()];
}

export function resumeBookKey(book: Book | undefined, books: QuizBooks, me: Id | null): LegacyBook | undefined {
  if (book === undefined || book === 'official' || book === 'mine' || book === 'friends') return book;
  const author = books.labels.get(book)?.authorId;
  return !author ? 'official' : author === me ? 'mine' : 'friends';
}

/** 이전에 저장한 선택은 현재 범위에서 해당 작성자의 첫 묶음으로 잇는다. */
export function pickedBook(visible: readonly BookLabel[], value: Book | undefined, me: Id | null): BookId | undefined {
  return visible.find((book) => {
    if (value === 'official') return !book.authorId;
    if (value === 'mine') return book.authorId === me;
    if (value === 'friends') return !!book.authorId && book.authorId !== me;
    return book.id === value;
  })?.id;
}

/** 묶음: 안 푼 · X · ★ · 모두 */
export type Bucket = 'unsolved' | 'wrong' | 'bookmarked' | 'all';
export const BUCKETS: { id: Bucket; label: string }[] = [
  { id: 'unsolved', label: '안 푼' }, { id: 'wrong', label: 'X' }, { id: 'bookmarked', label: '★' }, { id: 'all', label: '모두' },
];
export const isBucket = (v: unknown): v is Bucket => BUCKETS.some((b) => b.id === v);

/** 범위와 유형을 고른 문제에서 선택한 묶음만 가져온다. */
export function bookBuckets(b: QuizBuckets, book: Book, books: QuizBooks): QuizBuckets {
  const keep = (list: Quiz[]) => list.filter((q) => books.byQuiz.get(q.id) === book);
  return { unsolved: keep(b.unsolved), wrong: keep(b.wrong), correct: keep(b.correct), bookmarked: keep(b.bookmarked) };
}

/** 묶음의 문제 수 — '모두'는 안 푼 + 푼 것 전부 */
export function bucketCount(b: QuizBuckets, bucket: Bucket): number {
  return bucket === 'all' ? b.unsolved.length + b.wrong.length + b.correct.length : b[bucket].length;
}
