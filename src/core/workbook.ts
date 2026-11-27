/**
 * 📒 오답노트 거르기 (설계 지도 F9, 사용자 2026-11-27): 범위의 문제 목록 안에서 [안 푼] [X] [△] [★] [모두], 처음엔 X.
 * 저장하지 않고 풀이 기록에서 센다. 안 푼 · X · △는 마지막 풀이(지금 문제 버전) 기준이라, 다시 풀어 맞히면 X에서 빠진다.
 * ★는 풀이와 상관없이 별표 한 것. 순서는 받은 문제 순서 그대로(목차 순서는 부르는 쪽이 정한다).
 */
import type { Id, Quiz, QuizAttempt } from '../types/schema';
import { lastResults } from './solve';

export type NoteFilter = 'unsolved' | 'wrong' | 'peek' | 'bookmarked' | 'all';
export const NOTE_FILTERS: readonly NoteFilter[] = ['unsolved', 'wrong', 'peek', 'bookmarked', 'all'];

export function noteFilters<Q extends Pick<Quiz, 'id' | 'contentHash'>>(quizzes: Q[], attempts: QuizAttempt[], starred: ReadonlySet<Id>): Record<NoteFilter, Q[]> {
  const last = lastResults(attempts, quizzes);
  return {
    unsolved: quizzes.filter((q) => !last.has(q.id)),
    wrong: quizzes.filter((q) => last.get(q.id) === 'x'),
    peek: quizzes.filter((q) => last.get(q.id) === 'peek'),
    bookmarked: quizzes.filter((q) => starred.has(q.id)),
    all: quizzes,
  };
}
