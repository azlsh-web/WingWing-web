/**
 * 콘텐츠 v2 묶기 — 단원(unit) 하나의 블록을 화면·검사기가 쓰는 모양으로.
 * 항목(▸) 하나 = concept 블록 하나, 펫쌤 설명(supplement)은 anchorBlockId 항목 아래에 붙는다.
 * v1 옛 과목(bridge 한 개 + concept 한 개 + 숨긴 speech)도 같은 모양으로 읽힌다: concept 하나 = 항목 하나.
 */
import { DEFAULT_VOICE, isPetVoice, type BlockRevision, type ContentBlock, type Id, type PetVoice, type Quiz, type SubjectSnapshot } from '../types/schema';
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

/** 블록의 목소리: 세 쌤 중 하나 / null = 목소리 없음(🪄 AI 설명·수업 강조) / 'old' = 옛 목소리(hype 등, 내지 않는다) */
function voiceOf(b: ContentBlock): PetVoice | null | 'old' {
  const v = b.note?.voice as unknown;
  if (v === undefined || v === null) return null;
  return isPetVoice(v) ? v : 'old';
}

/**
 * 단원 하나의 블록을 항목·펫쌤 설명·포스트잇으로 묶는다. 현재 리비전이 없는 블록은 뺀다.
 * voice = 고른 펫쌤. 그 쌤의 브릿지·풀어 설명을 쓰고, 그 쌤 것이 없는 자리는 목소리 없는 설명으로 채운다(다른 쌤 말투로 채우지 않는다). 수업 강조는 모두에게.
 */
export function unitBlocks(nodeId: Id, blocks: ContentBlock[], revisions: Record<Id, BlockRevision>, voice: PetVoice = DEFAULT_VOICE): UnitBlocks {
  const all = blocks.filter((b) => b.nodeId === nodeId && voiceOf(b) !== 'old').sort(byPosition);
  // 목소리가 있는 블록(브릿지·풀어 설명)은 고른 쌤 → 없으면 목소리 없는 것
  const voiced = (b: ContentBlock) => b.kind === 'bridge' || (b.kind === 'supplement' && b.note?.style !== 'emphasis');
  const slot = (b: ContentBlock) => (b.kind === 'bridge' ? 'bridge' : b.anchorBlockId ?? '');
  const has = new Set(all.filter((b) => voiced(b) && voiceOf(b) === voice).map(slot));
  const mine = all.filter((b) => !voiced(b) || voiceOf(b) === (has.has(slot(b)) ? voice : null));
  const piece = (block: ContentBlock): Piece[] => { const rev = revisions[block.id]; return rev ? [{ block, rev }] : []; };
  const items: Item[] = mine.filter((b) => b.kind === 'concept').flatMap(piece).map((p) => ({ ...p, supplements: [] }));
  const byId = new Map(items.map((i) => [i.block.id, i]));
  const looseSupplements: Piece[] = [];
  for (const p of mine.filter((b) => b.kind === 'supplement').flatMap(piece)) {
    const host = p.block.anchorBlockId ? byId.get(p.block.anchorBlockId) : undefined;
    (host ? host.supplements : looseSupplements).push(p);
  }
  // 풀어 설명 → 수업 강조 순서 (강조는 설명을 듣고 난 뒤 짚는 말). 같은 종류끼리는 위치 순서 그대로
  const emphasisLast = (a: Piece, b: Piece) => Number(a.block.note?.style === 'emphasis') - Number(b.block.note?.style === 'emphasis');
  for (const i of items) i.supplements.sort(emphasisLast);
  looseSupplements.sort(emphasisLast);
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
