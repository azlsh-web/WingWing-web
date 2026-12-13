/**
 * 문제집 · 묶음. 일반 문제집은 작성자 + 몇 번째 문제집(Quiz.book)으로 나눈다.
 * 이름은 "WingWing I", "WingWing II", 친구는 "닉네임 I" — '공식' 같은 글자는 붙이지 않는다 (사용자 2026-11-30).
 */
import type { Id, Quiz, SubjectSnapshot } from '../../../types/schema';

// 실제 작성자 UUID와 겹치지 않는 값으로 기존 필터 저장 형식을 유지한다.
export const WEB_ASSIGNMENT_BOOK = 'author:00000000-0000-0000-0000-000000000001:1';
const WEB_ASSIGNMENT_LABEL = /^웹과제(?: \d+장 \d+번)?$/;

type BookId = `author:${string}:${number}` | typeof WEB_ASSIGNMENT_BOOK;
export type Book = BookId;

type BookLabel = { id: BookId; label: string; authorId?: Id };
export type QuizBooks = { labels: Map<Book, BookLabel>; byQuiz: Map<Id, BookId> };

export function byCreation(a: Pick<Quiz, 'id' | 'createdAt'>, b: Pick<Quiz, 'id' | 'createdAt'>): number {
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

// 묶음 이름은 본문 없이도 나온다 (과목 화면은 본문을 뒤이어 받는다)
type BookQuiz = Pick<Quiz, 'id' | 'createdAt' | 'retired' | 'source' | 'pastExamLabel' | 'book' | 'authorId'>;
export function buildQuizBooks(quizzes: readonly BookQuiz[], authors: SubjectSnapshot['authors']): QuizBooks {
  const names = new Map(authors?.map((author) => [author.id, author.nickname]));
  const labels: QuizBooks['labels'] = new Map();
  const byQuiz: QuizBooks['byQuiz'] = new Map();
  for (const quiz of [...quizzes].sort(byCreation)) {
    if (quiz.retired) continue;
    if (quiz.source === 'past-exam' && WEB_ASSIGNMENT_LABEL.test(quiz.pastExamLabel ?? '')) {
      byQuiz.set(quiz.id, WEB_ASSIGNMENT_BOOK);
      if (!labels.has(WEB_ASSIGNMENT_BOOK)) labels.set(WEB_ASSIGNMENT_BOOK, { id: WEB_ASSIGNMENT_BOOK, label: '웹과제' });
      continue;
    }
    const round = quiz.book && quiz.book > 0 ? Math.floor(quiz.book) : 1;
    const id: BookId = `author:${quiz.authorId ?? 'wingwing'}:${round}`;
    byQuiz.set(quiz.id, id);
    if (!labels.has(id)) {
      const name = quiz.authorId ? names.get(quiz.authorId)?.trim() || '익명' : 'WingWing';
      labels.set(id, { id, label: `${name} ${roman(round)}`, authorId: quiz.authorId });
    }
  }
  return { labels, byQuiz };
}
