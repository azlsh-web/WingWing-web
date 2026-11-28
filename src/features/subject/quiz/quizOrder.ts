import { buildTree, comparePosition, unitsInScope } from '../../../core';
import type { Id, Quiz, SubjectSnapshot } from '../../../types/schema';

export function quizOrder(snap: Pick<SubjectSnapshot, 'nodes' | 'blocks'>, quizzes: Quiz[], shuffle: boolean): Id[] {
  if (quizzes.length < 2) return quizzes.map((quiz) => quiz.id);
  if (shuffle) {
    const ids = quizzes.map((quiz) => quiz.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    return ids;
  }

  const units = unitsInScope(buildTree(snap.nodes));
  const unitRanks = new Map(units.map((unit, rank) => [unit.id, rank]));
  const concepts = snap.blocks.filter((block) => block.kind === 'concept').sort(comparePosition);
  const conceptRanks = new Map(concepts.map((block, rank) => [block.id, { nodeId: block.nodeId, rank }]));
  const last = Number.MAX_SAFE_INTEGER;

  return quizzes.map((quiz) => {
    // 대표 단원의 첫 연결 개념을 쓰고, 연결 정보가 없는 옛 문제는 단원 끝에 둔다.
    const concept = quiz.blockIds?.map((id) => conceptRanks.get(id)).find((block) => block?.nodeId === quiz.nodeId);
    return { id: quiz.id, unit: unitRanks.get(quiz.nodeId) ?? last, concept: concept?.rank ?? last };
  }).sort((a, b) => a.unit - b.unit || a.concept - b.concept).map((quiz) => quiz.id);
}
