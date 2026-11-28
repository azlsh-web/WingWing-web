import type { Id, SubjectSnapshot } from '../types/schema';
import { hasExamExclusion, isWholeItemExcluded } from './learningFlags';

/** 시험 준비 화면에서 풀 수 있는 문항만 남긴다. 저장된 풀이 기록은 원본에 유지한다. */
export function withExamQuizzes(snap: SubjectSnapshot, examUnitIds?: ReadonlySet<Id>): SubjectSnapshot {
  const excludedItems = new Set<Id>();
  const excludedUnits = new Set<Id>();
  const unitsWithIncludedItems = new Set<Id>();
  for (const block of snap.blocks) {
    if (block.kind !== 'concept') continue;
    if (isWholeItemExcluded(snap.revisions[block.id]?.markdown ?? '')) {
      excludedItems.add(block.id);
      excludedUnits.add(block.nodeId);
    } else {
      unitsWithIncludedItems.add(block.nodeId);
    }
  }
  for (const id of unitsWithIncludedItems) excludedUnits.delete(id);

  const quizzes = snap.quizzes.filter((quiz) => {
    const units = [quiz.nodeId, ...quiz.coveredNodeIds];
    if (examUnitIds && units.some((id) => !examUnitIds.has(id))) return false;
    if (quiz.blockIds?.length ? quiz.blockIds.some((id) => excludedItems.has(id)) : units.some((id) => excludedUnits.has(id))) return false;
    return !hasExamExclusion(quiz.question);
  });
  return quizzes.length === snap.quizzes.length ? snap : { ...snap, quizzes };
}
