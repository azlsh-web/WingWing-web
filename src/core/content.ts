/**
 * 콘텐츠 v2 묶기 — 단원(unit) 하나의 블록을 화면·검사기가 쓰는 모양으로.
 * 항목(▸) 하나 = concept 블록 하나, 펫쌤 설명(supplement)은 anchorBlockId 항목 아래에 붙는다.
 * v1 옛 과목(bridge 한 개 + concept 한 개 + 숨긴 speech)도 같은 모양으로 읽힌다: concept 하나 = 항목 하나.
 */
import type { BlockRevision, ContentBlock, Id, Quiz, SubjectSnapshot } from '../types/schema';
import { comparePosition } from './tree';

export type Piece = { block: ContentBlock; rev: BlockRevision };
export type Item = Piece & { supplements: Piece[] };
export type UnitBlocks = {
  items: Item[];
  /** 항목에 붙지 않은(또는 붙은 항목이 사라진) 펫쌤 설명 — 단원 끝에 */
  looseSupplements: Piece[];
  postits: Piece[];
  /** v1 옛 블록 */
  bridge?: Piece;
  speech?: Piece;
};

const byPosition = (a: ContentBlock, b: ContentBlock) => comparePosition(a, b);

/** 단원 하나의 블록을 항목·펫쌤 설명·포스트잇으로 묶는다. 현재 리비전이 없는 블록은 뺀다 */
export function unitBlocks(nodeId: Id, blocks: ContentBlock[], revisions: Record<Id, BlockRevision>): UnitBlocks {
  const mine = blocks.filter((b) => b.nodeId === nodeId).sort(byPosition);
  const piece = (block: ContentBlock): Piece[] => { const rev = revisions[block.id]; return rev ? [{ block, rev }] : []; };
  const items: Item[] = mine.filter((b) => b.kind === 'concept').flatMap(piece).map((p) => ({ ...p, supplements: [] }));
  const byId = new Map(items.map((i) => [i.block.id, i]));
  const looseSupplements: Piece[] = [];
  for (const p of mine.filter((b) => b.kind === 'supplement').flatMap(piece)) {
    const host = p.block.anchorBlockId ? byId.get(p.block.anchorBlockId) : undefined;
    (host ? host.supplements : looseSupplements).push(p);
  }
  const first = (kind: ContentBlock['kind']) => mine.filter((b) => b.kind === kind).flatMap(piece)[0];
  return {
    items,
    looseSupplements,
    postits: mine.filter((b) => b.kind === 'postit').flatMap(piece),
    bridge: first('bridge'),
    speech: first('speech'),
  };
}

/** v2 단원인가: 펫쌤 설명이 있거나 항목이 둘 이상 (아니면 v1처럼 개념 Box 하나로 그린다) */
export const isItemized = (u: UnitBlocks) => u.items.length > 1 || u.items.some((i) => i.supplements.length > 0) || u.looseSupplements.length > 0;

/** 문제가 묻는 항목. blockIds가 없는 v1 문제는 덮은 단원의 항목 전부로 본다 */
export function quizBlockIds(quiz: Quiz, blocks: ContentBlock[]): Id[] {
  if (quiz.blockIds?.length) return quiz.blockIds;
  const units = new Set(quiz.coveredNodeIds.length ? quiz.coveredNodeIds : [quiz.nodeId]);
  return blocks.filter((b) => b.kind === 'concept' && units.has(b.nodeId)).map((b) => b.id);
}

/** "개념 N개 중 M개 문제 있음": 범위(unit id들) 안 항목 수와 살아 있는 문제가 묻는 항목 수 */
export function itemCoverage(snap: Pick<SubjectSnapshot, 'blocks' | 'quizzes'>, unitIds: Iterable<Id>): { total: number; covered: number; missing: Id[] } {
  const units = new Set(unitIds);
  const items = snap.blocks.filter((b) => b.kind === 'concept' && units.has(b.nodeId)).map((b) => b.id);
  const asked = new Set(snap.quizzes.filter((q) => !q.retired).flatMap((q) => quizBlockIds(q, snap.blocks)));
  const missing = items.filter((id) => !asked.has(id));
  return { total: items.length, covered: items.length - missing.length, missing };
}

/** 출처 표시: "72–73쪽" / "12쪽" */
export const pageLabel = (from: number, through?: number) => (through && through !== from ? `${from}–${through}쪽` : `${from}쪽`);
