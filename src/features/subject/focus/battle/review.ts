/** 복습 원정에 나갈 개념 고르기 — 모든 장의 개념 풀 + 기억 기록 + 깬 기록에서 후보를 만들고, 한 판에 나갈 만큼만 뽑는다. */
import type { ReviewConcept } from './adapter';
import { dueConcepts, weakestConcepts, type MemoryBook, type ReviewCandidate } from './memory';

export interface ReviewEntry extends ReviewCandidate {
  title: string;
  chapterNumber: number;
  concept: ReviewConcept;
}

/** chapter = 지금 장만, all = 시험 범위 전체 */
export type ReviewRange = 'chapter' | 'all';
/** due = 복습 때가 된 개념, practice = 때가 안 됐어도 약한 개념 미리 풀기 */
export type ReviewMode = 'due' | 'practice';

/** 한 판에 묻는 개념 수. 짧게 끝나야 자주 하게 된다 */
export const REVIEW_ROUND_SIZE = 8;

/** 풀의 모든 개념을 후보로 만든다. 복습 대상인지는 memory.ts의 isDue가 가린다 (기억 기록이 있거나 몹을 이긴 개념만) */
export function reviewEntries(pool: readonly ReviewConcept[], book: MemoryBook, cleared: ReadonlySet<string>): ReviewEntry[] {
  return pool.map((concept) => ({
    nodeId: concept.node.id,
    title: concept.node.title,
    chapterNumber: concept.chapterNumber,
    concept,
    memory: book[concept.node.id],
    cleared: cleared.has(`node:${concept.node.id}`),
  }));
}

export function entriesInRange(entries: readonly ReviewEntry[], range: ReviewRange, chapterNumber: number): ReviewEntry[] {
  return range === 'all' ? [...entries] : entries.filter((entry) => entry.chapterNumber === chapterNumber);
}

export function pickReviewRound(entries: readonly ReviewEntry[], mode: ReviewMode, now: number): ReviewEntry[] {
  return (mode === 'due' ? dueConcepts(entries, now) : weakestConcepts(entries)).slice(0, REVIEW_ROUND_SIZE);
}
