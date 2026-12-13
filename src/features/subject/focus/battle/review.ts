/** 복습 원정에 나갈 개념 고르기 — 모든 장의 개념 풀 + 기억 기록 + 깬 기록에서 후보를 만들고, 한 판에 나갈 만큼만 뽑는다. */
import { missedQuestions, type ReviewConcept } from './adapter';
import { dueConcepts, missedRested, weakestConcepts, type MemoryBook, type ReviewCandidate } from './memory';

export interface ReviewEntry extends ReviewCandidate {
  title: string;
  chapterNumber: number;
  concept: ReviewConcept;
}

/** chapter = 지금 장만, all = 시험 범위 전체 */
export type ReviewRange = 'chapter' | 'all';
/** due = 복습 때가 된 개념, practice = 때가 안 됐어도 약한 개념 미리 풀기, missed = 오답 노트에 문제가 남은 개념 */
export type ReviewMode = 'due' | 'practice' | 'missed';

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

/** 이 개념의 오답 노트에서 지금도 문제 풀에 있는 문제 수 (없어진 문제는 세지 않는다) */
export const missedCount = (entry: ReviewEntry) =>
  entry.memory?.missed.length ? missedQuestions(entry.concept.node, entry.concept.quizzes, entry.memory.missed).length : 0;

/** 그중 지금 힌트 없이 맞히면 뗄 수 있는 문제 수 (방금 본 문제는 10분이 지나야 떼어진다) */
export const ripeMissedCount = (entry: ReviewEntry, now: number) => {
  const memory = entry.memory;
  if (!memory?.missed.length) return 0;
  return missedQuestions(entry.concept.node, entry.concept.quizzes, memory.missed).filter((question) => missedRested(memory, question.id, now)).length;
};

/** 오답 노트에 문제가 남은 개념 — 지금 뗄 수 있는 문제가 있는 개념부터(now를 줬을 때), 그 안에서는 착각부터, 그다음 틀린 지 오래된 순 */
export function missedEntries(entries: readonly ReviewEntry[], now?: number): ReviewEntry[] {
  return entries
    .filter((entry) => missedCount(entry) > 0)
    .map((entry) => ({ entry, ripe: now === undefined ? 0 : Number(ripeMissedCount(entry, now) > 0) }))
    .sort((a, b) => b.ripe - a.ripe || Number(b.entry.memory!.misconception) - Number(a.entry.memory!.misconception) || a.entry.memory!.lastAt - b.entry.memory!.lastAt)
    .map(({ entry }) => entry);
}

export function pickReviewRound(entries: readonly ReviewEntry[], mode: ReviewMode, now: number): ReviewEntry[] {
  const list = mode === 'due' ? dueConcepts(entries, now) : mode === 'missed' ? missedEntries(entries, now) : weakestConcepts(entries);
  return list.slice(0, REVIEW_ROUND_SIZE);
}
