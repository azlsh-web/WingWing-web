/** 단원 안내부터 게시판·전투까지 끝내면 다음 단원 안내로 간다. */
import { FINAL_NODE_ID, type TopDownWorld } from './mapLayout';

export type LearningTarget = { nodeId: string; mode: 'guide' | 'read' | 'practice' | 'unit-boss' | 'boss' };

export function getLearningTarget(
  world: TopDownWorld,
  studied: ReadonlySet<string>,
  cleared: ReadonlySet<string>,
  canPractice: (nodeId: string) => boolean,
  guided: ReadonlySet<string>,
): LearningTarget | null {
  for (const guide of world.guides) {
    const pending = world.boards.find((board) => board.unitId === guide.unitId && !board.node.out
      && (!studied.has(board.nodeId) || (canPractice(board.nodeId) && !cleared.has(`node:${board.nodeId}`))));
    const boss = world.unitBosses.find((entry) => entry.unitId === guide.unitId && !cleared.has(`unit:${entry.unitId}`));
    if (!pending && !boss) continue;
    if (!guided.has(guide.unitId)) return { nodeId: guide.anchorNodeId, mode: 'guide' };
    if (pending) {
      return { nodeId: pending.nodeId, mode: studied.has(pending.nodeId) ? 'practice' : 'read' };
    }
    if (boss) return { nodeId: boss.anchorNodeId, mode: 'unit-boss' };
  }
  return cleared.has(`chapter:${world.chapterNumber}`) || !world.mobs.length ? null : { nodeId: FINAL_NODE_ID, mode: 'boss' };
}
