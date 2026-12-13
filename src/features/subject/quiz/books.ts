/**
 * 문제집 · 묶음. 일반 문제집은 작성자 + 몇 번째 문제집(Quiz.book)으로 나눈다.
 * 이름은 작성자 이름 — 공식은 "WingWing", 친구는 "닉네임", 내가 만든 것은 "내 문제". '공식' 같은 글자는 붙이지 않는다 (사용자 2026-11-30).
 * 한 작성자의 문제집이 둘 이상일 때만 "WingWing I · II"처럼 번호를 붙인다 — 하나뿐인데 "I"이 붙으면 임시 이름처럼 보인다 (사용자 2026-12-13).
 * 샘플 데이터의 이름이 아니라 이 규칙이 정하는 이름이다(공식 문제는 작성자도 book도 없어 "WingWing" 첫 문제집).
 */
import type { Id, Quiz, SubjectSnapshot } from '../../../types/schema';

// 실제 작성자 UUID와 겹치지 않는 값으로 기존 필터 저장 형식을 유지한다.
export const WEB_ASSIGNMENT_BOOK = 'author:00000000-0000-0000-0000-000000000001:1';
const WEB_ASSIGNMENT_LABEL = /^웹과제(?: \d+장 \d+번)?$/;

type BookId = `author:${string}:${number}` | typeof WEB_ASSIGNMENT_BOOK;
export type Book = BookId;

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

/** me = 지금 사용자. 내가 만든 문제집은 닉네임 대신 "내 문제" (문제 카드의 "내 문제" 표시와 같은 말) */
export function buildQuizBooks(quizzes: readonly Quiz[], authors: SubjectSnapshot['authors'], me?: Id | null): QuizBooks {
  const names = new Map(authors?.map((author) => [author.id, author.nickname]));
  const labels: QuizBooks['labels'] = new Map();
  const byQuiz: QuizBooks['byQuiz'] = new Map();
  const found: { id: BookId; round: number; author: string; authorId?: Id }[] = [];
  for (const quiz of [...quizzes].sort(byCreation)) {
    if (quiz.retired) continue;
    if (quiz.source === 'past-exam' && WEB_ASSIGNMENT_LABEL.test(quiz.pastExamLabel ?? '')) {
      byQuiz.set(quiz.id, WEB_ASSIGNMENT_BOOK);
      if (!labels.has(WEB_ASSIGNMENT_BOOK)) labels.set(WEB_ASSIGNMENT_BOOK, { id: WEB_ASSIGNMENT_BOOK, label: '웹과제' });
      continue;
    }
    const round = quiz.book && quiz.book > 0 ? Math.floor(quiz.book) : 1;
    const author = quiz.authorId ?? 'wingwing';
    const id: BookId = `author:${author}:${round}`;
    byQuiz.set(quiz.id, id);
    if (!labels.has(id)) {
      labels.set(id, { id, label: '', authorId: quiz.authorId });
      found.push({ id, round, author, authorId: quiz.authorId });
    }
  }
  // 번호는 같은 작성자의 문제집이 여럿이거나, 하나뿐이어도 첫 번째가 아닐 때만
  const rounds = new Map<string, number>();
  for (const { author } of found) rounds.set(author, (rounds.get(author) ?? 0) + 1);
  for (const { id, round, author, authorId } of found) {
    const name = !authorId ? 'WingWing' : authorId === me ? '내 문제' : names.get(authorId)?.trim() || '익명';
    const numbered = (rounds.get(author) ?? 0) > 1 || round > 1;
    labels.set(id, { id, label: numbered ? `${name} ${roman(round)}` : name, authorId });
  }
  return { labels, byQuiz };
}
