/** 다음에 할 일: 안 읽은 게시판 → 아직 못 깬 몹 → 장 보스 (시험 제외 개념은 건너뛴다) */
import { FINAL_NODE_ID, type TopDownWorld } from './mapLayout';

export type LearningTarget = { nodeId: string; mode: 'read' | 'practice' | 'boss' };

export function getLearningTarget(
  world: TopDownWorld,
  studied: ReadonlySet<string>,
  cleared: ReadonlySet<string>,
  canPractice: (nodeId: string) => boolean,
): LearningTarget | null {
  for (const board of world.boards) {
    if (board.node.out) continue;
    if (!studied.has(board.nodeId)) return { nodeId: board.nodeId, mode: 'read' };
    if (canPractice(board.nodeId) && !cleared.has(`node:${board.nodeId}`)) return { nodeId: board.nodeId, mode: 'practice' };
  }
  return cleared.has(`chapter:${world.chapterNumber}`) ? null : { nodeId: FINAL_NODE_ID, mode: 'boss' };
}
