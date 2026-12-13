/**
 * 📒 오답노트 거르기 (설계 지도 F9, 사용자 2026-11-27): 범위의 문제 목록 안에서 [안 푼] [X] [△] [★] [모두], 처음엔 X.
 * 저장하지 않고 풀이 기록에서 센다. 안 푼 · X · △는 마지막 풀이(지금 문제 버전) 기준이라, 다시 풀어 맞히면 X에서 빠진다.
 * ★는 풀이와 상관없이 별표 한 것. 순서는 받은 문제 순서 그대로(목차 순서는 부르는 쪽이 정한다).
 */
import type { Id, Quiz, QuizAttempt, QuizFormat } from '../types/schema';
import { inExamScope } from './examQuizzes';
import { lastResults } from './solve';

/** 문제집에 나오는 유형 — 사람이 만들 수 있는 OX · 3지 · 5지만. 단답은 만든 적이 없어 문제집에도 홈 숫자에도 넣지 않는다 (사용자 2026-12-01) */
export const WORKBOOK_QUIZ_FORMATS: readonly QuizFormat[] = ['ox', 'mc3', 'mc5'];

type Countable = { retired?: boolean; format?: QuizFormat; nodeId?: Id; coveredNodeIds?: Id[] };

/**
 * 문제 수의 한 정의 (2026-12-13): 홈 카드 숫자 · 홈 "틀린 문제 N개" · 문제집 칩 · 목록 · 필터 버튼 숫자가 모두 이 함수로 거른 문제를 센다.
 * 지금 쓰는 문제(내린 것 빼고) · 문제집 유형 · 시험 범위(주면: 묻는 단원이 모두 범위 안, withExamQuizzes와 같은 규칙).
 * 홈 요약처럼 유형 · 단원이 실려 오지 않은 문제는 그 조건을 건너뛴다(보내는 쪽이 같은 함수로 이미 걸렀다).
 */
export function workbookQuizzes<Q extends Countable>(quizzes: readonly Q[], examUnitIds?: ReadonlySet<Id>): Q[] {
  return quizzes.filter((q) => !q.retired
    && (!q.format || WORKBOOK_QUIZ_FORMATS.includes(q.format))
    && (!examUnitIds || !q.nodeId || inExamScope({ nodeId: q.nodeId, coveredNodeIds: q.coveredNodeIds ?? [] }, examUnitIds)));
}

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
