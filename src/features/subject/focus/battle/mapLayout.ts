/**
 * 생명과학 전 챕터(7·8·9·12·13장) 유기적 비대칭 도식화 탑뷰 월드 레이아웃.
 * - 기계적 대칭(일직선/방사형 바퀴)을 쓰지 않고, "전교 1등의 도식화 필기 노트"처럼
 *   실제 개념 간 인과(→)·대비(↔)·분기(├)·줌인(↓) 관계를 2D 좌표와 바닥 관계 라벨로 설계한다.
 * - 각 구역 프레임, 관계 화살표, 자동 빈각도 포탈 배치, 폴리라인 보행 판정, 이웃 관계 조회를 제공한다.
 */
import type { FocusNode } from '../types';
import { canonicalNodeId } from './adapter';
import { CHAPTER_BATTLE_PACKS } from './data';
import { NODE_MAP_VISUALS } from './data/nodeProps';
import type { NodeMobSpec } from './types';

export type EdgeKind = 'causal' | 'compare' | 'branch' | 'zoom';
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

export function defaultMotifForChapter(chapterNumber: number): BiomeMotif {
  if (chapterNumber === 8) return 'geologic-strata';
  if (chapterNumber === 9) return 'origin-cells';
  if (chapterNumber === 12) return 'neuron-wave';
  if (chapterNumber === 13) return 'circulation-loop';
  return 'evolution-timeline';
}

/** 전 챕터 통일된 차분한 딥 슬레이트 바탕(장별 과도한 색 충돌 제거) */
export function chapterViewportGradient(chapterNumber?: number): string {
  void chapterNumber;
  return 'linear-gradient(160deg, #080d19 0%, #0d1526 52%, #080e1a 100%)';
}

export interface MapRegion {
  id: string;
  title: string;
  subtitle: string;
  tone: RegionTone;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 구역 배경에 깔리는 큰 그림 도식 모티프 */
  motif: BiomeMotif;
}

export interface MapEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: EdgeKind;
  /** 바닥 통로 위에 표시되는 "왜 이 개념으로 이어지는지" 관계 라벨 */
  label: string;
  /** 꺾임/곡선을 위한 경유 좌표 (없으면 직선) */
  via?: [number, number];
  /** 보행 도로 폭 */
  width: number;
  /** 시작→끝 폴리라인 제어점 */
  points: [number, number][];
  /** 유기적 굽은 도로 렌더링 및 실제 보행 충돌에 공통으로 쓰는 곡선 샘플 점들 */
  roadSamples: [number, number][];
  /** 라벨 중앙 좌표 */
  labelX: number;
  labelY: number;
}

export interface MapPad {
  id: string;
  x: number;
  y: number;
  r: number;
  kind: 'node' | 'final';
  tone: RegionTone;
}

export interface MapBoard {
  /** 정규화된 챕터 개념 ID (예: '7-fixed-world') — 레이아웃·몹·도감·배틀 키 공통 기준 */
  nodeId: string;
  /** buildChapterUnit이 생성한 원본 FocusNode ID (예: 'unitUuid:7-fixed-world') — quizMap 조회용 */
  rawNodeId: string;
  node: FocusNode;
  unitLabel: string;
  orderNum: number;
  x: number;
  y: number;
  /** 개념 나무 게시판 위치 (광장 한쪽에 정갈하게 배치) */
  signX: number;
  signY: number;
  /** 돌아다니는 개념 몹의 활동 중심점 (게시판 반대쪽 열린 광장) */
  mobHomeX: number;
  mobHomeY: number;
  portalX: number;
  portalY: number;
  regionId: string;
  regionTitle: string;
  motif: MapRegion['motif'];
  tone: RegionTone;
  /** 큰 그림에서 이 개념이 맡는 한 줄 역할 */
  macroRole: string;
}

/** 챕터별 컨셉에 맞는 길 안내 가이드 NPC 종류 */
export type GuideKind = 'finch' | 'ammonite' | 'microbe' | 'neuron' | 'rbc';

export function guideKindForChapter(chapterNumber: number): GuideKind {
  if (chapterNumber === 8) return 'ammonite';
  if (chapterNumber === 9) return 'microbe';
  if (chapterNumber === 12) return 'neuron';
  if (chapterNumber === 13) return 'rbc';
  return 'finch';
}

/** 챕터 컨셉에 맞춘 구역 입구·갈림길 가이드 NPC */
export interface ChapterGuideNpc {
  id: string;
  regionId: string;
  guideKind: GuideKind;
  name: string;
  accentColor: string;
  x: number;
  y: number;
  regionTitle: string;
  greeting: string;
  pathHint: string;
  anchorNodeId: string;
}

export interface FieldPickup {
  id: string;
  nodeId: string;
  nodeTitle: string;
  unitLabel: string;
  x: number;
  y: number;
  emoji: string;
  name: string;
  /** 시험 범위 내 상세 설명 (원본 항목의 핵심 내용 그대로) */
  hint: string;
  /** 관련 시험 함정 1줄 (있을 때) */
  trap?: string;
  xp: number;
}

/** 길목(도로) 위에 배치되는 개별 개념 몹 */
export interface WorldMob {
  /** 고유 몹 ID (예: '7-early-evidence:0') */
  id: string;
  /** 소속 개념 노드 ID */
  nodeId: string;
  name: string;
  focusLabel: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor: string;
  conceptKeys: string[];
  /** 길목에서 말 걸었을 때 1줄 반말 대사 */
  encounterLine: string;
  /** 격파했을 때 1줄 반말 대사 */
  defeatLine: string;
  /** 길목 위 기준 좌표 */
  homeX: number;
  homeY: number;
  /** 길목 방향 단위 벡터 (길 위를 따라 순찰) */
  patrolDirX: number;
  patrolDirY: number;
  edgeId: string;
  orderIndex: number;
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
  guides: ChapterGuideNpc[];
  pickups: FieldPickup[];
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
  nodes: FocusNode[];
}

interface NodeSlot {
  x: number;
  y: number;
  regionId: string;
  macroRole: string;
}

interface EdgeSpec {
  from: string;
  to: string;
  kind: EdgeKind;
  label: string;
  via?: [number, number];
  /** 보행 가능한 주 통로가 아닌 보조 대비선이면 false (기본 true) */
  walkable?: boolean;
}

interface ChapterBlueprint {
  width: number;
  height: number;
  regions: MapRegion[];
  nodes: Record<string, NodeSlot>;
  edges: EdgeSpec[];
  finalPortal: { x: number; y: number; title: string };
}

export const FINAL_NODE_ID = '__FINAL__';
const PICKUP_EMOJIS = ['💎', '📜', '🧪', '🪶', '🧭', '🧬', '⚖️', '🌟', '🔬', '⚡'];

/** 노드 간 이동 길목과 탐험 호흡을 넉넉하게 넓히는 월드 확장 배율 */
const WORLD_SCALE_X = 1.68;
const WORLD_SCALE_Y = 1.56;
const NODE_PAD_RADIUS = 108;
const FINAL_PAD_RADIUS = 136;

function scaleBlueprint(bp: ChapterBlueprint): ChapterBlueprint {
  const sx = (v: number) => Math.round(v * WORLD_SCALE_X);
  const sy = (v: number) => Math.round(v * WORLD_SCALE_Y);
  const nodes: Record<string, NodeSlot> = {};
  for (const [id, slot] of Object.entries(bp.nodes)) {
    nodes[id] = { ...slot, x: sx(slot.x), y: sy(slot.y) };
  }
  return {
    width: sx(bp.width),
    height: sy(bp.height),
    regions: bp.regions.map((r) => ({
      ...r,
      x: sx(r.x),
      y: sy(r.y),
      w: sx(r.w),
      h: sy(r.h),
    })),
    nodes,
    edges: bp.edges.map((e) => (e.via ? { ...e, via: [sx(e.via[0]), sy(e.via[1])] } : e)),
    finalPortal: {
      ...bp.finalPortal,
      x: sx(bp.finalPortal.x),
      y: sy(bp.finalPortal.y),
    },
  };
}

function stripMd(text: string): string {
  return text.replace(/\\([\\`*_~|<>[\]$=#])/g, '$1').replace(/[*=`]/g, '').trim();
}

/** 챕터별 유기적 비대칭 도식 블루프린트 (7·8·9·12·13장) */
const CHAPTER_BLUEPRINTS: Record<number, ChapterBlueprint> = {
  // ═══════════════════════════════════════════════════════════════
  // 7장: 진화 사상과 소진화 (21개 노드)
  // ═══════════════════════════════════════════════════════════════
  7: {
    width: 2540,
    height: 1860,
    regions: [
      {
        id: 'ch7-p1',
        title: '진화 사상의 발전',
        subtitle: '고정된 자연 → 관찰 단서 → 지질시간·비글호 → 자연선택 → 계통수 · 현대적 종합론 · 진화 증거',
        tone: 'blue',
        x: 70,
        y: 55,
        w: 2390,
        h: 690,
        motif: 'evolution-timeline',
      },
      {
        id: 'ch7-p2a',
        title: '개체군 변이와 하디–바인베르그 평형',
        subtitle: '개체군 줌인 → 변이 ↔ 원천 → 유전자 풀·빈도(N vs 2N) → p²+2pq+q²=1 → 평형 5조건',
        tone: 'teal',
        x: 70,
        y: 830,
        w: 1290,
        h: 950,
        motif: 'gene-pool',
      },
      {
        id: 'ch7-p2b',
        title: '평형을 깨는 요인과 변이 유지',
        subtitle: '돌연변이·확산 / 유전적 부동 / 자연선택 3양식 / 성선택·근친교배 → 변이 유지',
        tone: 'purple',
        x: 1390,
        y: 830,
        w: 1090,
        h: 950,
        motif: 'phylogeny-tree',
      },
    ],
    nodes: {
      '7-fixed-world': { x: 230, y: 260, regionId: 'ch7-p1', macroRole: '출발점: 변하지 않는 고정 위계와 과학 혁명의 균열' },
      '7-early-evidence': { x: 580, y: 205, regionId: 'ch7-p1', macroRole: '대륙 분포·흔적기관·지층 화석으로 고정설 흔들기' },
      '7-early-theories': { x: 940, y: 265, regionId: 'ch7-p1', macroRole: '라마르크 변화 가설 vs 허튼·라이엘의 긴 지질 시간' },
      '7-beagle': { x: 1300, y: 205, regionId: 'ch7-p1', macroRole: '남미 화석·대륙 친연성·갈라파고스 섬별 고립 검증' },
      '7-darwin-selection': { x: 1660, y: 265, regionId: 'ch7-p1', macroRole: '핵심 원리: 기존 유전변이 → 생존·번식 차이 → 개체군 진화' },
      '7-tree-of-life': { x: 2120, y: 195, regionId: 'ch7-p1', macroRole: '선택 축적이 만드는 공통조상과 계통수 분기' },
      '7-synthesis': { x: 1340, y: 585, regionId: 'ch7-p1', macroRole: '개체군 유전학 관문: 다윈 자연선택 + 멘델 유전학 통합' },
      '7-evidence-observations': { x: 1830, y: 500, regionId: 'ch7-p1', macroRole: '관찰·화석·분포 증거: DDT 저항성·시조새·역사생물지리' },
      '7-evidence-homology': { x: 2240, y: 605, regionId: 'ch7-p1', macroRole: '상동성 증거: 상동뼈·초기 배아·시토크롬 c 서열' },

      '7-microevolution': { x: 255, y: 1015, regionId: 'ch7-p2a', macroRole: '개체군 줌인: 세대 간 대립유전자 빈도 변화 기준' },
      '7-variation-form': { x: 605, y: 970, regionId: 'ch7-p2a', macroRole: '진화의 재료 ①: 정량적(연속) vs 정성적(불연속·다형성)' },
      '7-variation-source': { x: 605, y: 1295, regionId: 'ch7-p2a', macroRole: '진화의 재료 ②: 돌연변이(생성) vs 교차·재조합(조합 변경)' },
      '7-frequency': { x: 945, y: 1125, regionId: 'ch7-p2a', macroRole: '정량화 ①: 유전자 풀 · 개체 분모 N vs 사본 분모 2N' },
      '7-hardy-weinberg-matrix': { x: 945, y: 1470, regionId: 'ch7-p2a', macroRole: '정량화 ②: 무작위 교배 기준 모형 p² + 2pq + q² = 1' },
      '7-equilibrium': { x: 1255, y: 1585, regionId: 'ch7-p2a', macroRole: '평형 기준선: 5가지 가정과 관측≠예상 이탈 판정' },

      '7-mechanisms': { x: 1555, y: 1230, regionId: 'ch7-p2b', macroRole: '소진화 허브: 평형 5조건이 깨질 때 작동하는 5요인' },
      '7-origin-and-flow': { x: 1945, y: 950, regionId: 'ch7-p2b', macroRole: '분기 ① 생성·유입: 돌연변이 vs 유전자 확산' },
      '7-drift': { x: 2235, y: 1135, regionId: 'ch7-p2b', macroRole: '분기 ② 우연 표본: 병목 효과 vs 창시자 효과' },
      '7-selection-patterns': { x: 2010, y: 1365, regionId: 'ch7-p2b', macroRole: '분기 ③ 적응도: 방향성 · 안정화 · 분단성 선택' },
      '7-mating': { x: 1645, y: 1610, regionId: 'ch7-p2b', macroRole: '분기 ④ 비무작위 짝: 성선택 · 근친교배(동형↑)' },
      '7-maintained-variation': { x: 2025, y: 1685, regionId: 'ch7-p2b', macroRole: '마무리 기작: 2배체성·평형다형성·중립변이로 변이 유지' },
    },
    edges: [
      { from: '7-fixed-world', to: '7-early-evidence', kind: 'causal', label: '관찰 단서로 균열' },
      { from: '7-early-evidence', to: '7-early-theories', kind: 'causal', label: '라마르크 vs 지질시간' },
      { from: '7-early-theories', to: '7-beagle', kind: 'causal', label: '긴 지질 시간 제공' },
      { from: '7-beagle', to: '7-darwin-selection', kind: 'causal', label: '관찰 → 자연선택 추론' },
      { from: '7-darwin-selection', to: '7-tree-of-life', kind: 'branch', label: '선택 축적 → 계통 분기' },
      { from: '7-darwin-selection', to: '7-synthesis', kind: 'branch', label: '+ 멘델 유전학 합류' },
      { from: '7-synthesis', to: '7-evidence-observations', kind: 'branch', label: '관찰·화석·분포 증거' },
      { from: '7-synthesis', to: '7-evidence-homology', kind: 'branch', label: '뼈·배아·분자 상동성', via: [1790, 650] },
      { from: '7-evidence-observations', to: '7-evidence-homology', kind: 'compare', label: '외부 증거 ↔ 내부 상동' },
      { from: '7-synthesis', to: '7-microevolution', kind: 'zoom', label: '개체군 하나로 줌인 🔬', via: [770, 790] },
      { from: '7-microevolution', to: '7-variation-form', kind: 'causal', label: '빈도 변화의 재료: 변이' },
      { from: '7-variation-form', to: '7-variation-source', kind: 'compare', label: '표현형 형태 ↔ 유전 원천' },
      { from: '7-variation-source', to: '7-frequency', kind: 'causal', label: '변이를 숫자로 (N vs 2N)' },
      { from: '7-frequency', to: '7-hardy-weinberg-matrix', kind: 'causal', label: '배우자 조합 p²:2pq:q²' },
      { from: '7-hardy-weinberg-matrix', to: '7-equilibrium', kind: 'causal', label: '평형 5조건 · 이탈 판정' },
      { from: '7-equilibrium', to: '7-mechanisms', kind: 'causal', label: '평형 5조건 이탈 시' },
      { from: '7-mechanisms', to: '7-origin-and-flow', kind: 'branch', label: '① 생성(돌연변이)·유입(확산)' },
      { from: '7-mechanisms', to: '7-drift', kind: 'branch', label: '② 우연한 표본: 부동' },
      { from: '7-mechanisms', to: '7-selection-patterns', kind: 'branch', label: '③ 적응도: 선택 3양식' },
      { from: '7-mechanisms', to: '7-mating', kind: 'branch', label: '④ 비무작위: 성선택·근친' },
      { from: '7-mating', to: '7-maintained-variation', kind: 'zoom', label: '드러난 열성 → 변이 유지' },
      { from: '7-selection-patterns', to: '7-maintained-variation', kind: 'compare', label: '이형접합 이점 ↔ 선택' },
      { from: '7-selection-patterns', to: FINAL_NODE_ID, kind: 'zoom', label: '7장 총결산' },
      { from: '7-maintained-variation', to: FINAL_NODE_ID, kind: 'causal', label: '최종 관문' },
    ],
    finalPortal: { x: 2345, y: 1500, title: '다윈-하디 대군주' },
  },

  // ═══════════════════════════════════════════════════════════════
  // 8장: 종분화와 대진화 (20개 노드)
  // ═══════════════════════════════════════════════════════════════
  8: {
    width: 2540,
    height: 1820,
    regions: [
      {
        id: 'ch8-p1',
        title: '8.1 종분화 · 하나의 유전자 풀이 둘로 갈라지는 과정',
        subtitle: '종 개념 3기준 → 지역 아종 → 수정란 경계(접합 전 5관문 ↔ 접합 후 3실패) → 지리 무대(이소/동소·배수성)',
        tone: 'teal',
        x: 70,
        y: 55,
        w: 2400,
        h: 615,
        motif: 'speciation-split',
      },
      {
        id: 'ch8-p2',
        title: '8.2 고생물학과 대진화 · 지질 시간 위의 생물사',
        subtitle: '화석 → 상대/절대 연대 → 판 이동 → 수렴진화 ↔ 말 분기 · 점진/단속 · 적응방산/대멸종 → Evo-Devo',
        tone: 'amber',
        x: 70,
        y: 745,
        w: 1510,
        h: 1010,
        motif: 'geologic-strata',
      },
      {
        id: 'ch8-p3',
        title: '8.3 생물의 분류와 계통 · 진화사의 지도',
        subtitle: '진화사 재건 vs 분류학 → 린네 이명법·계급 / 형태·행동형질 → 분자계통학·세 영역 → 8장 결전',
        tone: 'purple',
        x: 1620,
        y: 745,
        w: 850,
        h: 1010,
        motif: 'phylogeny-tree',
      },
    ],
    nodes: {
      '8-species-concepts': { x: 235, y: 345, regionId: 'ch8-p1', macroRole: '출발점: 형태·생물학적(생식 격리)·계통발생적 세 종 기준' },
      '8-subspecies': { x: 585, y: 345, regionId: 'ch8-p1', macroRole: '전환점: 교배가 남은 아종에서 생식적 격리(종분화)로' },
      '8-isolation-overview': { x: 960, y: 345, regionId: 'ch8-p1', macroRole: '경계선: 수정란 형성 전(접합 전) vs 후(접합 후) RIM' },
      '8-prezygotic': { x: 1355, y: 195, regionId: 'ch8-p1', macroRole: '격리 ①: 생태·시간·행동·기계·배우자 다섯 관문' },
      '8-postzygotic': { x: 1355, y: 505, regionId: 'ch8-p1', macroRole: '격리 ②: 잡종 생존불능·불임(노새)·F₂ 붕괴' },
      '8-geography': { x: 1795, y: 300, regionId: 'ch8-p1', macroRole: '공간 무대: 파나마 이소적(장벽 O) vs 사과파리 동소적(장벽 X)' },
      '8-polyploidy': { x: 2225, y: 465, regionId: 'ch8-p1', macroRole: '즉각 동소 격리: 4배체(2벌)×2배체(1벌) → 3배체 불임' },

      '8-fossils': { x: 255, y: 960, regionId: 'ch8-p2', macroRole: '과거의 창: 화석 보존 조건과 직접 관찰 vs 간접 추론' },
      '8-geological-time': { x: 625, y: 870, regionId: 'ch8-p2', macroRole: '시간축 ①: 지층 순서 상대 연대와 4대 지질시대 흐름' },
      '8-half-life': { x: 625, y: 1200, regionId: 'ch8-p2', macroRole: '시간축 ②: 방사성 동위원소 반감기 절대 연대 계산' },
      '8-plate-tectonics': { x: 1020, y: 880, regionId: 'ch8-p2', macroRole: '지구 무대 변화: 판게아 분열 → 해류·기후·생물 분포 이동' },
      '8-convergence': { x: 1405, y: 920, regionId: 'ch8-p2', macroRole: '판정 기준: 먼 계통의 독립 적응(수렴·상사) vs 공통 기원(상동)' },
      '8-horse': { x: 1005, y: 1255, regionId: 'ch8-p2', macroRole: '대진화 형태: 단선이 아닌 말의 가지치기 분기 진화' },
      '8-tempo': { x: 625, y: 1545, regionId: 'ch8-p2', macroRole: '대진화 속도: 점진주의 완만 변화 ↔ 단속평형 정체·급변' },
      '8-diversity': { x: 1055, y: 1600, regionId: 'ch8-p2', macroRole: '대진화 변동: 5대 대멸종(감소) → 빈 적응대 → 적응방산(회복)' },
      '8-evo-devo': { x: 1435, y: 1485, regionId: 'ch8-p2', macroRole: '형태 급변 열쇠: 호미오·Hox 전사인자 발현 위치·시기 변화' },

      '8-systematics': { x: 1835, y: 970, regionId: 'ch8-p3', macroRole: '계통생물학 허브: 진화사 재건(계통수) ↔ 분류학(동정·명명·배열)' },
      '8-linnaeus': { x: 2265, y: 925, regionId: 'ch8-p3', macroRole: '분류 체계: 이명법(속명+종소명)과 영역→종 포함 계급' },
      '8-characters': { x: 1845, y: 1320, regionId: 'ch8-p3', macroRole: '계통 단서 ①: 형태형질(화석) ↔ 행동형질(나무개구리 울음)' },
      '8-molecular-phylogeny': { x: 2255, y: 1330, regionId: 'ch8-p3', macroRole: '계통 단서 ②: PCR·rRNA 서열 정렬 → 세균·고세균·진핵 세 영역' },
    },
    edges: [
      { from: '8-species-concepts', to: '8-subspecies', kind: 'causal', label: '지역 분화 → 아종·종분화' },
      { from: '8-subspecies', to: '8-isolation-overview', kind: 'causal', label: '유전자 풀 끊는 RIM' },
      { from: '8-isolation-overview', to: '8-prezygotic', kind: 'branch', label: '수정란 전 차단 (5관문)' },
      { from: '8-isolation-overview', to: '8-postzygotic', kind: 'branch', label: '수정란 후 저하 (3실패)' },
      { from: '8-prezygotic', to: '8-postzygotic', kind: 'compare', label: '접합 전 ↔ 접합 후' },
      { from: '8-prezygotic', to: '8-geography', kind: 'causal', label: '격리의 지리적 무대' },
      { from: '8-postzygotic', to: '8-geography', kind: 'causal', label: '재접촉 시 격리 확인' },
      { from: '8-geography', to: '8-polyploidy', kind: 'zoom', label: '장벽 없는 즉각 격리' },
      { from: '8-geography', to: '8-fossils', kind: 'zoom', label: '긴 지질 시간으로 줌아웃 ⏳', via: [1040, 695] },
      { from: '8-fossils', to: '8-geological-time', kind: 'branch', label: '지층 순서: 상대 연대' },
      { from: '8-fossils', to: '8-half-life', kind: 'branch', label: '반감기: 절대 연대' },
      { from: '8-geological-time', to: '8-half-life', kind: 'compare', label: '선후 관계 ↔ 절대 연수' },
      { from: '8-geological-time', to: '8-plate-tectonics', kind: 'causal', label: '시대별 대륙 이동' },
      { from: '8-plate-tectonics', to: '8-convergence', kind: 'causal', label: '유사 환경 → 독립 적응' },
      { from: '8-geological-time', to: '8-horse', kind: 'branch', label: '계통의 분기 양상' },
      { from: '8-horse', to: '8-tempo', kind: 'compare', label: '변화 속도: 점진 ↔ 단속' },
      { from: '8-tempo', to: '8-diversity', kind: 'causal', label: '대멸종 → 빈 지위 → 방산' },
      { from: '8-horse', to: '8-diversity', kind: 'causal', label: '멸종과 분화의 큰 흐름' },
      { from: '8-diversity', to: '8-evo-devo', kind: 'zoom', label: '체형 급변의 Hox 조절' },
      { from: '8-convergence', to: '8-systematics', kind: 'zoom', label: '상동 단서로 계통 재건 🌳' },
      { from: '8-evo-devo', to: '8-characters', kind: 'causal', label: '발생·형태·행동 형질' },
      { from: '8-systematics', to: '8-linnaeus', kind: 'branch', label: '동정·명명·분류계급' },
      { from: '8-systematics', to: '8-characters', kind: 'branch', label: '형태·행동 형질 비교' },
      { from: '8-characters', to: '8-molecular-phylogeny', kind: 'causal', label: '서열 정렬 → 세 영역' },
      { from: '8-molecular-phylogeny', to: FINAL_NODE_ID, kind: 'zoom', label: '8장 종합 결전' },
    ],
    finalPortal: { x: 2150, y: 1625, title: '판게아 계통수룡' },
  },

  // ═══════════════════════════════════════════════════════════════
  // 9장: 생물다양성: 원핵생물과 진핵생물 (36개 노드 — 생명의 거대 계통수!)
  // ═══════════════════════════════════════════════════════════════
  9: {
    width: 3420,
    height: 2440,
    regions: [
      {
        id: 'ch9-r1',
        title: '9.1 생명의 기원 · 분자 → 세포 → O₂ → 공생 진핵',
        subtitle: '원시 유기분자 → 막·리보자임 → H₂O 광합성(O₂) → 막 함입 + 세포내공생(미토콘드리아·엽록체)',
        tone: 'amber',
        x: 65,
        y: 55,
        w: 1320,
        h: 415,
        motif: 'origin-cells',
      },
      {
        id: 'ch9-r2',
        title: '9.2 원핵생물과 바이러스 · 세 영역과 비세포 경계',
        subtitle: '원핵 구조·세 영역 → 영양 2×2 · 진정세균(독소/항생제) ↔ 고세균 ↔ 영역 밖 바이러스(항바이러스)',
        tone: 'blue',
        x: 1430,
        y: 55,
        w: 1670,
        h: 620,
        motif: 'phylogeny-tree',
      },
      {
        id: 'ch9-r3',
        title: '9.3 원생생물 · 식물·균류·동물로 뻗는 진핵 허브',
        subtitle: '원생생물 특수 소기관 → 유굴·피하낭·이형편모 ↔ 원시색소체(녹조→식물) · 후편모(균류·동물)',
        tone: 'teal',
        x: 65,
        y: 520,
        w: 1000,
        h: 615,
        motif: 'kingdom-branch',
      },
      {
        id: 'ch9-r4',
        title: '9.4 식물 · 녹조류에서 육상으로(비관다발 → 관다발 → 종자 → 꽃)',
        subtitle: '육상 형질 ↔ 세대교번 → 선태(배우체↑) → 양치(+관다발) → 겉씨(+종자) → 속씨(+꽃·열매·중복수정)',
        tone: 'green',
        x: 65,
        y: 1195,
        w: 970,
        h: 1175,
        motif: 'evolution-timeline',
      },
      {
        id: 'ch9-r5',
        title: '9.5 균류 · 후편모 ① 세포외 소화와 공생',
        subtitle: '키틴 균사·흡수 → 지의류(광합성) vs 균근(뿌리) / 포자 구조 5문 분류',
        tone: 'purple',
        x: 1110,
        y: 725,
        w: 840,
        h: 600,
        motif: 'kingdom-branch',
      },
      {
        id: 'ch9-r6',
        title: '9.6 동물 · 후편모 ② 몸 설계 분기 → 선구 vs 후구 → 척추·양막·영장류',
        subtitle: '몸 설계 6기준 → 해면(측생) · 자포/유즐(방사) · 선구(연체/환형↔탈피) · 후구(극피→척삭→유악→양서→양막→포유→영장)',
        tone: 'rose',
        x: 1095,
        y: 1385,
        w: 2260,
        h: 985,
        motif: 'animal-bodyplan',
      },
    ],
    nodes: {
      // 9.1
      'ch9-a01': { x: 220, y: 245, regionId: 'ch9-r1', macroRole: '출발: 원시 지구 무기물 → 유기분자(밀러·유레이·열수구·운석)' },
      'ch9-b01': { x: 540, y: 245, regionId: 'ch9-r1', macroRole: '세포 조립: 탈수축합 거대분자·인지질 소낭·ATP·리보자임' },
      'ch9-b06': { x: 875, y: 245, regionId: 'ch9-r1', macroRole: '대기 전환: 원핵 H₂O 광합성 → O₂ 방출(스트로마톨라이트)' },
      'ch9-c01': { x: 1215, y: 290, regionId: 'ch9-r1', macroRole: '진핵 탄생: 막 함입(핵막·소포체) + 세포내공생(미토·엽록체)' },

      // 9.2
      'ch9-d01': { x: 1645, y: 215, regionId: 'ch9-r2', macroRole: '원핵 설계: 핵양체·플라스미드·세 영역(펩티도글리칸 유무)' },
      'ch9-d03': { x: 1645, y: 540, regionId: 'ch9-r2', macroRole: '영양 2×2: 탄소원(CO₂/유기) × 에너지원(빛/화학)' },
      'ch9-e01': { x: 2050, y: 200, regionId: 'ch9-r2', macroRole: '진정세균 무리: 프로테오·녹색·남세균·그람양성·클라미디아' },
      'ch9-f01': { x: 2050, y: 530, regionId: 'ch9-r2', macroRole: '고세균 영역: 워즈 rRNA 분리·가지 친 막 지질·3문' },
      'ch9-e03': { x: 2455, y: 220, regionId: 'ch9-r2', macroRole: '세균 대 인간: 외독소(단백질) vs 내독소(LPS) · 항생제 내성' },
      'ch9-g01': { x: 2480, y: 545, regionId: 'ch9-r2', macroRole: '비세포 바이러스: DNA/RNA 유전체 + 캡시드 + (일부) 지질 외피' },
      'ch9-g04': { x: 2910, y: 500, regionId: 'ch9-r2', macroRole: '감염·치료: 항생제 X · 특정 단계 표적 항바이러스제' },

      // 9.3
      'ch9-h01': { x: 845, y: 690, regionId: 'ch9-r3', macroRole: '원생생물 기본: 수축포(물)·식포(소화)·위족(이동)·생태 생산' },
      'ch9-i01': { x: 355, y: 745, regionId: 'ch9-r3', macroRole: '원생 3무리: 유굴(수면병)·피하낭(말라리아)·이형편모(갈조류)' },
      'ch9-i04': { x: 695, y: 1005, regionId: 'ch9-r3', macroRole: '3대 왕국 분기점: 녹조류(→식물) · 후편모(→균류·동물)' },

      // 9.4 식물
      'ch9-j01': { x: 270, y: 1380, regionId: 'ch9-r4', macroRole: '육상화 ①: 큐티클·기공·목질소 · 관다발이 종자보다 먼저' },
      'ch9-j04': { x: 700, y: 1380, regionId: 'ch9-r4', macroRole: '육상화 ②: 세대교번(감수분열=포자, 배우자=유사분열)' },
      'ch9-k01': { x: 270, y: 1730, regionId: 'ch9-r4', macroRole: '1단계 선태: 비관다발·헛뿌리·배우체 우세' },
      'ch9-l01': { x: 690, y: 1765, regionId: 'ch9-r4', macroRole: '2단계 양치: 관다발 O · 종자 X · 포자체 우세 전환' },
      'ch9-m01': { x: 325, y: 2145, regionId: 'ch9-r4', macroRole: '3단계 겉씨: 꽃가루받이·밑씨→종자(외부 물 의존↓)' },
      'ch9-n01': { x: 785, y: 2180, regionId: 'ch9-r4', macroRole: '4단계 속씨: 중복수정(배+배젖)·씨방→열매·수분 공진화' },

      // 9.5 균류
      'ch9-o01': { x: 1325, y: 1005, regionId: 'ch9-r5', macroRole: '균류 기본: 키틴 세포벽·균사체·세포외 소화 후 흡수' },
      'ch9-o04': { x: 1745, y: 880, regionId: 'ch9-r5', macroRole: '균류 공생: 지의류(광합성 파트너) ↔ 균근(식물 뿌리)' },
      'ch9-p01': { x: 1745, y: 1195, regionId: 'ch9-r5', macroRole: '균류 5문: 호상·접합·주균(수지상 균근)·자낭·담자균문' },

      // 9.6 동물
      'ch9-q01': { x: 1265, y: 1585, regionId: 'ch9-r6', macroRole: '동물 공통: 다세포·세포벽 X·섭취형 종속영양·감각/운동' },
      'ch9-r01': { x: 1615, y: 1595, regionId: 'ch9-r6', macroRole: '동물 분기 허브: 조직·배엽·대칭·체강·원구 운명·체절' },
      'ch9-s01': { x: 1265, y: 1945, regionId: 'ch9-r6', macroRole: '가지 ① 측생동물: 해면(소공→깃세포→대공 · 조직 X)' },
      'ch9-t01': { x: 1615, y: 1965, regionId: 'ch9-r6', macroRole: '가지 ② 방사대칭: 자포(해파리·2배엽) ↔ 유즐(빗해파리)' },
      'ch9-u01': { x: 1965, y: 1965, regionId: 'ch9-r6', macroRole: '가지 ③ 선구-촉수담륜자: 연체(외투막) ↔ 환형(반복 체절)' },
      'ch9-v01': { x: 2290, y: 2205, regionId: 'ch9-r6', macroRole: '가지 ③ 선구-탈피동물: 선형(체절 X) ↔ 절지(키틴·체절 O)' },
      'ch9-w01': { x: 2010, y: 1565, regionId: 'ch9-r6', macroRole: '가지 ④ 후구-무척추: 극피동물(좌우 유생→2차 방사 성체)' },
      'ch9-x01': { x: 2360, y: 1535, regionId: 'ch9-r6', macroRole: '척삭 계통: 5특징 · 무척추(피낭·창고기) → 척추동물' },
      'ch9-y01': { x: 2710, y: 1505, regionId: 'ch9-r6', macroRole: '유악어류: 경첩식 턱 · 연골·조기 vs 육기류(근육·뼈 지느러미)' },
      'ch9-z01': { x: 2990, y: 1690, regionId: 'ch9-r6', macroRole: '육상 상륙: 양서류(습한 피부 기체교환 · 물 의존 번식)' },
      'ch9-aa01': { x: 2630, y: 1890, regionId: 'ch9-r6', macroRole: '육상 독립: 양막란 · 측두공(단궁=포유, 쌍궁=조류·파충)' },
      'ch9-ab01': { x: 2640, y: 2210, regionId: 'ch9-r6', macroRole: '포유류 3발생: 단공류(알)·유대류(육아낭)·태반류' },
      'ch9-ac01': { x: 2985, y: 2210, regionId: 'ch9-r6', macroRole: '영장류·사람류: 진원류>유인원류 · 직립보행·현대인 기원' },
    },
    edges: [
      { from: 'ch9-a01', to: 'ch9-b01', kind: 'causal', label: '농축·막·정보 조립' },
      { from: 'ch9-b01', to: 'ch9-b06', kind: 'causal', label: 'H₂O 광합성 → O₂ 방출' },
      { from: 'ch9-b06', to: 'ch9-c01', kind: 'causal', label: '막 함입 + 세포내공생' },
      { from: 'ch9-b06', to: 'ch9-d01', kind: 'zoom', label: '원핵 다양성과 세 영역', via: [1280, 120] },
      { from: 'ch9-d01', to: 'ch9-d03', kind: 'zoom', label: '영양 대사 2×2' },
      { from: 'ch9-d01', to: 'ch9-e01', kind: 'branch', label: '펩티도글리칸 O: 진정세균' },
      { from: 'ch9-d01', to: 'ch9-f01', kind: 'branch', label: 'rRNA 분기: 고세균' },
      { from: 'ch9-e01', to: 'ch9-e03', kind: 'causal', label: '독소와 항생제 내성' },
      { from: 'ch9-e03', to: 'ch9-g01', kind: 'compare', label: '세균 ↔ 영역 밖 바이러스' },
      { from: 'ch9-g01', to: 'ch9-g04', kind: 'causal', label: '감염 단계 표적 치료' },
      { from: 'ch9-c01', to: 'ch9-h01', kind: 'zoom', label: '진핵 다양성 폭발' },
      { from: 'ch9-h01', to: 'ch9-i01', kind: 'branch', label: '유굴·피하낭·이형편모' },
      { from: 'ch9-h01', to: 'ch9-i04', kind: 'branch', label: '식물·균류·동물 근연군' },
      // 3대 왕국 분기
      { from: 'ch9-i04', to: 'ch9-j01', kind: 'zoom', label: '녹조류 → 육상 식물 🌿', via: [430, 1170] },
      { from: 'ch9-j01', to: 'ch9-j04', kind: 'compare', label: '육상 형질 ↔ 세대교번' },
      { from: 'ch9-j01', to: 'ch9-k01', kind: 'causal', label: '비관다발 · 배우체 우세' },
      { from: 'ch9-k01', to: 'ch9-l01', kind: 'causal', label: '+ 관다발 · 포자체 우세' },
      { from: 'ch9-l01', to: 'ch9-m01', kind: 'causal', label: '+ 종자 · 물 의존↓' },
      { from: 'ch9-m01', to: 'ch9-n01', kind: 'causal', label: '+ 꽃·열매·중복수정' },
      { from: 'ch9-i04', to: 'ch9-o01', kind: 'zoom', label: '후편모 ①: 흡수 균류 🍄' },
      { from: 'ch9-o01', to: 'ch9-o04', kind: 'branch', label: '지의류 vs 균근 공생' },
      { from: 'ch9-o01', to: 'ch9-p01', kind: 'branch', label: '포자 기준 5문 분류' },
      { from: 'ch9-i04', to: 'ch9-q01', kind: 'zoom', label: '후편모 ②: 깃편모충 → 동물 🐾', via: [1080, 1270] },
      { from: 'ch9-q01', to: 'ch9-r01', kind: 'causal', label: '몸 설계 6기준 분기' },
      { from: 'ch9-r01', to: 'ch9-s01', kind: 'branch', label: '조직 X: 측생(해면)' },
      { from: 'ch9-r01', to: 'ch9-t01', kind: 'branch', label: '방사대칭: 자포·유즐' },
      { from: 'ch9-r01', to: 'ch9-u01', kind: 'branch', label: '선구 ①: 촉수담륜자' },
      { from: 'ch9-u01', to: 'ch9-v01', kind: 'compare', label: '촉수담륜 ↔ 탈피동물' },
      { from: 'ch9-r01', to: 'ch9-w01', kind: 'branch', label: '후구 ①: 극피동물' },
      { from: 'ch9-w01', to: 'ch9-x01', kind: 'causal', label: '+ 척삭 → 척추동물' },
      { from: 'ch9-x01', to: 'ch9-y01', kind: 'causal', label: '+ 경첩식 턱 · 육기류' },
      { from: 'ch9-y01', to: 'ch9-z01', kind: 'causal', label: '육상 상륙 · 양서류' },
      { from: 'ch9-z01', to: 'ch9-aa01', kind: 'causal', label: '+ 양막란 · 물 독립' },
      { from: 'ch9-aa01', to: 'ch9-ab01', kind: 'causal', label: '단궁류 → 포유류 3발생' },
      { from: 'ch9-ab01', to: 'ch9-ac01', kind: 'causal', label: '영장류 → 직립 사람류' },
      { from: 'ch9-ac01', to: FINAL_NODE_ID, kind: 'zoom', label: '9장 생물다양성 결전' },
    ],
    finalPortal: { x: 3240, y: 1935, title: '생물다양성 아크 군주' },
  },

  // ═══════════════════════════════════════════════════════════════
  // 12장: 신경계, 감각계, 근육계 (21개 노드)
  // ═══════════════════════════════════════════════════════════════
  12: {
    width: 2560,
    height: 1920,
    regions: [
      {
        id: 'ch12-r1',
        title: '12.1 정보의 흐름과 뉴런 · 전기 신호에서 화학 시냅스까지',
        subtitle: '신경회로 → 수초·시냅스 → 막전위·활동전위 → 도약전도 → Ca²⁺ 시냅스 전달 → 신경전달물질 5종',
        tone: 'blue',
        x: 70,
        y: 55,
        w: 2420,
        h: 490,
        motif: 'neuron-wave',
      },
      {
        id: 'ch12-r2',
        title: '12.2 말초·중추신경계 · 척수에서 대뇌겉질과 기억·뇌파까지',
        subtitle: '체성/교감/부교감 → 척수 반사(안쪽 회백질) → 뇌간·시상·시상하부 → 대뇌겉질·언어 → 해마·EEG',
        tone: 'purple',
        x: 70,
        y: 635,
        w: 1550,
        h: 625,
        motif: 'brain-hub',
      },
      {
        id: 'ch12-r5',
        title: '응용이슈 4 · 뇌-기계 접속(BCI) [시험 범위] & 최종 관문',
        subtitle: '운동·후두정엽 신호 해독 → 기기/근육 제어 ↔ ECoG·fMRI·EEG·MEG 선택 → 12장 결전',
        tone: 'amber',
        x: 1660,
        y: 635,
        w: 830,
        h: 625,
        motif: 'bci-link',
      },
      {
        id: 'ch12-r4',
        title: '12.4 근육과 뼈 · [시험 제외 참고 별관]',
        subtitle: '체성 원심성 출력 효과기 — 근절 활주·교차다리 → 정수·외·내골격 (시험 제외)',
        tone: 'slate',
        x: 70,
        y: 1325,
        w: 690,
        h: 530,
        motif: 'neuron-wave',
      },
      {
        id: 'ch12-r3',
        title: '12.3 감각계 · 5대 감각수용기 분기 (청각 · 시각 · 고유/화학/특수)',
        subtitle: '감각변환(5수용기) → 청각(고막→달팽이관) / 시각(초점→간상·원추→로돕신 과분극) / 고유·자기·전기',
        tone: 'teal',
        x: 800,
        y: 1325,
        w: 1690,
        h: 530,
        motif: 'sensory-fan',
      },
    ],
    nodes: {
      // 12.1
      'ch12-a01': { x: 235, y: 280, regionId: 'ch12-r1', macroRole: '출발: 수용기 → 구심성 → 연합 → 원심성 → 효과기 회로' },
      'ch12-a04': { x: 590, y: 225, regionId: 'ch12-r1', macroRole: '전선 절연과 연결: 희소돌기/슈반 수초 · 전기 vs 화학 시냅스' },
      'ch12-b01': { x: 965, y: 295, regionId: 'ch12-r1', macroRole: '전기 발화: Na⁺/K⁺ 펌프(농도) vs 통로(탈·재·과분극) · 실무율' },
      'ch12-b05': { x: 1345, y: 225, regionId: 'ch12-r1', macroRole: '장거리 전달: 불응기 단방향 · 수초 국소전류 + 결절 재생' },
      'ch12-c01': { x: 1745, y: 295, regionId: 'ch12-r1', macroRole: '시냅스 변환: 전압개폐 Ca²⁺ → 소포 방출 → 리간드개폐 후세포' },
      'ch12-c02': { x: 2175, y: 255, regionId: 'ch12-r1', macroRole: '화학적 어휘: ACh·글루탐산·GABA·도파민 · 코카인 vs 쿠라레' },

      // 12.2
      'ch12-d01': { x: 260, y: 840, regionId: 'ch12-r2', macroRole: '말초 출력 분기: 원심성 = 체성(골격근) + 자율(교감↔부교감)' },
      'ch12-e01': { x: 645, y: 840, regionId: 'ch12-r2', macroRole: '척수 통합·보호: 안쪽 회백질·회수반사 · 뇌척수막·BBB' },
      'ch12-e04': { x: 1035, y: 810, regionId: 'ch12-r2', macroRole: '안쪽 뇌 중추: 뇌간·소뇌·시상(중계)·시상하부(항상성)·변연계' },
      'ch12-e09': { x: 1435, y: 840, regionId: 'ch12-r2', macroRole: '고위 대뇌겉질: 4엽 지도 · 뇌량 측화 · 베르니케(이해)/브로카(표현)' },
      'ch12-f01': { x: 1235, y: 1135, regionId: 'ch12-r2', macroRole: '기억과 의식: 해마 새 장기기억 형성 · EEG 베타→알파→세타→델타' },

      // 12.3 감각계
      'ch12-g01': { x: 975, y: 1575, regionId: 'ch12-r3', macroRole: '감각 입력 허브: 감각변환 · 기계(소리)·광·화학·온도·통각 5수용기' },
      'ch12-h01': { x: 1385, y: 1445, regionId: 'ch12-r3', macroRole: '감각 ① 청각: 고막→귓속뼈→타원창→코르티기관 (원창·유스타키오)' },
      'ch12-j01': { x: 1375, y: 1745, regionId: 'ch12-r3', macroRole: '감각 ③ 기타: 고유(자세)·미각/후각·온도/통각·자기·전기' },
      'ch12-i01': { x: 1755, y: 1580, regionId: 'ch12-r3', macroRole: '감각 ② 시각-초점: 가까이=섬모체근 수축 + 인대 장력 감소' },
      'ch12-i03': { x: 2075, y: 1455, regionId: 'ch12-r3', macroRole: '감각 ② 시각-수용기: 간상(주변·어둠) ↔ 원추(중심와·색 3종)' },
      'ch12-i04': { x: 2335, y: 1715, regionId: 'ch12-r3', macroRole: '감각 ② 시각-광변환: 빛 → trans-레티날 → 과분극 → 글루탐산↓' },

      // 12.4 근육·뼈 (시험 제외)
      'ch12-k01': { x: 255, y: 1495, regionId: 'ch12-r4', macroRole: '[시험 제외] 근절 활주·Ca²⁺ 트로포닌·ATP 교차다리' },
      'ch12-m01': { x: 565, y: 1715, regionId: 'ch12-r4', macroRole: '[시험 제외] 정수·외·내골격 · 사람 206뼈 · 조혈' },

      // 응용이슈 4 BCI
      'ch12-n01': { x: 1865, y: 840, regionId: 'ch12-r5', macroRole: '응용 BCI: 뇌 운동·의도 신호 해독 → 기기·자기 근육 제어' },
      'ch12-n02': { x: 1865, y: 1145, regionId: 'ch12-r5', macroRole: '신호 측정 선택: 침습 ECoG ↔ 비침습 EEG(전위)·MEG(자기장)·fMRI' },
    },
    edges: [
      { from: 'ch12-a01', to: 'ch12-a04', kind: 'causal', label: '수초 절연 · 시냅스' },
      { from: 'ch12-a04', to: 'ch12-b01', kind: 'causal', label: '휴지→역치→활동전위' },
      { from: 'ch12-b01', to: 'ch12-b05', kind: 'causal', label: '결절 도약전도' },
      { from: 'ch12-b05', to: 'ch12-c01', kind: 'causal', label: '전기→화학 시냅스 변환' },
      { from: 'ch12-c01', to: 'ch12-c02', kind: 'causal', label: '전달물질 5종 · 수용체' },
      { from: 'ch12-c02', to: 'ch12-d01', kind: 'zoom', label: '온몸 신경계로 줌아웃 🧠', via: [1220, 585] },
      { from: 'ch12-d01', to: 'ch12-e01', kind: 'causal', label: '말초 → 척수 통합·반사' },
      { from: 'ch12-e01', to: 'ch12-e04', kind: 'causal', label: '상행: 뇌간·시상·변연계' },
      { from: 'ch12-e04', to: 'ch12-e09', kind: 'causal', label: '시상 중계 → 대뇌겉질' },
      { from: 'ch12-e04', to: 'ch12-f01', kind: 'compare', label: '변연계 해마 ↔ 기억·EEG' },
      { from: 'ch12-e09', to: 'ch12-f01', kind: 'zoom', label: '감각겉질 → 해마 장기기억' },
      // 감각계 연결
      { from: 'ch12-e04', to: 'ch12-g01', kind: 'zoom', label: '시상으로 들어오는 감각 입력 👁️👂', via: [840, 1180] },
      { from: 'ch12-g01', to: 'ch12-h01', kind: 'branch', label: '기계수용기: 음파→청각' },
      { from: 'ch12-g01', to: 'ch12-i01', kind: 'branch', label: '광수용기: 빛→초점 조절' },
      { from: 'ch12-g01', to: 'ch12-j01', kind: 'branch', label: '고유·화학·자기·전기' },
      { from: 'ch12-i01', to: 'ch12-i03', kind: 'causal', label: '망막 간상 ↔ 원추' },
      { from: 'ch12-i03', to: 'ch12-i04', kind: 'causal', label: '로돕신 광변환·과분극' },
      // 시험 제외 12.4
      { from: 'ch12-d01', to: 'ch12-k01', kind: 'branch', label: '체성 출력 [시험 제외]' },
      { from: 'ch12-k01', to: 'ch12-m01', kind: 'causal', label: '힘의 받침 [시험 제외]' },
      // 응용이슈 4 BCI
      { from: 'ch12-e09', to: 'ch12-n01', kind: 'zoom', label: '대뇌 신호 해독 → BCI 🤖' },
      { from: 'ch12-n01', to: 'ch12-n02', kind: 'compare', label: '침습 ECoG ↔ 비침습' },
      { from: 'ch12-n01', to: FINAL_NODE_ID, kind: 'zoom', label: '12장 총결산' },
      { from: 'ch12-n02', to: FINAL_NODE_ID, kind: 'causal', label: '최종 관문' },
    ],
    finalPortal: { x: 2305, y: 985, title: '대뇌 시냅스 군주' },
  },

  // ═══════════════════════════════════════════════════════════════
  // 13장: 호흡계와 순환계 (16개 노드)
  // ═══════════════════════════════════════════════════════════════
  13: {
    width: 2480,
    height: 1740,
    regions: [
      {
        id: 'ch13-r1',
        title: '13.1 기체교환과 호흡계 · 외부 O₂가 혈액에 실리기까지',
        subtitle: '생리/세포호흡 → 동물별 호흡 적응 → 포유류 음압환기 ↔ 뇌간 피드백 → 부분압 확산 → O₂(헤모글로빈) ↔ CO₂(HCO₃⁻)',
        tone: 'teal',
        x: 70,
        y: 55,
        w: 2340,
        h: 655,
        motif: 'respiratory-flow',
      },
      {
        id: 'ch13-r2',
        title: '13.2 순환계 · 혈액·심장·혈관·혈압 조절·림프 회수',
        subtitle: '단일/이중 고리 → 혈액 4성분·지혈 / 심장 판막·심음 ↔ 심전도 → 동맥·모세·정맥 → 폐색·혈압 조절·림프 복귀',
        tone: 'rose',
        x: 70,
        y: 795,
        w: 2340,
        h: 885,
        motif: 'circulation-loop',
      },
    ],
    nodes: {
      // 13.1 호흡계
      'ch13-a01': { x: 240, y: 270, regionId: 'ch13-r1', macroRole: '출발: 생리적 호흡(교환) vs 세포호흡(미토콘드리아 ATP) · 확산 3조건' },
      'ch13-b01': { x: 605, y: 220, regionId: 'ch13-r1', macroRole: '동물 적응: 체표 · 어류 역류 아가미 · 곤충 기관 · 조류 교차흐름 폐' },
      'ch13-c01': { x: 985, y: 255, regionId: 'ch13-r1', macroRole: '포유류 폐: 기도→폐포(계면활성제) · 들숨(수축) vs 날숨(이완)' },
      'ch13-c03': { x: 985, y: 580, regionId: 'ch13-r1', macroRole: '환기 조절: 폐활량(잔기량 제외) · CO₂↑→pH↓→뇌간 환기 피드백' },
      'ch13-d01': { x: 1410, y: 280, regionId: 'ch13-r1', macroRole: '확산 원리: 폐·조직에서 O₂·CO₂ 각 기체 부분압 기울기 이동' },
      'ch13-d02': { x: 1890, y: 205, regionId: 'ch13-r1', macroRole: '수송 ① O₂: 헤모글로빈 4헴 S자 곡선 · pH↓ 방출↑ · CO 경쟁' },
      'ch13-d03': { x: 1890, y: 545, regionId: 'ch13-r1', macroRole: '수송 ② CO₂: 적혈구 탄산무수화효소 → 혈장 중탄산 이온(HCO₃⁻)' },

      // 13.2 순환계
      'ch13-e01': { x: 265, y: 1035, regionId: 'ch13-r2', macroRole: '순환계 설계: 개방 vs 폐쇄 · 단일(1회) vs 이중(2회) 심장 통과' },
      'ch13-f01': { x: 645, y: 970, regionId: 'ch13-r2', macroRole: '순환액: 혈장(알부민·피브리노겐)·적혈구(EPO)·백혈구·혈소판' },
      'ch13-f04': { x: 1035, y: 970, regionId: 'ch13-r2', macroRole: '지혈·응고: 콜라겐 → 혈소판 마개 + 트롬빈 → 피브린 그물' },
      'ch13-g01': { x: 615, y: 1365, regionId: 'ch13-r2', macroRole: '심장 펌프: 폐동맥/폐정맥 경로 · 방실/반월판막 닫힘(심음) · 동맥압' },
      'ch13-g03': { x: 980, y: 1545, regionId: 'ch13-r2', macroRole: '심장 전기: 굴심방→방실결절(지연)→푸르키네 · 심전도 P–QRS–T' },
      'ch13-h01': { x: 1375, y: 1295, regionId: 'ch13-r2', macroRole: '혈관 3종: 동맥(탄성)·모세혈관(최대 총단면적/최저 속도)·정맥(판막)' },
      'ch13-h04': { x: 1785, y: 990, regionId: 'ch13-r2', macroRole: '혈관 질환: 죽상판·혈전 → 관상동맥(심근경색) / 뇌동맥(뇌졸중)' },
      'ch13-i01': { x: 1820, y: 1295, regionId: 'ch13-r2', macroRole: '압력·혈류 조절: 심박출량 · 압력반사 · 에피네프린 · 국소 NO 이완' },
      'ch13-j01': { x: 1785, y: 1580, regionId: 'ch13-r2', macroRole: '림프계 마무리: 남은 간질액 회수(→정맥혈)·소장 지방·림프절 면역' },
    },
    edges: [
      { from: 'ch13-a01', to: 'ch13-b01', kind: 'causal', label: '동물별 호흡 표면 적응' },
      { from: 'ch13-b01', to: 'ch13-c01', kind: 'causal', label: '포유류 폐와 음압환기' },
      { from: 'ch13-c01', to: 'ch13-c03', kind: 'compare', label: '환기 운동 ↔ CO₂·뇌간 피드백' },
      { from: 'ch13-c01', to: 'ch13-d01', kind: 'causal', label: '폐포↔혈액 부분압 확산' },
      { from: 'ch13-d01', to: 'ch13-d02', kind: 'branch', label: 'O₂ 수송: 헤모글로빈' },
      { from: 'ch13-d01', to: 'ch13-d03', kind: 'branch', label: 'CO₂ 수송: 혈장 HCO₃⁻' },
      { from: 'ch13-d02', to: 'ch13-d03', kind: 'compare', label: 'O₂ 방출 ↔ CO₂·H⁺ 증가' },
      { from: 'ch13-d03', to: 'ch13-e01', kind: 'zoom', label: '기체 실은 혈액을 온몸으로 펌핑 ❤️', via: [1060, 755] },
      { from: 'ch13-e01', to: 'ch13-f01', kind: 'branch', label: '순환액 조성 (4성분)' },
      { from: 'ch13-f01', to: 'ch13-f04', kind: 'causal', label: '혈관 손상 → 지혈·응고' },
      { from: 'ch13-e01', to: 'ch13-g01', kind: 'branch', label: '이중 순환 펌프: 심장' },
      { from: 'ch13-g01', to: 'ch13-g03', kind: 'compare', label: '판막·심음 ↔ 전기 전도 ECG' },
      { from: 'ch13-g01', to: 'ch13-h01', kind: 'causal', label: '심장 출구 → 교환 → 환류' },
      { from: 'ch13-h01', to: 'ch13-h04', kind: 'branch', label: '동맥 폐색: 심근경색·뇌졸중' },
      { from: 'ch13-h01', to: 'ch13-i01', kind: 'branch', label: '압력반사·호르몬·국소 NO' },
      { from: 'ch13-h01', to: 'ch13-j01', kind: 'zoom', label: '남은 간질액 → 림프 → 정맥' },
      { from: 'ch13-i01', to: FINAL_NODE_ID, kind: 'zoom', label: '13장 총결산' },
      { from: 'ch13-j01', to: FINAL_NODE_ID, kind: 'causal', label: '정맥 복귀 · 최종 관문' },
    ],
    finalPortal: { x: 2225, y: 1295, title: '심폐 순환 대군주' },
  },
};

/** 폴리라인 길이를 따라 ratio(0..1) 지점의 좌표와 진행 방향 단위 벡터 계산 */
function pointAndTangentAlongPolyline(
  points: [number, number][],
  ratio: number,
): { x: number; y: number; dx: number; dy: number } {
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

/** 폴리라인 길이를 따라 ratio(0..1) 지점의 좌표 계산 */
function pointAlongPolyline(points: [number, number][], ratio: number): [number, number] {
  const pt = pointAndTangentAlongPolyline(points, ratio);
  return [pt.x, pt.y];
}

/** 노드에 연결된 모든 도로 방향을 피해 가장 넓은 빈 각도 쪽에 보스 포탈 배치 */
function computeOpenPortalPos(x: number, y: number, incidentAngles: number[], offset = 66): [number, number] {
  if (incidentAngles.length === 0) return [Math.round(x + offset), Math.round(y - 24)];
  const sorted = [...incidentAngles].map((a) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b);
  let bestGap = -1;
  let bestAngle = -Math.PI / 4;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    const b = i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + Math.PI * 2;
    const gap = b - a;
    if (gap > bestGap) {
      bestGap = gap;
      bestAngle = a + gap / 2;
    }
  }
  return [Math.round(x + Math.cos(bestAngle) * offset), Math.round(y + Math.sin(bestAngle) * offset)];
}

/** 점 (px, py)에서 선분 (x1,y1)-(x2,y2)까지의 최단 거리 */
function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** 2차 베지어 곡선을 따라 유기적으로 살짝 굽은 게임 도로 샘플 좌표를 생성 (렌더링·보행 충돌 공통 기준) */
function sampleOrganicRoad(points: [number, number][], curveSign: number, steps?: number): [number, number][] {
  if (points.length < 2) return points;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const chordLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const sampleCount = steps ?? (chordLen > 950 ? 28 : 18);
  let cx: number;
  let cy: number;
  if (points.length >= 3) {
    cx = points[1]![0];
    cy = points[1]![1];
  } else {
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const bend = 0.105 * curveSign;
    cx = mx - dy * bend;
    cy = my + dx * bend;
  }
  const out: [number, number][] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const inv = 1 - t;
    const x = inv * inv * a[0] + 2 * inv * t * cx + t * t * b[0];
    const y = inv * inv * a[1] + 2 * inv * t * cy + t * t * b[1];
    out.push([Math.round(x), Math.round(y)]);
  }
  return out;
}

/** 챕터별 생물학 컨셉 가이드 NPC 메타 정보 */
const CHAPTER_GUIDE_META: Record<GuideKind, { roleTitle: string; accent: string; introTag: string }> = {
  finch: { roleTitle: '다윈 핀치 안내원', accent: '#f59e0b', introTag: '갈라파고스 항해 길잡이' },
  ammonite: { roleTitle: '암모나이트 탐험가', accent: '#eab308', introTag: '지질 시대·화석 길잡이' },
  microbe: { roleTitle: '원생생물 안내원', accent: '#2dd4bf', introTag: '생명 계통수 길잡이' },
  neuron: { roleTitle: '미니 뉴런 안내원', accent: '#60a5fa', introTag: '시냅스 신호 길잡이' },
  rbc: { roleTitle: '적혈구 안내원', accent: '#fb7185', introTag: '기체·혈류 순환 길잡이' },
};

const REGION_ACCENT_BY_TONE: Record<RegionTone, string> = {
  blue: '#38bdf8',
  teal: '#2dd4bf',
  amber: '#f59e0b',
  purple: '#a855f7',
  green: '#4ade80',
  rose: '#fb7185',
  slate: '#94a3b8',
};

/** 구역별 간결한 반말 브릿지 대사 (원래 집중모드 chapterIntro · 개념 사이 브릿지 역할) */
const REGION_BRIDGE_LINES: Record<string, { greeting: string; pathHint: string }> = {
  'ch7-p1': {
    greeting: '7장은 유전되는 변이에서 자연선택, 대립유전자 빈도까지 이어져.',
    pathHint: '먼저 고정된 세계관이 어떻게 흔들렸는지 첫 게시판부터 보고 길목 몹들을 꺾어 봐!',
  },
  'ch7-p2a': {
    greeting: '큰 진화 사상은 끝났어! 이제 개체군 하나로 줌인할 차례야.',
    pathHint: '변이의 종류와 원천을 짚고, 유전자 풀 빈도랑 하디–바인베르그 평형으로 들어가자.',
  },
  'ch7-p2b': {
    greeting: '평형 기준선을 잡았지? 이제 그 평형을 깨는 다섯 요인을 볼 차례야.',
    pathHint: '돌연변이·확산·부동·선택·비무작위 교배를 거쳐 변이 유지까지 밀고 가자!',
  },
  'ch8-p1': {
    greeting: '8장은 유전자 교류가 끊겨 종이 갈라지고, 대진화와 계통수로 이어지는 흐름이야.',
    pathHint: '종 개념 세 기준부터 시작해서 접합 전·후 격리와 이소·동소 종분화로 가자!',
  },
  'ch8-p2': {
    greeting: '종분화 끝! 이제 긴 지질 시간 위로 시야를 넓혀 보자.',
    pathHint: '화석과 반감기 연대를 지나 판 이동·수렴진화·대멸종·호미오 유전자로 이어져.',
  },
  'ch8-p3': {
    greeting: '대진화 흐름을 잡았으면 이제 진화사의 지도를 그릴 차례야.',
    pathHint: '계통수와 린네 이명법, 형태·행동 형질을 거쳐 분자계통 세 영역으로 마무리하자!',
  },
  'ch9-r1': {
    greeting: '9장은 원시 분자에서 세포내공생 진핵을 거쳐 생물다양성 전체로 뻗어 나가.',
    pathHint: '원시 지구 유기분자부터 세포 탄생, 산소 광합성, 진핵세포 기원 순서로 가보자!',
  },
  'ch9-r2': {
    greeting: '세포가 탄생했지? 이제 세균·고세균·진핵생물의 세 영역과 비세포 바이러스를 구분할 차례야.',
    pathHint: '영양 2×2 표와 진정세균·고세균, 그리고 영역 밖 바이러스까지 차근차근 확인해!',
  },
  'ch9-r3': {
    greeting: '여기는 식물·균류·동물로 뻗어 나가는 진핵 원생생물 허브야.',
    pathHint: '원생생물 특수 소기관과 주요 무리, 그리고 세 왕국의 분기점을 짚고 가자!',
  },
  'ch9-r4': {
    greeting: '녹조류에서 육상으로 올라온 식물 계통으로 들어왔어!',
    pathHint: '선태에서 양치, 겉씨, 속씨식물까지 한 단계씩 형질이 더해지는 순서로 보자.',
  },
  'ch9-r5': {
    greeting: '후편모 첫 번째 갈래, 세포외 소화로 흡수하는 균류 구역이야.',
    pathHint: '키틴 균사와 공생(지의류·균근), 그리고 균류 다섯 문을 한 번에 정리하자!',
  },
  'ch9-r6': {
    greeting: '후편모 두 번째 갈래, 동물 계통수야!',
    pathHint: '몸 설계 여섯 기준에서 선구·후구로 갈라져 척추·양막·포유·영장류까지 가보자.',
  },
  'ch12-r1': {
    greeting: '12장은 자극이 전기 신호와 화학 시냅스를 타고 중추와 반응으로 이어지는 한 길이야.',
    pathHint: '신경회로와 수초, 활동전위, 도약전도, 화학시냅스 순서로 출발하자!',
  },
  'ch12-r2': {
    greeting: '뉴런 한 개는 끝났어! 이제 온몸의 말초·중추신경계 지도로 넓혀 보자.',
    pathHint: '체성·자율신경에서 척수 반사, 뇌 부위, 대뇌겉질, 해마와 뇌파까지 이어져.',
  },
  'ch12-r3': {
    greeting: '여기는 바깥 자극을 전기 신호로 바꾸는 감각계 구역이야.',
    pathHint: '다섯 수용기에서 청각과 시각, 고유·특수 감각으로 갈라지는 길을 따라가 봐!',
  },
  'ch12-r4': {
    greeting: '여기는 시험 제외 참고 별관인 근육과 뼈 구역이야.',
    pathHint: '시간이 남을 때 근절 활주랑 골격 개념을 가볍게 훑어보면 돼.',
  },
  'ch12-r5': {
    greeting: '대뇌 신호를 읽었으니 이제 뇌-기계 접속(BCI) 응용 이슈로 넘어가자!',
    pathHint: '신호 해독 원리와 침습·비침습 측정법을 짚고 12장 종합 결전으로 가면 돼.',
  },
  'ch13-r1': {
    greeting: '13장은 산소 한 분자가 폐에서 혈액·심장을 돌아 조직까지 가는 순환 이야기야.',
    pathHint: '호흡 적응과 음압환기, 부분압 확산, 헤모글로빈과 중탄산 이온 순서로 가보자!',
  },
  'ch13-r2': {
    greeting: '기체를 실었지? 이제 혈액을 온몸으로 돌리는 순환계로 넘어갈 차례야.',
    pathHint: '혈액 성분과 심장 판막·심전도, 혈관·혈압 조절을 거쳐 림프 회수로 마무리하자!',
  },
};

/** 구역 입구에 챕터 컨셉에 맞는 생물학 가이드 NPC를 배치 (맨 처음·구역 전환 브릿지 역할) */
function buildGuidesForWorld(
  chapterNumber: number,
  regions: MapRegion[],
  boards: MapBoard[],
): ChapterGuideNpc[] {
  const out: ChapterGuideNpc[] = [];
  const usedRegions = new Set<string>();
  const guideKind = guideKindForChapter(chapterNumber);
  const meta = CHAPTER_GUIDE_META[guideKind];

  for (const reg of regions) {
    if (usedRegions.has(reg.id)) continue;
    const firstBoard = boards.find((b) => b.regionId === reg.id);
    if (!firstBoard) continue;
    usedRegions.add(reg.id);

    const bridge = REGION_BRIDGE_LINES[reg.id];
    const cleanFirst = firstBoard.node.title.replace(/\\/g, '');

    out.push({
      id: `guide-${reg.id}`,
      regionId: reg.id,
      guideKind,
      name: meta.roleTitle,
      accentColor: REGION_ACCENT_BY_TONE[reg.tone] ?? meta.accent,
      x: Math.round(firstBoard.x - 86),
      y: Math.round(firstBoard.y + 44),
      regionTitle: reg.title,
      greeting: bridge?.greeting ?? `여기는 ‘${reg.title}’ 구역이야.`,
      pathHint: bridge?.pathHint ?? `‘${cleanFirst}’ 게시판부터 보고 길목 몹들과 붙어 봐!`,
      anchorNodeId: firstBoard.nodeId,
    });
  }

  return out;
}

/** 보행 가능 영역 검사(내부 공용) */
function isPointWalkable(pads: readonly MapPad[], edges: readonly MapEdge[], x: number, y: number): boolean {
  for (const pad of pads) {
    if (Math.hypot(x - pad.x, y - pad.y) <= pad.r) return true;
  }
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

/** 몹 스펙이 미등록인 노드의 기본 세부 몹 목록 생성 (노드의 세부 항목 items 개수에 맞춤) */
function buildFallbackMobSpecs(board: MapBoard): NodeMobSpec[] {
  const vis = NODE_MAP_VISUALS[board.nodeId];
  const cleanTitle = stripMd(board.node.title);
  const items = board.node.items ?? [];
  const count = Math.max(1, Math.min(3, items.length));
  const out: NodeMobSpec[] = [];
  for (let i = 0; i < count; i++) {
    const item = items[i];
    const label = item ? stripMd(item.text) : cleanTitle;
    out.push({
      id: `${board.nodeId}:${i}`,
      name: count === 1 ? `${cleanTitle} 문지기` : `${label} 문지기`,
      focusLabel: label,
      avatarEmoji: vis?.emoji ?? PICKUP_EMOJIS[(board.orderNum + i) % PICKUP_EMOJIS.length]!,
      avatarUrl: i === 0 ? vis?.imageUrl : undefined,
      themeColor: REGION_ACCENT_BY_TONE[board.tone] ?? '#60a5fa',
      conceptKeys: [],
      encounterLine: `잠깐! ‘${label}’ 제대로 아는지 OX로 확인하고 지나가!`,
      defeatLine: `오, ‘${label}’ 확실히 알고 있네! 지나가도 좋아.`,
    });
  }
  return out;
}

/**
 * 개념별 복수 몹을 연결 길목(도로, edges) 위에 배치한다.
 * - 나가는 길목(outgoing edges)에 우선 배치하고, 말단 노드는 들어오는 길목(incoming edges)의 노드 쪽 구간에 배치한다.
 * - 모든 몹과 순찰 양 끝점이 100% 보행 가능 도로 위에 놓이고, 게시판·안내원·다른 몹과 겹치지 않도록 보장한다.
 */
function buildPathwayMobs(
  chapterNumber: number,
  boards: MapBoard[],
  edges: MapEdge[],
  pads: MapPad[],
  guides: ChapterGuideNpc[],
  finalPortal: { x: number; y: number },
): WorldMob[] {
  const pack = CHAPTER_BATTLE_PACKS[String(chapterNumber)];
  const outgoingByNode = new Map<string, MapEdge[]>();
  const incomingByNode = new Map<string, MapEdge[]>();
  for (const e of edges) {
    const out = outgoingByNode.get(e.fromId) ?? [];
    out.push(e);
    outgoingByNode.set(e.fromId, out);
    const inc = incomingByNode.get(e.toId) ?? [];
    inc.push(e);
    incomingByNode.set(e.toId, inc);
  }

  const placed: WorldMob[] = [];
  let orderCounter = 0;

  const hasClearance = (cx: number, cy: number, minMobDist: number): boolean => {
    if (!isPointWalkable(pads, edges, cx, cy)) return false;
    if (Math.hypot(cx - finalPortal.x, cy - finalPortal.y) < 118) return false;
    for (const b of boards) {
      if (Math.hypot(cx - b.signX, cy - b.signY) < 96) return false;
      if (Math.hypot(cx - b.x, cy - b.y) < 92) return false;
    }
    for (const g of guides) {
      if (Math.hypot(cx - g.x, cy - g.y) < 64) return false;
    }
    for (const m of placed) {
      if (Math.hypot(cx - m.homeX, cy - m.homeY) < minMobDist) return false;
    }
    return true;
  };

  for (const b of boards) {
    const meta = pack?.nodeBosses[b.nodeId];
    const vis = NODE_MAP_VISUALS[b.nodeId];
    const specs: NodeMobSpec[] = meta?.mobs?.length ? meta.mobs : buildFallbackMobSpecs(b);

    const outEdges = outgoingByNode.get(b.nodeId) ?? [];
    const inEdges = incomingByNode.get(b.nodeId) ?? [];
    const isLeaf = outEdges.length === 0;

    // 기본 경로(나가는 길목, 말단 노드는 들어오는 길목)와 보조 경로를 분리해
    // 각 노드의 몹이 가급적 자기 길목에만 깔끔히 머무르도록 한다
    const primaryCorridors: { edge: MapEdge; samples: [number, number][]; minR: number; maxR: number }[] = [];
    const fallbackCorridors: { edge: MapEdge; samples: [number, number][]; minR: number; maxR: number }[] = [];
    if (!isLeaf) {
      for (const e of outEdges) {
        const targetIsLeaf = e.toId !== FINAL_NODE_ID && (outgoingByNode.get(e.toId)?.length ?? 0) === 0;
        primaryCorridors.push({
          edge: e,
          samples: e.roadSamples,
          minR: 0.28,
          maxR: targetIsLeaf ? 0.56 : 0.74,
        });
      }
      for (const e of inEdges) {
        if (!primaryCorridors.some((c) => c.edge.id === e.id)) {
          fallbackCorridors.push({
            edge: e,
            samples: [...e.roadSamples].reverse(),
            minR: 0.2,
            maxR: 0.45,
          });
        }
      }
    } else {
      for (const e of inEdges) {
        primaryCorridors.push({
          edge: e,
          samples: [...e.roadSamples].reverse(),
          minR: 0.22,
          maxR: 0.46,
        });
      }
    }

    let firstForBoard: WorldMob | null = null;
    const count = specs.length;

    for (let k = 0; k < specs.length; k++) {
      const spec = specs[k]!;
      let chosen: { x: number; y: number; dx: number; dy: number; edgeId: string } | null = null;

      // 몹들을 기본 길목들에 고르게 배분한다
      const primaryCorridorIdx = primaryCorridors.length > 0 ? k % primaryCorridors.length : -1;
      const peersOnSameCorridor =
        primaryCorridorIdx >= 0
          ? specs.filter((_, idx) => idx % primaryCorridors.length === primaryCorridorIdx).length
          : 1;
      const rankOnCorridor = primaryCorridorIdx >= 0 ? Math.floor(k / primaryCorridors.length) : 0;

      const tryCorridor = (
        cor: { edge: MapEdge; samples: [number, number][]; minR: number; maxR: number },
        baseRatio: number,
        minMobDist: number,
      ) => {
        const ratioShifts = [0, 0.04, -0.04, 0.09, -0.09, 0.15, -0.15, 0.21, -0.21];
        const latSign = k % 2 === 0 ? -1 : 1;
        const latOffsets = [latSign * 11, -latSign * 11, 0, latSign * 18, -latSign * 18];

        for (const dr of ratioShifts) {
          const r = Math.max(0.2, Math.min(0.8, baseRatio + dr));
          const pt = pointAndTangentAlongPolyline(cor.samples, r);
          const nx = -pt.dy;
          const ny = pt.dx;
          for (const lat of latOffsets) {
            const cx = Math.round(pt.x + nx * lat);
            const cy = Math.round(pt.y + ny * lat);
            if (!hasClearance(cx, cy, minMobDist)) continue;
            const p1x = cx + pt.dx * 10;
            const p1y = cy + pt.dy * 10;
            const p2x = cx - pt.dx * 10;
            const p2y = cy - pt.dy * 10;
            if (!isPointWalkable(pads, edges, p1x, p1y) || !isPointWalkable(pads, edges, p2x, p2y)) continue;
            return { x: cx, y: cy, dx: pt.dx, dy: pt.dy, edgeId: cor.edge.id };
          }
        }
        return null;
      };

      // 1차: 넓어진 나가는 길목(또는 말단 진입 길목) 안에서 넉넉한 간격으로 배치한다
      for (const minMobDist of [92, 68, 48, 32]) {
        if (chosen) break;
        for (let ci = 0; ci < primaryCorridors.length; ci++) {
          const cor = primaryCorridors[(Math.max(0, primaryCorridorIdx) + ci) % primaryCorridors.length]!;
          const span = cor.maxR - cor.minR;
          const frac = peersOnSameCorridor <= 1 ? 0.5 : (rankOnCorridor + 0.5) / peersOnSameCorridor;
          const baseRatio = ci === 0 ? cor.minR + span * frac : cor.minR + span * ((k + 0.5) / Math.max(1, count));
          chosen = tryCorridor(cor, baseRatio, minMobDist);
          if (chosen) break;
        }
      }
      // 2차: 자기 길목이 정말 꽉 찬 경우에만 보조 인접 길목 사용
      if (!chosen) {
        for (const minMobDist of [64, 42, 28]) {
          if (chosen) break;
          for (const cor of fallbackCorridors) {
            const span = cor.maxR - cor.minR;
            chosen = tryCorridor(cor, cor.minR + span * ((k + 0.5) / Math.max(1, count)), minMobDist);
            if (chosen) break;
          }
        }
      }

      // 최후 안전장치: 연결 길목이 전혀 없는 특수 케이스면 광장 출구 쪽 보행 가능 지점에 배치
      if (!chosen) {
        const ang = (k / Math.max(1, count)) * Math.PI * 2 + 0.4;
        chosen = {
          x: Math.round(b.x + Math.cos(ang) * 76),
          y: Math.round(b.y + Math.sin(ang) * 76),
          dx: Math.cos(ang + Math.PI / 2),
          dy: Math.sin(ang + Math.PI / 2),
          edgeId: `pad-${b.nodeId}`,
        };
      }

      const mob: WorldMob = {
        id: spec.id,
        nodeId: b.nodeId,
        name: spec.name,
        focusLabel: spec.focusLabel,
        avatarEmoji: spec.avatarEmoji || meta?.avatarEmoji || vis?.emoji || '👾',
        avatarUrl: spec.avatarUrl ?? (k === 0 ? meta?.avatarUrl ?? vis?.imageUrl : undefined),
        themeColor: spec.themeColor ?? meta?.themeColor ?? REGION_ACCENT_BY_TONE[b.tone] ?? '#60a5fa',
        conceptKeys: spec.conceptKeys,
        encounterLine: spec.encounterLine,
        defeatLine: spec.defeatLine,
        homeX: chosen.x,
        homeY: chosen.y,
        patrolDirX: chosen.dx,
        patrolDirY: chosen.dy,
        edgeId: chosen.edgeId,
        orderIndex: orderCounter++,
      };
      placed.push(mob);
      if (!firstForBoard) firstForBoard = mob;
    }

    if (firstForBoard) {
      b.mobHomeX = firstForBoard.homeX;
      b.mobHomeY = firstForBoard.homeY;
    }
  }

  return placed;
}

/** 유기적으로 연결된 개념 광장 또는 굽은 게임 길 위에서만 보행 가능 (바다·절벽 이탈 방지) */
export function isWalkable(world: TopDownWorld, x: number, y: number): boolean {
  for (const pad of world.pads) {
    if (Math.hypot(x - pad.x, y - pad.y) <= pad.r) return true;
  }
  for (const edge of world.edges) {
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

/** 점 (px, py)에서 선분 (x1,y1)-(x2,y2) 위의 가장 가까운 점과 거리 반환 */
function closestPointOnSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number; dist: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return { x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

/** 클릭 지점이 도로·광장 가장자리 근처(snapTolerance 이내)이면 가장 가까운 보행 가능 지점으로 보정 */
export function resolveWalkGoal(
  world: TopDownWorld,
  gx: number,
  gy: number,
  snapTolerance = 42,
): [number, number] | null {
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
        if (cp.dist <= 0.001) {
          bestPt = [Math.round(cp.x), Math.round(cp.y)];
        } else {
          const inset = Math.max(0, halfW - 6);
          bestPt = [
            Math.round(cp.x + ((gx - cp.x) / cp.dist) * inset),
            Math.round(cp.y + ((gy - cp.y) / cp.dist) * inset),
          ];
        }
      }
    }
  }
  return bestPt && isWalkable(world, bestPt[0], bestPt[1]) ? bestPt : null;
}

/** 두 지점 사이 직선 구간 전체가 보행 가능한지 샘플링 검사 */
function isStraightLineWalkable(
  world: TopDownWorld,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stepPx = 14,
): boolean {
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
 * 맵 클릭-투-워크용 유기적 도로 최단 경로 탐색기.
 * - 직선 이동이 가능하면 곧바로 목표 지점을 반환한다.
 * - 굽은 길이나 여러 개념 광장을 건너야 하면 도로 샘플과 광장 중심으로 그래프를 만들어
 *   Dijkstra 최단 경로를 찾은 뒤 불필요한 꺾임을 부드럽게 줄여 반환한다.
 */
export function findWalkPath(
  world: TopDownWorld,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
): [number, number][] {
  const resolvedGoal = resolveWalkGoal(world, goalX, goalY);
  if (!resolvedGoal) return [];
  const [gx, gy] = resolvedGoal;
  if (Math.hypot(gx - startX, gy - startY) < 6) return [];

  // 직선으로 바로 걸어갈 수 있으면 웨이포인트 없이 곧장 이동
  if (isStraightLineWalkable(world, startX, startY, gx, gy)) {
    return [[gx, gy]];
  }

  // 도로 샘플 + 광장 중심 그래프 구축 (좌표가 겹치는 끝점은 하나로 병합)
  const pts: [number, number][] = [];
  const adj: { to: number; w: number }[][] = [];
  const keyToIdx = new Map<string, number>();

  const addNode = (x: number, y: number): number => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const key = `${rx},${ry}`;
    const existing = keyToIdx.get(key);
    if (existing !== undefined) return existing;
    const idx = pts.length;
    pts.push([rx, ry]);
    adj.push([]);
    keyToIdx.set(key, idx);
    return idx;
  };

  const addLink = (a: number, b: number) => {
    if (a === b) return;
    const pa = pts[a]!;
    const pb = pts[b]!;
    const w = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    adj[a]!.push({ to: b, w });
    adj[b]!.push({ to: a, w });
  };

  const padIndices: number[] = [];
  for (const pad of world.pads) {
    padIndices.push(addNode(pad.x, pad.y));
  }

  for (const edge of world.edges) {
    const samples = edge.roadSamples;
    let prevIdx = -1;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]!;
      const curIdx = addNode(s[0], s[1]);
      if (prevIdx >= 0) addLink(prevIdx, curIdx);
      prevIdx = curIdx;
    }
    // 도로 양 끝점을 가까운 광장 중심과 확실히 연결
    const firstS = samples[0];
    const lastS = samples[samples.length - 1];
    for (const endPt of [firstS, lastS]) {
      if (!endPt) continue;
      const eIdx = addNode(endPt[0], endPt[1]);
      for (const pIdx of padIndices) {
        const pp = pts[pIdx]!;
        if (Math.hypot(pp[0] - endPt[0], pp[1] - endPt[1]) <= 150) {
          addLink(eIdx, pIdx);
        }
      }
    }
  }

  // 시작점과 목표점을 그래프의 보행 가능한 인접 웨이포인트에 연결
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
      const p = pts[i]!;
      const dist = Math.hypot(p[0] - ex, p[1] - ey);
      if (dist <= 260) candidates.push({ idx: i, dist });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    let linked = 0;
    for (const c of candidates) {
      const p = pts[c.idx]!;
      if (isStraightLineWalkable(world, ex, ey, p[0], p[1], 18)) {
        addLink(extIdx, c.idx);
        linked += 1;
        if (linked >= 4) break;
      }
    }
    // 혹시 직선 연결 후보가 없으면 가장 가까운 웨이포인트에 연결
    if (linked === 0 && candidates[0]) {
      addLink(extIdx, candidates[0].idx);
    } else if (linked === 0 && baseCount > 0) {
      let nearest = 0;
      let nearestDist = Infinity;
      for (let i = 0; i < baseCount; i++) {
        const d = Math.hypot(pts[i]![0] - ex, pts[i]![1] - ey);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = i;
        }
      }
      addLink(extIdx, nearest);
    }
  };

  connectExternal(startIdx, startX, startY);
  connectExternal(goalIdx, gx, gy);

  // Dijkstra 최단 경로 탐색
  const n = pts.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);
  dist[startIdx] = 0;

  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i]! < best) {
        best = dist[i]!;
        u = i;
      }
    }
    if (u === -1 || u === goalIdx) break;
    visited[u] = 1;
    for (const edge of adj[u]!) {
      const nd = best + edge.w;
      if (nd < dist[edge.to]!) {
        dist[edge.to] = nd;
        prev[edge.to] = u;
      }
    }
  }

  if (prev[goalIdx] === -1) return [];

  const rawPath: [number, number][] = [];
  let cur = goalIdx;
  while (cur !== -1) {
    rawPath.push(pts[cur]!);
    cur = prev[cur]!;
  }
  rawPath.reverse();

  // 시작점 제거 후 직선 단축(string-pulling)으로 자연스러운 곡선 보행 경로 생성
  const smoothed: [number, number][] = [];
  let anchorIdx = 0;
  while (anchorIdx < rawPath.length - 1) {
    let nextIdx = anchorIdx + 1;
    const anchor = rawPath[anchorIdx]!;
    for (let probe = rawPath.length - 1; probe > anchorIdx + 1; probe--) {
      const target = rawPath[probe]!;
      if (isStraightLineWalkable(world, anchor[0], anchor[1], target[0], target[1], 16)) {
        nextIdx = probe;
        break;
      }
    }
    smoothed.push(rawPath[nextIdx]!);
    anchorIdx = nextIdx;
  }

  return smoothed;
}

/** 특정 노드의 이전(들어오는) · 다음(나가는) · 대비 연결 관계 조회 — 큰 그림 맥락 바에 사용 */
export interface NodeNeighborLink {
  edgeId: string;
  direction: 'in' | 'out' | 'both';
  kind: EdgeKind;
  label: string;
  targetId: string;
  targetTitle: string;
  targetOrderNum?: number;
  isFinal?: boolean;
}

export function getNodeNeighbors(world: TopDownWorld, nodeId: string): {
  incoming: NodeNeighborLink[];
  outgoing: NodeNeighborLink[];
  connectedNodeIds: Set<string>;
  connectedEdgeIds: Set<string>;
} {
  const boardById = new Map(world.boards.map((b) => [b.nodeId, b]));
  const incoming: NodeNeighborLink[] = [];
  const outgoing: NodeNeighborLink[] = [];
  const connectedNodeIds = new Set<string>([nodeId]);
  const connectedEdgeIds = new Set<string>();

  for (const e of world.edges) {
    if (e.fromId === nodeId) {
      connectedEdgeIds.add(e.id);
      connectedNodeIds.add(e.toId);
      if (e.toId === FINAL_NODE_ID) {
        outgoing.push({
          edgeId: e.id,
          direction: 'out',
          kind: e.kind,
          label: e.label,
          targetId: FINAL_NODE_ID,
          targetTitle: world.finalPortal.title,
          isFinal: true,
        });
      } else {
        const b = boardById.get(e.toId);
        if (b) {
          outgoing.push({
            edgeId: e.id,
            direction: e.kind === 'compare' ? 'both' : 'out',
            kind: e.kind,
            label: e.label,
            targetId: b.nodeId,
            targetTitle: stripMd(b.node.title),
            targetOrderNum: b.orderNum,
          });
        }
      }
    } else if (e.toId === nodeId) {
      connectedEdgeIds.add(e.id);
      connectedNodeIds.add(e.fromId);
      const b = boardById.get(e.fromId);
      if (b) {
        const link: NodeNeighborLink = {
          edgeId: e.id,
          direction: e.kind === 'compare' ? 'both' : 'in',
          kind: e.kind,
          label: e.label,
          targetId: b.nodeId,
          targetTitle: stripMd(b.node.title),
          targetOrderNum: b.orderNum,
        };
        if (e.kind === 'compare') outgoing.push(link);
        else incoming.push(link);
      }
    }
  }

  return { incoming, outgoing, connectedNodeIds, connectedEdgeIds };
}

/** 미등록 챕터용 비대칭 2단 흐름 폴백 레이아웃 (기계적 대칭/일직선 회피) */
function buildFallbackWorld(
  chapterNumber: number,
  chapterTitle: string,
  units: UnitInput[],
): TopDownWorld {
  const flat = units.flatMap((u, uIdx) => u.nodes.map((node) => ({ node, unitLabel: u.unitLabel, uIdx })));
  const cols = Math.max(3, Math.ceil(flat.length / 2));
  const width = Math.max(2200, cols * 540 + 480);
  const height = 1520;
  const tones: RegionTone[] = ['blue', 'teal', 'purple', 'amber'];

  const regions: MapRegion[] = units.slice(0, 4).map((u, idx) => {
    const startX = 90 + idx * Math.floor((width - 180) / Math.max(1, Math.min(4, units.length)));
    const w = Math.floor((width - 220) / Math.max(1, Math.min(4, units.length)));
    return {
      id: `fb-reg-${idx}`,
      title: u.unitLabel,
      subtitle: `${chapterNumber}장 핵심 흐름`,
      tone: tones[idx % tones.length]!,
      x: startX,
      y: 90,
      w,
      h: height - 180,
      motif: 'evolution-timeline',
    };
  });

  const coords = new Map<string, [number, number]>();
  const boards: MapBoard[] = [];
  const pads: MapPad[] = [];
  const edges: MapEdge[] = [];
  const pickups: FieldPickup[] = [];

  flat.forEach(({ node, unitLabel, uIdx }, i) => {
    const row = Math.floor(i / cols);
    const colInRow = row % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    const x = 320 + colInRow * 540 + (row % 2 === 1 ? 80 : 0);
    const y = 360 + row * 600 + (i % 2 === 0 ? -48 : 48);
    const cid = canonicalNodeId(node.id);
    coords.set(cid, [x, y]);
    const tone = tones[uIdx % tones.length]!;
    pads.push({ id: `pad-${cid}`, x, y, r: NODE_PAD_RADIUS, kind: 'node', tone });
    boards.push({
      nodeId: cid,
      rawNodeId: node.id,
      node,
      unitLabel,
      orderNum: i + 1,
      x,
      y,
      signX: x,
      signY: y - 26,
      mobHomeX: x + 62,
      mobHomeY: y + 14,
      portalX: x + 62,
      portalY: y + 14,
      regionId: regions[uIdx % Math.max(1, regions.length)]?.id ?? 'fb-reg-0',
      regionTitle: unitLabel,
      motif: regions[uIdx % Math.max(1, regions.length)]?.motif ?? 'evolution-timeline',
      tone,
      macroRole: `${unitLabel} 핵심 개념`,
    });
  });

  for (let i = 0; i < boards.length - 1; i++) {
    const a = boards[i]!;
    const b = boards[i + 1]!;
    const pts: [number, number][] = [[a.x, a.y], [b.x, b.y]];
    const roadSamples = sampleOrganicRoad(pts, i % 2 === 0 ? 1 : -1);
    const [lx, ly] = pointAlongPolyline(roadSamples, 0.5);
    edges.push({
      id: `edge-${a.nodeId}-${b.nodeId}`,
      fromId: a.nodeId,
      toId: b.nodeId,
      kind: 'causal',
      label: a.node.next ? stripMd(a.node.next).slice(0, 18) : '다음 개념으로',
      width: 78,
      points: pts,
      roadSamples,
      labelX: lx,
      labelY: ly,
    });
  }

  // 각 개념의 핵심 요소(①②③)를 모두 수집품으로 배치 (시험 범위 내 상세 설명 포함, 보행 가능한 위치 보장)
  for (const b of boards) {
    const items = b.node.items ?? [];
    const nodeTitle = stripMd(b.node.title);
    const trap = b.node.traps?.[0] ? stripMd(b.node.traps[0]) : undefined;
    const count = Math.max(1, items.length);
    items.forEach((it, k) => {
      const ang = (k / count) * Math.PI * 2 + 0.55;
      const px = Math.round(b.x + Math.cos(ang) * 58);
      const py = Math.round(b.y + Math.sin(ang) * 58);
      const detail = it.sub?.length ? it.sub.map(stripMd).join(' · ') : nodeTitle;
      pickups.push({
        id: `concept:${b.nodeId}:${k}`,
        nodeId: b.nodeId,
        nodeTitle,
        unitLabel: b.unitLabel,
        x: px,
        y: py,
        emoji: PICKUP_EMOJIS[(b.orderNum + k) % PICKUP_EMOJIS.length]!,
        name: stripMd(it.text),
        hint: detail,
        trap,
        xp: 40,
      });
    });
  }

  const last = boards.at(-1);
  const finalX = last ? Math.min(width - 190, last.x + 420) : width - 240;
  const finalY = last ? last.y : height / 2;
  pads.push({ id: 'pad-final', x: finalX, y: finalY, r: FINAL_PAD_RADIUS, kind: 'final', tone: 'amber' });
  if (last) {
    const pts: [number, number][] = [[last.x, last.y], [finalX, finalY]];
    const roadSamples = sampleOrganicRoad(pts, 1);
    const [lx, ly] = pointAlongPolyline(roadSamples, 0.5);
    edges.push({
      id: `edge-${last.nodeId}-final`,
      fromId: last.nodeId,
      toId: FINAL_NODE_ID,
      kind: 'zoom',
      label: `${chapterNumber}장 총결산`,
      width: 82,
      points: pts,
      roadSamples,
      labelX: lx,
      labelY: ly,
    });
  }

  const guides = buildGuidesForWorld(chapterNumber, regions, boards);
  const finalPortal = {
    id: FINAL_NODE_ID,
    x: finalX,
    y: finalY,
    chapterNumber,
    chapterTitle,
    title: `${chapterNumber}장 종합 결전`,
  };
  const mobs = buildPathwayMobs(chapterNumber, boards, edges, pads, guides, finalPortal);
  const first = boards[0];
  return {
    chapterNumber,
    chapterTitle,
    width,
    height,
    spawnX: first ? first.x + 8 : 320,
    spawnY: first ? first.y + 62 : 360,
    regions,
    pads,
    edges,
    boards,
    mobs,
    guides,
    pickups,
    finalPortal,
  };
}

export function buildTopDownWorld(
  chapterNumber: number,
  chapterTitle: string,
  units: UnitInput[],
): TopDownWorld {
  const rawBp = CHAPTER_BLUEPRINTS[chapterNumber];
  if (!rawBp) return buildFallbackWorld(chapterNumber, chapterTitle, units);
  const bp = scaleBlueprint(rawBp);

  const regionById = new Map(bp.regions.map((r) => [r.id, r]));
  const resolveId = (rawId: string) => {
    const cid = canonicalNodeId(rawId);
    return bp.nodes[cid] ? cid : rawId;
  };
  const flatNodes = units.flatMap((u) =>
    u.nodes.map((node) => ({ node, cid: resolveId(node.id), unitLabel: u.unitLabel })),
  );

  // 좌표 맵 (노드 + 최종 결전)
  const coordOf = new Map<string, [number, number]>();
  coordOf.set(FINAL_NODE_ID, [bp.finalPortal.x, bp.finalPortal.y]);
  for (const { cid } of flatNodes) {
    const slot = bp.nodes[cid];
    if (slot) coordOf.set(cid, [slot.x, slot.y]);
  }

  // 노드별 연결 각도 수집 (포탈/몹이 길을 막지 않도록 빈 각도 계산용)
  const anglesByNode = new Map<string, number[]>();
  const addAngle = (id: string, angle: number) => {
    const arr = anglesByNode.get(id) ?? [];
    arr.push(angle);
    anglesByNode.set(id, arr);
  };

  const edges: MapEdge[] = [];
  bp.edges.forEach((spec, eIdx) => {
    const fromPt = coordOf.get(spec.from);
    const toPt = coordOf.get(spec.to);
    if (!fromPt || !toPt) return;
    const points: [number, number][] = spec.via ? [fromPt, spec.via, toPt] : [fromPt, toPt];
    const roadSamples = sampleOrganicRoad(points, eIdx % 2 === 0 ? 1 : -1);
    const p1 = roadSamples[1] ?? points[1]!;
    const pPrev = roadSamples[roadSamples.length - 2] ?? points[points.length - 2]!;
    addAngle(spec.from, Math.atan2(p1[1] - fromPt[1], p1[0] - fromPt[0]));
    addAngle(spec.to, Math.atan2(pPrev[1] - toPt[1], pPrev[0] - toPt[0]));
    const [labelX, labelY] = pointAlongPolyline(roadSamples, 0.5);
    edges.push({
      id: `edge-${spec.from}-${spec.to}`,
      fromId: spec.from,
      toId: spec.to,
      kind: spec.kind,
      label: spec.label,
      via: spec.via,
      width: spec.kind === 'zoom' ? 84 : spec.kind === 'causal' ? 78 : 74,
      points,
      roadSamples,
      labelX,
      labelY,
    });
  });

  const pads: MapPad[] = [];
  const boards: MapBoard[] = [];
  const pickups: FieldPickup[] = [];

  flatNodes.forEach(({ node, cid, unitLabel }, idx) => {
    const slot = bp.nodes[cid];
    const x = slot?.x ?? 260 + (idx % 5) * 320;
    const y = slot?.y ?? 260 + Math.floor(idx / 5) * 340;
    const region = slot ? regionById.get(slot.regionId) : bp.regions[0];
    const tone: RegionTone = region?.tone ?? 'blue';
    const [portalX, portalY] = computeOpenPortalPos(x, y, anglesByNode.get(cid) ?? [], 62);

    // 나무 게시판은 개념 광장 상단 중앙에 정갈하게 세워 아래쪽 보행 공간과 아메바가 제목을 가리지 않게 한다
    const signX = Math.round(x);
    const signY = Math.round(y - 26);
    const mobHomeX = Math.round(x + 62);
    const mobHomeY = Math.round(y + 14);

    pads.push({ id: `pad-${cid}`, x, y, r: NODE_PAD_RADIUS, kind: 'node', tone });
    boards.push({
      nodeId: cid,
      rawNodeId: node.id,
      node,
      unitLabel,
      orderNum: idx + 1,
      x,
      y,
      signX,
      signY,
      mobHomeX,
      mobHomeY,
      portalX,
      portalY,
      regionId: region?.id ?? 'default',
      regionTitle: region?.title ?? unitLabel,
      motif: region?.motif ?? 'evolution-timeline',
      tone,
      macroRole: slot?.macroRole ?? `${unitLabel} 핵심 개념`,
    });
  });

  pads.push({
    id: 'pad-final',
    x: bp.finalPortal.x,
    y: bp.finalPortal.y,
    r: FINAL_PAD_RADIUS,
    kind: 'final',
    tone: 'amber',
  });

  // 해당 개념에 나오는 모든 핵심 요소(①②③)를 보행 가능한 구역(노드 주변 + 연결 길목)에 수집품으로 배치
  // → 개념 하나하나를 맵을 돌아다니며 획득하고, 시험 범위 내 정확한 설명과 XP를 얻는 동기부여 구조
  const incidentByNode = new Map<string, MapEdge[]>();
  for (const e of edges) {
    const a = incidentByNode.get(e.fromId) ?? [];
    a.push(e);
    incidentByNode.set(e.fromId, a);
    const bList = incidentByNode.get(e.toId) ?? [];
    bList.push(e);
    incidentByNode.set(e.toId, bList);
  }

  const pickEmojiForItem = (text: string, fallbackIdx: number): string => {
    if (/화석|지층|시조새|공룡|뼈|골격/.test(text)) return '🦴';
    if (/유전|DNA|RNA|서열|분자|교차|돌연변이|배수|염색체|호미오|Hox/.test(text)) return '🧬';
    if (/금어초|식물|꽃|종자|관다발|선태|양치|엽록/.test(text)) return '🌿';
    if (/세균|원핵|고세균|바이러스|항생제|독소|페니실린/.test(text)) return '🦠';
    if (/균류|균사|지의류|균근|포자/.test(text)) return '🍄';
    if (/심장|혈액|혈관|적혈구|헤모글로빈|혈소판|피브린|림프|혈압/.test(text)) return '🩸';
    if (/호흡|폐|아가미|기체|산소|CO₂|부분압|환기/.test(text)) return '🫧';
    if (/뇌|신경|시냅스|활동전위|전달물질|해마|뇌파|BCI/.test(text)) return '⚡';
    if (/시각|빛|눈|간상|원추|로돕신|청각|소리|감각|수용기/.test(text)) return '👁️';
    if (/평형|조건|빈도|계산|반감기|연대|비교|분류|이명법/.test(text)) return '⚖️';
    if (/항해|비글|섬|대륙|판구조|지리|분포/.test(text)) return '🧭';
    if (/선택|적응|부동|병목|창시자|교배|격리|종분화/.test(text)) return '🪶';
    return PICKUP_EMOJIS[fallbackIdx % PICKUP_EMOJIS.length]!;
  };

  const usedPickupPts: [number, number][] = [];
  for (const b of boards) {
    const items = b.node.items ?? [];
    const nodeTitle = stripMd(b.node.title);
    const trap = b.node.traps?.[0] ? stripMd(b.node.traps[0]) : undefined;
    const inc = incidentByNode.get(b.nodeId) ?? [];
    const portalAngle = Math.atan2(b.portalY - b.y, b.portalX - b.x);

    items.forEach((it, k) => {
      const label = stripMd(it.text);
      const detail = it.sub?.length ? it.sub.map(stripMd).join(' · ') : nodeTitle;
      let px = b.x;
      let py = b.y;
      let placed = false;

      // 1순위: 인접 연결 통로 위(노드에서 102px 떨어진 지점)에 놓아 길목을 따라 걸으며 자연스럽게 수집
      const edgeCandidate = inc[k];
      if (edgeCandidate) {
        const fromHere = edgeCandidate.fromId === b.nodeId;
        const pts = fromHere ? edgeCandidate.points : [...edgeCandidate.points].reverse();
        const [cx, cy] = pointAlongPolyline(pts, 0.30);
        const farEnough =
          Math.hypot(cx - b.x, cy - b.y) >= 72 &&
          Math.hypot(cx - b.portalX, cy - b.portalY) >= 48 &&
          !usedPickupPts.some(([ux, uy]) => Math.hypot(ux - cx, uy - cy) < 46);
        if (farEnough) {
          px = cx;
          py = cy;
          placed = true;
        }
      }

      // 2순위: 포탈 반대편 보행 가능한 섬 가장자리(반지름 62px)에 균등 배치
      if (!placed) {
        for (let tryIdx = 0; tryIdx < 8; tryIdx++) {
          const ang = portalAngle + Math.PI * 0.55 + (k * 0.95) + tryIdx * 0.52;
          const cx = Math.round(b.x + Math.cos(ang) * 62);
          const cy = Math.round(b.y + Math.sin(ang) * 62);
          const collision =
            Math.hypot(cx - b.portalX, cy - b.portalY) < 42 ||
            usedPickupPts.some(([ux, uy]) => Math.hypot(ux - cx, uy - cy) < 36);
          if (!collision) {
            px = cx;
            py = cy;
            placed = true;
            break;
          }
        }
        if (!placed) {
          const fallbackAng = portalAngle + Math.PI + (k - 1) * 0.7;
          px = Math.round(b.x + Math.cos(fallbackAng) * 58);
          py = Math.round(b.y + Math.sin(fallbackAng) * 58);
        }
      }

      usedPickupPts.push([px, py]);
      pickups.push({
        id: `concept:${b.nodeId}:${k}`,
        nodeId: b.nodeId,
        nodeTitle,
        unitLabel: b.unitLabel,
        x: px,
        y: py,
        emoji: pickEmojiForItem(`${label} ${detail}`, b.orderNum + k),
        name: label,
        hint: detail,
        trap,
        xp: 40,
      });
    });
  }

  const guides = buildGuidesForWorld(chapterNumber, bp.regions, boards);
  const finalPortal = {
    id: FINAL_NODE_ID,
    x: bp.finalPortal.x,
    y: bp.finalPortal.y,
    chapterNumber,
    chapterTitle,
    title: bp.finalPortal.title,
  };
  const mobs = buildPathwayMobs(chapterNumber, boards, edges, pads, guides, finalPortal);
  const first = boards[0];
  return {
    chapterNumber,
    chapterTitle,
    width: bp.width,
    height: bp.height,
    spawnX: first ? first.x + 8 : 380,
    spawnY: first ? first.y + 62 : 460,
    regions: bp.regions,
    pads,
    edges,
    boards,
    mobs,
    guides,
    pickups,
    finalPortal,
  };
}
