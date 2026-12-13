/**
 * 탐험 맵 자동 배치 — 장 하나 = 맵 하나. 단원 = 구역, 개념(▸ 항목) = 게시판, 개념 OX = 길목 몹, 장 OX 전체 = 장 보스.
 * 게임 글이 있는 장은 주제별 갈림길과 개념 사이의 관계를, 옛 장은 목차 순서대로 이어지는 길을 쓴다.
 */
import { gameFigureKey, type GameChapterText, type GameUnitText } from '../../../../core/workflow/game';
import type { FocusNode } from '../types';
import { buildConceptMap, type MapBranch } from './conceptMap';

export type EdgeKind = 'causal' | 'zoom';
export type RegionTone = 'blue' | 'teal' | 'amber' | 'purple' | 'green' | 'rose' | 'slate';
export type BiomeMotif =
  | 'evolution-timeline'
  | 'gene-pool'
  | 'speciation-split'
  | 'geologic-strata'
  | 'phylogeny-tree'
  | 'origin-cells'
  | 'kingdom-branch'
  | 'animal-bodyplan'
  | 'neuron-wave'
  | 'brain-hub'
  | 'sensory-fan'
  | 'bci-link'
  | 'respiratory-flow'
  | 'circulation-loop';

/** 장 번호 → 배경 무늬. 장의 내용과 상관없이 번호만 본다 (번호가 없는 장은 진화 무늬) */
export function defaultMotifForChapter(chapterNumber: number): BiomeMotif {
  if (chapterNumber === 8) return 'geologic-strata';
  if (chapterNumber === 9) return 'origin-cells';
  if (chapterNumber === 12) return 'neuron-wave';
  if (chapterNumber === 13 || chapterNumber === 14) return 'circulation-loop';
  return 'evolution-timeline';
}

/** 전 챕터 통일된 차분한 딥 슬레이트 바탕 */
export function chapterViewportGradient(): string {
  return 'linear-gradient(160deg, #080d19 0%, #0d1526 52%, #080e1a 100%)';
}

export interface MapRegion {
  id: string;
  title: string;
  tone: RegionTone;
  x: number;
  y: number;
  w: number;
  h: number;
  motif: BiomeMotif;
}

export interface MapEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: EdgeKind;
  relation?: string;
  /** 보행 도로 폭 */
  width: number;
  /** 시작→끝 폴리라인 제어점 */
  points: [number, number][];
  /** 굽은 도로 렌더링과 보행 판정에 함께 쓰는 곡선 샘플 점 */
  roadSamples: [number, number][];
}

export interface MapPad {
  id: string;
  x: number;
  y: number;
  r: number;
  kind: 'node' | 'final' | 'hub';
  tone: RegionTone;
}

export interface MapBoard {
  /** 개념 블록 id — 레이아웃 · 몹 · 진행 기록(node:<id>) · 문제 묶음 공통 기준 */
  nodeId: string;
  node: FocusNode;
  unitId: string;
  unitLabel: string;
  unitSummary?: string[];
  orderNum: number;
  x: number;
  y: number;
  /** 게시판(광장 위쪽 가운데) */
  signX: number;
  signY: number;
  regionId: string;
  regionTitle: string;
  motif: BiomeMotif;
  tone: RegionTone;
}

/** 장 번호에 맞춘 길 안내 캐릭터 */
export type GuideKind = 'finch' | 'ammonite' | 'microbe' | 'neuron' | 'rbc';

export function guideKindForChapter(chapterNumber: number): GuideKind {
  if (chapterNumber === 8) return 'ammonite';
  if (chapterNumber === 9) return 'microbe';
  if (chapterNumber === 12) return 'neuron';
  if (chapterNumber === 13 || chapterNumber === 14) return 'rbc';
  return 'finch';
}

/** 구역 입구의 안내 캐릭터 */
export interface ChapterGuideNpc {
  id: string;
  regionId: string;
  unitId: string;
  guideKind: GuideKind;
  name: string;
  avatarEmoji?: string;
  accentColor: string;
  x: number;
  y: number;
  regionTitle: string;
  greeting: string;
  pathHint: string;
  anchorNodeId: string;
}

/** 게시판에서 나가는 길 위의 몹 — 그 개념의 OX를 낸다 */
export interface WorldMob {
  id: string;
  /** 맡은 개념(게시판) */
  nodeId: string;
  name: string;
  focusLabel: string;
  avatarEmoji: string;
  figureKey?: string;
  themeColor: string;
  encounterLine: string;
  defeatLine: string;
  homeX: number;
  homeY: number;
  /** 길 방향 단위 벡터 (길을 따라 순찰) */
  patrolDirX: number;
  patrolDirY: number;
  edgeId: string;
  orderIndex: number;
}

export interface WorldUnitBoss {
  unitId: string;
  unitLabel: string;
  anchorNodeId: string;
  x: number;
  y: number;
  motif: BiomeMotif;
  themeColor: string;
  figureKey?: string;
  game: GameUnitText;
}

export interface TopDownWorld {
  chapterNumber: number;
  chapterTitle: string;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  regions: MapRegion[];
  pads: MapPad[];
  edges: MapEdge[];
  boards: MapBoard[];
  mobs: WorldMob[];
  unitBosses: WorldUnitBoss[];
  guides: ChapterGuideNpc[];
  branches: MapBranch[];
  finalPortal: {
    id: string;
    x: number;
    y: number;
    chapterNumber: number;
    chapterTitle: string;
    title: string;
  };
}

export interface UnitInput {
  unitId: string;
  unitLabel: string;
  /** 단원을 식별하는 원고의 첫 키. 시험에서 첫 항목이 빠져도 그림과 갈림길을 이 key로 찾는다. */
  firstItemKey?: string;
  /** 펫쌤 단원 브릿지 (마크다운) — 구역 입구 안내 캐릭터가 말한다 */
  bridge?: string;
  game?: GameUnitText;
  nodes: FocusNode[];
}

export const FINAL_NODE_ID = '__FINAL__';

export const NODE_PAD_RADIUS = 108;
const FINAL_PAD_RADIUS = 136;
/** 게시판 사이 간격. 광장 지름(216)보다 넉넉해야 길 위에 몹이 설 자리가 생긴다 */
const STEP_X = 400;
const STEP_Y = 520;
const MARGIN_X = 340;
const MARGIN_Y = 360;
const TONES: RegionTone[] = ['blue', 'teal', 'purple', 'amber', 'green', 'rose'];

const REGION_ACCENT_BY_TONE: Record<RegionTone, string> = {
  blue: '#38bdf8',
  teal: '#2dd4bf',
  amber: '#f59e0b',
  purple: '#a855f7',
  green: '#4ade80',
  rose: '#fb7185',
  slate: '#94a3b8',
};

const GUIDE_NAMES: Record<GuideKind, string> = {
  finch: '핀치 안내원',
  ammonite: '암모나이트 안내원',
  microbe: '원생생물 안내원',
  neuron: '뉴런 안내원',
  rbc: '혈구 안내원',
};

const GAME_GUIDES: Partial<Record<number, { name: string; avatarEmoji: string }>> = {
  7: { name: '바다이구아나 안내원', avatarEmoji: '🦎' },
  8: { name: '딱새 안내원', avatarEmoji: '🐦' },
  9: { name: '올빼미 안내원', avatarEmoji: '🦉' },
  12: { name: '올빼미 안내원', avatarEmoji: '🦉' },
  13: { name: '적혈구 모자 안내원', avatarEmoji: '🩸' },
  14: { name: '백혈구 안내원', avatarEmoji: '🛡️' },
};

const MOB_EMOJIS = ['👾', '🦠', '🧪', '🧬', '🪶', '🔬', '⚡', '🌿', '🦴', '🫧'];

/** 화면 말풍선용: 마크다운 표시 · 그림 · 줄바꿈을 걷어낸 글 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\\([\\`*_~|<>[\]$=#])/g, '$1')
    .replace(/[*=`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 문제 · 풀이 말풍선용: 그림 · 줄바꿈만 걷어내고 굵게 · 수식($…$) · 코드는 남긴다 — 화면에서 Markdown(inline)으로 그린다.
 *  plainText로 표시를 걷으면 `$\text{Na}^+$`가 글자 그대로 보였다 (2026-12-13) */
export function bubbleMarkdown(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 개념 제목에 맞는 몹 얼굴. 맞는 말이 없으면 순서대로 돌려 쓴다 */
function mobEmoji(title: string, index: number): string {
  if (/화석|지층|공룡|뼈|골격/.test(title)) return '🦴';
  if (/유전|DNA|RNA|서열|분자|돌연변이|염색체|Hox/.test(title)) return '🧬';
  if (/식물|꽃|종자|관다발|선태|양치|엽록/.test(title)) return '🌿';
  if (/세균|원핵|고세균|바이러스|항생제|병원체/.test(title)) return '🦠';
  if (/균류|균사|지의류|균근|포자/.test(title)) return '🍄';
  if (/심장|혈액|혈관|적혈구|헤모글로빈|혈소판|림프|혈압/.test(title)) return '🩸';
  if (/호흡|폐|아가미|기체|산소|환기/.test(title)) return '🫧';
  if (/뇌|신경|시냅스|활동전위|뉴런/.test(title)) return '⚡';
  if (/항체|항원|면역|T 세포|B 세포|백혈구|염증/.test(title)) return '🛡️';
  if (/시각|빛|눈|청각|소리|감각|수용기/.test(title)) return '👁️';
  return MOB_EMOJIS[index % MOB_EMOJIS.length]!;
}

/** 폴리라인 길이를 따라 ratio(0..1) 지점의 좌표와 진행 방향 단위 벡터 */
function pointAndTangentAlongPolyline(points: [number, number][], ratio: number): { x: number; y: number; dx: number; dy: number } {
  if (points.length === 1) return { x: points[0]![0], y: points[0]![1], dx: 1, dy: 0 };
  let total = 0;
  const segs: { a: [number, number]; b: [number, number]; len: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len });
    total += len;
  }
  if (total === 0) return { x: points[0]![0], y: points[0]![1], dx: 1, dy: 0 };
  let target = total * Math.max(0, Math.min(1, ratio));
  for (const s of segs) {
    if (target <= s.len || s === segs[segs.length - 1]) {
      const t = s.len === 0 ? 0 : Math.max(0, Math.min(1, target / s.len));
      const inv = s.len === 0 ? 1 : 1 / s.len;
      return {
        x: Math.round(s.a[0] + (s.b[0] - s.a[0]) * t),
        y: Math.round(s.a[1] + (s.b[1] - s.a[1]) * t),
        dx: s.len === 0 ? 1 : (s.b[0] - s.a[0]) * inv,
        dy: s.len === 0 ? 0 : (s.b[1] - s.a[1]) * inv,
      };
    }
    target -= s.len;
  }
  const last = points[points.length - 1]!;
  return { x: last[0], y: last[1], dx: 1, dy: 0 };
}

/** 점에서 선분까지의 최단 거리 */
function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** 2차 베지어로 살짝 굽은 길 샘플 (렌더링 · 보행 판정 공통) */
function sampleOrganicRoad(points: [number, number][], curveSign: number): [number, number][] {
  if (points.length < 2) return points;
  if (points.length > 2) return points.slice(0, -1).flatMap((p, i) => {
    const samples = sampleOrganicRoad([p, points[i + 1]!], curveSign);
    return i === 0 ? samples : samples.slice(1);
  });
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const steps = Math.hypot(b[0] - a[0], b[1] - a[1]) > 950 ? 28 : 18;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const bend = 0.105 * curveSign;
  const cx = (a[0] + b[0]) / 2 - dy * bend;
  const cy = (a[1] + b[1]) / 2 + dx * bend;
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    out.push([Math.round(inv * inv * a[0] + 2 * inv * t * cx + t * t * b[0]), Math.round(inv * inv * a[1] + 2 * inv * t * cy + t * t * b[1])]);
  }
  return out;
}

function isPointWalkable(pads: readonly MapPad[], edges: readonly MapEdge[], x: number, y: number): boolean {
  for (const pad of pads) if (Math.hypot(x - pad.x, y - pad.y) <= pad.r) return true;
  for (const edge of edges) {
    const samples = edge.roadSamples;
    const halfW = edge.width / 2;
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i]!;
      const b = samples[i + 1]!;
      if (distToSegment(x, y, a[0], a[1], b[0], b[1]) <= halfW) return true;
    }
  }
  return false;
}

/** 뱀 모양 칸: i번째 자리의 좌표. 줄마다 방향을 바꾸고, 기계적으로 보이지 않게 조금씩 흔든다 */
function slotOf(i: number, cols: number): { x: number; y: number; row: number } {
  const row = Math.floor(i / cols);
  const k = i % cols;
  const col = row % 2 === 0 ? k : cols - 1 - k;
  const jx = (((i * 37) % 3) - 1) * 26;
  const jy = (((i * 53) % 5) - 2) * 22;
  return { x: MARGIN_X + col * STEP_X + jx, y: MARGIN_Y + row * STEP_Y + jy, row };
}

/**
 * 장 하나의 맵. battleNodeIds = OX 문제가 있는 개념 — 그 게시판에서 나가는 길에 몹을 하나 세운다.
 * 게임 원고가 있는 장의 보스는 입구 광장과 별도 길로 연결한다.
 */
export function buildTopDownWorld(
  chapterNumber: number,
  chapterTitle: string,
  units: UnitInput[],
  battleNodeIds: ReadonlySet<string> = new Set(),
  game?: GameChapterText,
): TopDownWorld {
  const flat = units.flatMap((unit, unitIdx) => unit.nodes.map((node) => ({ node, unit, unitIdx })));
  const network = game ? buildConceptMap(chapterNumber, units, FINAL_NODE_ID) : null;
  const count = flat.length;
  // 가로 · 세로가 비슷한 직사각형이 되게 (보스 칸까지 count + 1칸)
  const cols = Math.max(4, Math.min(8, Math.ceil(Math.sqrt((count + 1) * 1.6))));
  const rows = Math.floor(count / cols) + 1;
  const width = network?.width ?? MARGIN_X * 2 + (cols - 1) * STEP_X;
  const height = network?.height ?? MARGIN_Y * 2 + (rows - 1) * STEP_Y;
  const motif = defaultMotifForChapter(chapterNumber);

  const regions: MapRegion[] = [];
  const boards: MapBoard[] = [];
  const pads: MapPad[] = [];

  flat.forEach(({ node, unit, unitIdx }, i) => {
    const site = network?.points.get(node.id);
    const { x, y } = site ? { x: site[0], y: site[1] } : slotOf(i, cols);
    const tone = TONES[unitIdx % TONES.length]!;
    const regionId = `reg-${unitIdx}`;
    pads.push({ id: `pad-${node.id}`, x, y, r: NODE_PAD_RADIUS, kind: 'node', tone });
    boards.push({
      nodeId: node.id,
      node,
      unitId: unit.unitId,
      unitLabel: unit.unitLabel,
      unitSummary: unit.nodes.at(-1)?.id === node.id ? unit.game?.summary : undefined,
      orderNum: i + 1,
      x,
      y,
      signX: x,
      signY: y - 26,
      regionId,
      regionTitle: unit.unitLabel,
      motif,
      tone,
    });
  });

  // 구역 = 단원 게시판들을 감싸는 상자 (배경의 은은한 빛)
  units.forEach((unit, unitIdx) => {
    const mine = boards.filter((b) => b.regionId === `reg-${unitIdx}`);
    if (!mine.length) return;
    const xs = mine.map((b) => b.x);
    const ys = mine.map((b) => b.y);
    const x = Math.min(...xs) - 170;
    const y = Math.min(...ys) - 190;
    regions.push({ id: `reg-${unitIdx}`, title: unit.unitLabel, tone: TONES[unitIdx % TONES.length]!, x, y, w: Math.max(...xs) + 170 - x, h: Math.max(...ys) + 190 - y, motif });
  });

  const final = network ? { x: network.final[0], y: network.final[1] } : slotOf(count, cols);
  pads.push({ id: 'pad-final', x: final.x, y: final.y, r: FINAL_PAD_RADIUS, kind: 'final', tone: 'amber' });
  for (const id of network?.junctions ?? []) {
    const [x, y] = network!.points.get(id)!;
    const visible = !id.includes('-fork-');
    pads.push({ id: `pad-${id}`, x, y, r: visible ? 114 : 57, kind: 'hub', tone: 'slate' });
  }

  const stops = [...boards.map((b) => ({ id: b.nodeId, x: b.x, y: b.y })), { id: FINAL_NODE_ID, x: final.x, y: final.y }];
  const routes = network?.edges ?? stops.slice(0, -1).map((stop, i) => {
    const next = stops[i + 1]!;
    return { fromId: stop.id, toId: next.id, relation: undefined, points: [[stop.x, stop.y], [next.x, next.y]] as [number, number][] };
  });
  const edges = routes.map(({ fromId, toId, relation, points }, i): MapEdge => {
    const toFinal = toId === FINAL_NODE_ID;
    return {
      id: `edge-${fromId}-${toId}`,
      fromId,
      toId,
      relation,
      kind: toFinal ? 'zoom' : 'causal',
      width: toFinal ? 84 : relation ? 58 : 78,
      points,
      roadSamples: sampleOrganicRoad(points, i % 2 === 0 ? 1 : -1),
    };
  });

  const battleBoards = boards.filter((b) => battleNodeIds.has(b.nodeId) || b.node.game?.ox.length);
  const battleUnits = new Set(battleBoards.map((b) => b.unitId));
  const unitBosses: WorldUnitBoss[] = [];
  const guideKind = guideKindForChapter(chapterNumber);
  const guide = game?.guidePicture ? GAME_GUIDES[chapterNumber] ?? { name: '탐험 안내원', avatarEmoji: '🧭' } : undefined;
  const guides: ChapterGuideNpc[] = [];
  for (const region of regions) {
    const mine = boards.filter((b) => b.regionId === region.id);
    const first = mine[0];
    const last = mine.at(-1);
    const unit = units[Number(region.id.slice(4))];
    if (!first || !last || !unit) continue;
    const firstTitle = plainText(first.node.title);
    guides.push({
      id: `guide-${region.id}`,
      regionId: region.id,
      unitId: unit.unitId,
      guideKind,
      name: guide?.name ?? GUIDE_NAMES[guideKind],
      avatarEmoji: guide?.avatarEmoji,
      accentColor: REGION_ACCENT_BY_TONE[region.tone],
      x: first.x - 86,
      y: first.y + 44,
      regionTitle: region.title,
      greeting: unit.game?.guideQuestion || (unit.bridge ? plainText(unit.bridge) : `여기는 ‘${region.title}’ 구역이야.`),
      pathHint: unit.game?.link || `‘${firstTitle}’ 게시판부터 읽어 봐.`,
      anchorNodeId: first.nodeId,
    });
    if (unit.game && battleUnits.has(unit.unitId)) {
      const firstKey = unit.firstItemKey ?? first.node.readings[0]?.block.itemKey;
      unitBosses.push({
        unitId: unit.unitId,
        unitLabel: unit.unitLabel,
        anchorNodeId: last.nodeId,
        x: last.x + 74,
        y: last.y + 40,
        motif,
        themeColor: REGION_ACCENT_BY_TONE[region.tone],
        figureKey: firstKey && unit.game.picture ? gameFigureKey(chapterNumber, { unit: firstKey }) : undefined,
        game: unit.game,
      });
    }
  }

  const finalPortal = { id: FINAL_NODE_ID, x: final.x, y: final.y, chapterNumber, chapterTitle, title: game?.name ?? `${chapterNumber}장 종합 결전` };
  const mobs = placeMobs(chapterNumber, battleBoards, boards, edges, pads, guides, finalPortal);
  const first = boards[0];
  return {
    chapterNumber,
    chapterTitle,
    width,
    height,
    spawnX: network?.spawn[0] ?? (first ? first.x + 8 : final.x),
    spawnY: (network?.spawn[1] ?? first?.y ?? final.y) + 62,
    regions,
    pads,
    edges,
    boards,
    mobs,
    unitBosses,
    guides,
    branches: network?.branches ?? [],
    finalPortal,
  };
}

/** 몹 하나씩: 게시판에서 나가는 길 가운데쯤. 게시판 · 안내원 · 보스 · 다른 몹과 겹치지 않고 길 위에 서게 한다 */
function placeMobs(
  chapterNumber: number,
  owners: MapBoard[],
  boards: MapBoard[],
  edges: MapEdge[],
  pads: MapPad[],
  guides: ChapterGuideNpc[],
  finalPortal: { x: number; y: number },
): WorldMob[] {
  const placed: WorldMob[] = [];
  const clear = (x: number, y: number) => {
    if (!isPointWalkable(pads, edges, x, y)) return false;
    if (Math.hypot(x - finalPortal.x, y - finalPortal.y) < 118) return false;
    for (const b of boards) if (Math.hypot(x - b.signX, y - b.signY) < 96 || Math.hypot(x - b.x, y - b.y) < 92) return false;
    for (const g of guides) if (Math.hypot(x - g.x, y - g.y) < 64) return false;
    for (const m of placed) if (Math.hypot(x - m.homeX, y - m.homeY) < 48) return false;
    return true;
  };
  for (const b of owners) {
    const roads = edges.filter((e) => e.fromId === b.nodeId || e.toId === b.nodeId)
      .sort((a, z) => Number(Boolean(a.relation)) - Number(Boolean(z.relation)) || Number(z.fromId === b.nodeId) - Number(a.fromId === b.nodeId));
    let spot: { x: number; y: number; dx: number; dy: number; edgeId: string } | null = null;
    for (const road of roads) {
      const samples = road.fromId === b.nodeId ? road.roadSamples : [...road.roadSamples].reverse();
      const distance = samples.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - samples[i]![0], y - samples[i]![1]), 0);
      const reach = Math.min(1, 400 / distance);
      for (const ratio of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65]) {
        const pt = pointAndTangentAlongPolyline(samples, ratio * reach);
        // 순찰 양 끝도 길 위여야 한다
        if (clear(pt.x, pt.y) && isPointWalkable(pads, edges, pt.x + pt.dx * 10, pt.y + pt.dy * 10) && isPointWalkable(pads, edges, pt.x - pt.dx * 10, pt.y - pt.dy * 10)) {
          spot = { ...pt, edgeId: road.id };
          break;
        }
      }
      if (spot) break;
    }
    spot ??= { x: b.x + 62, y: b.y + 14, dx: 1, dy: 0, edgeId: `pad-${b.nodeId}` };
    const title = plainText(b.node.title);
    const game = b.node.game;
    const itemKey = b.node.readings[0]?.block.itemKey;
    placed.push({
      id: `${b.nodeId}:mob`,
      nodeId: b.nodeId,
      name: game?.name ?? `${title} 문지기`,
      focusLabel: title,
      avatarEmoji: game?.emoji ?? mobEmoji(title, b.orderNum),
      figureKey: game && itemKey ? gameFigureKey(chapterNumber, { item: itemKey }) : undefined,
      themeColor: REGION_ACCENT_BY_TONE[b.tone],
      encounterLine: game?.talk.intro ?? `잠깐! ‘${title}’ OX로 확인하고 지나가!`,
      defeatLine: game?.talk.defeat ?? `‘${title}’ 확실히 알고 있네! 지나가도 좋아.`,
      homeX: spot.x,
      homeY: spot.y,
      patrolDirX: spot.dx,
      patrolDirY: spot.dy,
      edgeId: spot.edgeId,
      orderIndex: placed.length,
    });
  }
  return placed;
}

/** 광장 또는 길 위에서만 걸을 수 있다 */
export function isWalkable(world: TopDownWorld, x: number, y: number): boolean {
  return isPointWalkable(world.pads, world.edges, x, y);
}

function closestPointOnSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): { x: number; y: number; dist: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return { x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

/** 누른 곳이 길 · 광장 가장자리 근처면 가장 가까운 걸을 수 있는 곳으로 */
export function resolveWalkGoal(world: TopDownWorld, gx: number, gy: number, snapTolerance = 42): [number, number] | null {
  if (isWalkable(world, gx, gy)) return [Math.round(gx), Math.round(gy)];
  let bestDist = Infinity;
  let bestPt: [number, number] | null = null;
  for (const pad of world.pads) {
    const d = Math.hypot(gx - pad.x, gy - pad.y);
    const over = d - pad.r;
    if (over <= snapTolerance && over < bestDist && d > 0.001) {
      bestDist = over;
      const r = Math.max(0, pad.r - 6);
      bestPt = [Math.round(pad.x + ((gx - pad.x) / d) * r), Math.round(pad.y + ((gy - pad.y) / d) * r)];
    }
  }
  for (const edge of world.edges) {
    const samples = edge.roadSamples;
    const halfW = edge.width / 2;
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i]!;
      const b = samples[i + 1]!;
      const cp = closestPointOnSegment(gx, gy, a[0], a[1], b[0], b[1]);
      const over = cp.dist - halfW;
      if (over <= snapTolerance && over < bestDist) {
        bestDist = over;
        if (cp.dist <= 0.001) bestPt = [Math.round(cp.x), Math.round(cp.y)];
        else {
          const inset = Math.max(0, halfW - 6);
          bestPt = [Math.round(cp.x + ((gx - cp.x) / cp.dist) * inset), Math.round(cp.y + ((gy - cp.y) / cp.dist) * inset)];
        }
      }
    }
  }
  return bestPt && isWalkable(world, bestPt[0], bestPt[1]) ? bestPt : null;
}

function isStraightLineWalkable(world: TopDownWorld, x1: number, y1: number, x2: number, y2: number, stepPx = 14): boolean {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist <= stepPx) return isWalkable(world, x2, y2);
  const steps = Math.ceil(dist / stepPx);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
  }
  return true;
}

/**
 * 누른 곳까지 걸어갈 길. 곧장 갈 수 있으면 바로, 아니면 길 샘플 · 광장 중심 그래프에서 최단 경로를 찾고
 * 불필요한 꺾임을 줄인다.
 */
export function findWalkPath(world: TopDownWorld, startX: number, startY: number, goalX: number, goalY: number): [number, number][] {
  const resolvedGoal = resolveWalkGoal(world, goalX, goalY);
  if (!resolvedGoal) return [];
  const [gx, gy] = resolvedGoal;
  if (Math.hypot(gx - startX, gy - startY) < 6) return [];
  if (isStraightLineWalkable(world, startX, startY, gx, gy)) return [[gx, gy]];

  const pts: [number, number][] = [];
  const adj: { to: number; w: number }[][] = [];
  const keyToIdx = new Map<string, number>();
  const addNode = (x: number, y: number): number => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const key = `${rx},${ry}`;
    const existing = keyToIdx.get(key);
    if (existing !== undefined) return existing;
    pts.push([rx, ry]);
    adj.push([]);
    keyToIdx.set(key, pts.length - 1);
    return pts.length - 1;
  };
  const addLink = (a: number, b: number) => {
    if (a === b) return;
    const w = Math.hypot(pts[b]![0] - pts[a]![0], pts[b]![1] - pts[a]![1]);
    adj[a]!.push({ to: b, w });
    adj[b]!.push({ to: a, w });
  };

  const padIndices = world.pads.map((pad) => addNode(pad.x, pad.y));
  for (const edge of world.edges) {
    let prevIdx = -1;
    for (const s of edge.roadSamples) {
      const curIdx = addNode(s[0], s[1]);
      if (prevIdx >= 0) addLink(prevIdx, curIdx);
      prevIdx = curIdx;
    }
    // 길 양 끝을 가까운 광장 중심과 잇는다
    for (const endPt of [edge.roadSamples[0], edge.roadSamples[edge.roadSamples.length - 1]]) {
      if (!endPt) continue;
      const eIdx = addNode(endPt[0], endPt[1]);
      for (const pIdx of padIndices) if (Math.hypot(pts[pIdx]![0] - endPt[0], pts[pIdx]![1] - endPt[1]) <= 150) addLink(eIdx, pIdx);
    }
  }

  const baseCount = pts.length;
  const startIdx = pts.length;
  pts.push([startX, startY]);
  adj.push([]);
  const goalIdx = pts.length;
  pts.push([gx, gy]);
  adj.push([]);

  const connectExternal = (extIdx: number, ex: number, ey: number) => {
    const candidates: { idx: number; dist: number }[] = [];
    for (let i = 0; i < baseCount; i++) {
      const dist = Math.hypot(pts[i]![0] - ex, pts[i]![1] - ey);
      if (dist <= 260) candidates.push({ idx: i, dist });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    let linked = 0;
    for (const c of candidates) {
      if (isStraightLineWalkable(world, ex, ey, pts[c.idx]![0], pts[c.idx]![1], 18)) {
        addLink(extIdx, c.idx);
        if (++linked >= 4) break;
      }
    }
    if (linked > 0) return;
    if (candidates[0]) { addLink(extIdx, candidates[0].idx); return; }
    let nearest = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < baseCount; i++) {
      const d = Math.hypot(pts[i]![0] - ex, pts[i]![1] - ey);
      if (d < nearestDist) { nearestDist = d; nearest = i; }
    }
    if (nearest >= 0) addLink(extIdx, nearest);
  };
  connectExternal(startIdx, startX, startY);
  connectExternal(goalIdx, gx, gy);

  // 다익스트라
  const n = pts.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);
  dist[startIdx] = 0;
  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) if (!visited[i] && dist[i]! < best) { best = dist[i]!; u = i; }
    if (u === -1 || u === goalIdx) break;
    visited[u] = 1;
    for (const e of adj[u]!) {
      const nd = best + e.w;
      if (nd < dist[e.to]!) { dist[e.to] = nd; prev[e.to] = u; }
    }
  }
  if (prev[goalIdx] === -1) return [];

  const rawPath: [number, number][] = [];
  for (let cur = goalIdx; cur !== -1; cur = prev[cur]!) rawPath.push(pts[cur]!);
  rawPath.reverse();

  // 시작점을 빼고, 곧장 갈 수 있는 구간은 건너뛴다
  const smoothed: [number, number][] = [];
  let anchorIdx = 0;
  while (anchorIdx < rawPath.length - 1) {
    let nextIdx = anchorIdx + 1;
    const anchor = rawPath[anchorIdx]!;
    for (let probe = rawPath.length - 1; probe > anchorIdx + 1; probe--) {
      const target = rawPath[probe]!;
      if (isStraightLineWalkable(world, anchor[0], anchor[1], target[0], target[1], 16)) { nextIdx = probe; break; }
    }
    smoothed.push(rawPath[nextIdx]!);
    anchorIdx = nextIdx;
  }
  return smoothed;
}
