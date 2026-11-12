import type { BlockRevision, ContentBlock, Id, TreeNode } from '../../../types/schema';

/** speech = 개념 구어체(화면에는 숨기고 이어 듣기에서만 읽는다) */
export type Unit = { node: TreeNode; bridge?: BlockRevision; concept?: BlockRevision; speech?: BlockRevision };

/** 단원마다 현재 브릿지·개념 리비전 */
export function unitsWithContent(units: TreeNode[], blocks: ContentBlock[], revisions: Record<Id, BlockRevision>): Unit[] {
  return units.map((node) => {
    const mine = blocks.filter((b) => b.nodeId === node.id);
    const rev = (kind: 'bridge' | 'concept' | 'speech') => { const b = mine.find((x) => x.kind === kind); return b ? revisions[b.id] : undefined; };
    return { node, bridge: rev('bridge'), concept: rev('concept'), speech: rev('speech') };
  });
}

