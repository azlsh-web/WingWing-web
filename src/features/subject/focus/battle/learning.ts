/** 다음에 할 일: 게시판 → 길목 몹 → 단원 소보스 → 장 보스 */
import { FINAL_NODE_ID, type TopDownWorld } from './mapLayout';

export type LearningTarget = { nodeId: string; mode: 'read' | 'practice' | 'unit-boss' | 'boss' };

export function getLearningTarget(
  world: TopDownWorld,
  studied: ReadonlySet<string>,
  cleared: ReadonlySet<string>,
  canPractice: (nodeId: string) => boolean,
): LearningTarget | null {
  const unitEnds = new Map(world.unitBosses.map((boss) => [boss.anchorNodeId, boss]));
  for (const board of world.boards) {
    if (!board.node.out) {
      if (!studied.has(board.nodeId)) return { nodeId: board.nodeId, mode: 'read' };
      if (canPractice(board.nodeId) && !cleared.has(`node:${board.nodeId}`)) return { nodeId: board.nodeId, mode: 'practice' };
    }
    const boss = unitEnds.get(board.nodeId);
    if (boss && !cleared.has(`unit:${boss.unitId}`)) return { nodeId: board.nodeId, mode: 'unit-boss' };
  }
  return cleared.has(`chapter:${world.chapterNumber}`) ? null : { nodeId: FINAL_NODE_ID, mode: 'boss' };
}
