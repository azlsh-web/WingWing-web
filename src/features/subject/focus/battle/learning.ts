import { CHAPTER_LESSONS, type RegionLesson } from './data/chapterLearning';
import { NODE_EXPLANATIONS } from './data/nodeExplanations';
import { FINAL_NODE_ID, type EdgeKind, type TopDownWorld } from './mapLayout';

const RELATION_NAMES: Record<EdgeKind, string> = {
  causal: '과정과 근거',
  compare: '비교',
  branch: '갈래',
  zoom: '관점 전환',
};

export type StudyRelation = {
  nodeId: string;
  title: string;
  kind: string;
  label: string;
  incoming: boolean;
};

export type NodeStudy = {
  title: string;
  why: string;
  region?: RegionLesson;
  relations: StudyRelation[];
};

export function getNodeStudy(world: TopDownWorld, nodeId: string): NodeStudy | undefined {
  const board = world.boards.find((entry) => entry.nodeId === nodeId);
  const why = NODE_EXPLANATIONS[nodeId];
  if (!board || !why) return undefined;

  const relations: StudyRelation[] = [];
  for (const edge of world.edges) {
    const incoming = edge.toId === nodeId;
    if (!incoming && edge.fromId !== nodeId) continue;
    const otherId = incoming ? edge.fromId : edge.toId;
    const other = world.boards.find((entry) => entry.nodeId === otherId);
    if (!other) continue;
    relations.push({ nodeId: otherId, title: other.node.title.replace(/\\/g, ''), kind: RELATION_NAMES[edge.kind], label: edge.label, incoming });
  }
  relations.sort((left, right) => Number(right.incoming) - Number(left.incoming));

  return {
    title: board.node.title.replace(/\\/g, ''),
    why,
    region: CHAPTER_LESSONS[world.chapterNumber]?.regions[board.regionId],
    relations,
  };
}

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
    if (canPractice(board.nodeId) && !cleared.has(`node:${board.nodeId}`)) {
      return { nodeId: board.nodeId, mode: 'practice' };
    }
  }
  return cleared.has(`chapter:${world.chapterNumber}`) ? null : { nodeId: FINAL_NODE_ID, mode: 'boss' };
}
