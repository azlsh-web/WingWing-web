/** 📒 오답노트 목록 순서 — 목록(Workbook)과 범위 판의 문제 수(NotesPick)가 같이 쓴다 */
import { noteFilters, type NoteFilter } from '../../../core';
import type { Id, Quiz, QuizAttempt, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';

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

export const WORKBOOK_RESULTS = ['unsolved', 'wrong', 'bookmarked'] as const satisfies readonly NoteFilter[];
export type WorkbookResult = typeof WORKBOOK_RESULTS[number];

/** 유형을 먼저 걸러낸 순서를 유지하며, 고른 결과 중 하나라도 맞는 문제를 남긴다. */
export function workbookResults(ordered: Quiz[], attempts: QuizAttempt[], starred: ReadonlySet<Id>, results: readonly WorkbookResult[]): Quiz[] {
  const buckets = noteFilters(ordered, attempts, starred);
  const ids = new Set(results.flatMap((result) => buckets[result].map((quiz) => quiz.id)));
  return ordered.filter((quiz) => ids.has(quiz.id));
}

export function toggleWorkbookFilter<T>(options: readonly T[], selected: T[], option: T): T[] {
  const active = selected.includes(option);
  if (active && selected.length === 1) return selected;
  return options.filter((value) => value === option ? !active : selected.includes(value));
}
