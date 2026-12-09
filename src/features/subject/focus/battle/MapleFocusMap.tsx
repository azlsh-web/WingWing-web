/**
 * 생명과학 전 챕터(7·8·9·12·13장) 탑뷰 탐험 맵 + 비주얼 노벨 개념box + 길목 몹 OX 전투.
 * - 나무 게시판(개념box): 상호작용 시 곧장 비주얼 노벨 형식 개념 씬으로 진입해 '~하다' 체 설명을 빠르게 넘긴다.
 * - 길목 몹: 개념별 세부 주제에 맞춰 1~4마리+가 연결 도로(길목) 위에 배치되며, 매 전투마다 OX 풀을 순환 출제한다.
 * - 장별 안내원: 맨 처음과 구역 전환에서 짧은 반말 브릿지 대사로 흐름을 이어 준다.
 * - 가까운 곳 클릭은 길을 따라 걷고, 먼 곳(460px 초과) 클릭은 즉시 순간이동한다.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  BookOpen,
  Check,
  Compass,
  Crown,
  LocateFixed,
  Minus,
  Plus,
  Sparkles,
  Swords,
  Target,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useSubjectView } from '../../notes/view';
import { BoardReading } from './BoardReading';
import type { Asset, Material, Quiz } from '../../../../types/schema';
import { FocusText } from '../blank';
import { stepCount } from '../build';
import { FocusCard } from '../FocusCard';
import { IrisCurtain } from '../IrisCurtain';
import { useIrisTransition, type IrisOrigin } from '../useIrisTransition';
import { resolveChapterBossBattle, resolveMobBattle, resolveNodeBattle } from './adapter';
import { AmoebaSprite } from './AmoebaSprite';
import { playReturnChimeSfx } from './battleSfx';
import { BossBattleView } from './BossBattleView';
import { ChapterOverviewModal } from './ChapterOverview';
import { CHAPTER_BATTLE_PACKS } from './data';
import { CHAPTER_LESSONS } from './data/chapterLearning';
import { CHAPTER_FINAL_EMOJI, CHAPTER_FINAL_IMAGE, NODE_MAP_VISUALS } from './data/nodeProps';
import { InventoryModal, type InventoryItem } from './InventoryModal';
import { NodeLearningPanel } from './LearningJournal';
import { getLearningTarget, getNodeStudy } from './learning';
import {
  clampMapCamera,
  clampMapZoom,
  computeMapZoomBounds,
  MAP_ZOOM_STEP_FACTOR,
  relativeZoomPercent,
  wheelDeltaToZoomFactor,
  zoomCameraAroundPoint,
} from './mapCamera';
import {
  buildTopDownWorld,
  chapterViewportGradient,
  defaultMotifForChapter,
  FINAL_NODE_ID,
  findWalkPath,
  isWalkable,
  resolveWalkGoal,
  type BiomeMotif,
  type ChapterGuideNpc,
  type MapBoard,
  type UnitInput,
  type WorldMob,
} from './mapLayout';
import { EncounterBackdrop, WorldMapBackdrop } from './SceneBackdrop';
import { loadPlayerPosition, savePlayerPosition, type BattleProgress } from './storage';
import { buildDetailedStepExplanation, getConceptStepMetas } from './studyHelpers';
import type { BattleSessionConfig } from './types';
import { ChapterGuideSprite, WoodenSignSprite } from './WorldProps';
import './MapleFocusMap.css';

const WALK_SPEED = 310;
/** 확장된 인접 노드 간 길을 자연스럽게 걸을 수 있도록 원거리 순간이동 기준 거리를 넉넉히 잡는다 */
const TELEPORT_DIST = 860;
const JOY_MAX_R = 42;
const MOB_PAUSE_RADIUS = 96;
const BOARD_NEAR_RADIUS = 250;
const MOB_NEAR_RADIUS = 235;
const GUIDE_NEAR_RADIUS = 225;
const FINAL_NEAR_RADIUS = 290;

interface ReturnVfxSpec {
  kind: 'study' | 'battle' | 'final';
  label: string;
  targetNodeId?: string;
  targetMobId?: string;
}

interface ActiveReturnVfx extends ReturnVfxSpec {
  nonce: number;
}

/** 수행 후 맵 복귀 시 아메바 주위로 퍼지는 빛 파편 12개 배치 */
const RETURN_VFX_PARTICLES = [
  { deg: 0, dist: 56, delay: 0, size: 8, diamond: true },
  { deg: 30, dist: 44, delay: 0.05, size: 5, diamond: false },
  { deg: 60, dist: 62, delay: 0.02, size: 7, diamond: true },
  { deg: 90, dist: 46, delay: 0.08, size: 5, diamond: false },
  { deg: 120, dist: 60, delay: 0.03, size: 8, diamond: true },
  { deg: 150, dist: 42, delay: 0.09, size: 5, diamond: false },
  { deg: 180, dist: 56, delay: 0.01, size: 8, diamond: true },
  { deg: 210, dist: 46, delay: 0.06, size: 5, diamond: false },
  { deg: 240, dist: 64, delay: 0.04, size: 7, diamond: true },
  { deg: 270, dist: 52, delay: 0.07, size: 6, diamond: false },
  { deg: 300, dist: 60, delay: 0.02, size: 8, diamond: true },
  { deg: 330, dist: 44, delay: 0.1, size: 5, diamond: false },
] as const;

export interface ChapterSwitchItem {
  id: string;
  chapterNumber: number;
  title: string;
}

interface MapleFocusMapProps {
  chapterNumber: number;
  chapterTitle: string;
  units: UnitInput[];
  urls: Map<string, string>;
  materials?: Material[];
  assets?: Asset[];
  quizMap: Map<string, Quiz[]>;
  progress: BattleProgress;
  chapters?: ChapterSwitchItem[];
  onSwitchChapter?: (chapterId: string) => void;
  onStudyNode: (nodeId: string) => void;
  onLootReview?: (lootId: string) => void;
  onVictory: (battleKey: string, maxCombo: number, lootId: string, extraClearedKey?: string) => void;
  onClose: () => void;
  /** 맵 레이아웃·카메라·주요 이미지가 첫 페인트 준비를 마쳤을 때 아이리스 열림과 동기화 */
  onReady?: () => void;
}

/** 컨테이너 안의 주요 이미지가 디코딩을 마칠 때까지 상한 시간 내에서 대기한다 */
function waitForImagesIn(root: HTMLElement | null, maxWaitMs = 1100): Promise<void> {
  if (!root || typeof window === 'undefined') return Promise.resolve();
  const imgs = Array.from(root.querySelectorAll('img')).filter((img) => {
    if (img.loading === 'lazy') return false;
    if (!img.getAttribute('src')) return false;
    // 이미 실패한 이미지(naturalWidth === 0 && complete)는 다시 로드되지 않으므로 건너뛴다
    if (img.complete && img.naturalWidth === 0) return false;
    return true;
  });
  if (imgs.length === 0) return Promise.resolve();

  const waitOne = (img: HTMLImageElement) => {
    const decodeImg = () =>
      typeof img.decode === 'function' ? img.decode().catch(() => undefined) : Promise.resolve();

    if (img.complete && img.naturalWidth > 0) {
      return decodeImg();
    }
    return new Promise<void>((resolve) => {
      const done = () => {
        img.removeEventListener('load', done);
        img.removeEventListener('error', done);
        void decodeImg().then(() => resolve());
      };
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  };

  return Promise.race([
    Promise.all(imgs.map(waitOne)).then(() => undefined),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, maxWaitMs);
    }),
  ]);
}

type ActiveScene =
  | { kind: 'map' }
  | { kind: 'concept'; board: MapBoard; stepIdx: number }
  | { kind: 'battle'; config: BattleSessionConfig; motif: BiomeMotif };

type TalkTarget =
  | { kind: 'sign'; nodeId: string }
  | { kind: 'mob'; mobId: string; nodeId: string }
  | { kind: 'guide'; guideId: string }
  | { kind: 'final' };

interface MobPose {
  x: number;
  y: number;
  facing: 'left' | 'right';
  paused: boolean;
}

/** 길목 방향(patrolDirX, patrolDirY)을 따라 보행 가능 도로 위를 차분하게 순찰하는 좌표 계산 */
function mobPosFromPhase(mob: WorldMob, phase: number): { x: number; y: number; facing: 'left' | 'right' } {
  const offset = Math.sin(phase) * 6;
  const vel = Math.cos(phase);
  const vx = mob.patrolDirX * vel;
  return {
    x: Math.round(mob.homeX + mob.patrolDirX * offset),
    y: Math.round(mob.homeY + mob.patrolDirY * offset),
    facing: vx < -0.05 ? 'left' : 'right',
  };
}

function measurePathLength(startX: number, startY: number, path: [number, number][]): number {
  let len = 0;
  let cx = startX;
  let cy = startY;
  for (const [nx, ny] of path) {
    len += Math.hypot(nx - cx, ny - cy);
    cx = nx;
    cy = ny;
  }
  return len;
}

/** 가까이 다가간 상호작용 대상 감지 (머리 위 [Space] 힌트 표시용) */
function findNearbyTarget(
  world: ReturnType<typeof buildTopDownWorld>,
  mobPositions: Map<string, MobPose>,
  px: number,
  py: number,
): TalkTarget | null {
  let bestDist = Infinity;
  let best: TalkTarget | null = null;

  const tryPick = (dist: number, limit: number, target: TalkTarget) => {
    if (dist <= limit && dist < bestDist) {
      bestDist = dist;
      best = target;
    }
  };

  tryPick(Math.hypot(world.finalPortal.x - px, world.finalPortal.y - py), 104, { kind: 'final' });
  for (const g of world.guides) {
    tryPick(Math.hypot(g.x - px, g.y - py), 74, { kind: 'guide', guideId: g.id });
  }
  for (const m of world.mobs) {
    const mp = mobPositions.get(m.id);
    if (mp) tryPick(Math.hypot(mp.x - px, mp.y - py), 72, { kind: 'mob', mobId: m.id, nodeId: m.nodeId });
  }
  for (const b of world.boards) {
    tryPick(Math.hypot(b.signX - px, b.signY - py), 98, { kind: 'sign', nodeId: b.nodeId });
  }
  return best;
}

function buildInitialMobMap(mobs: WorldMob[]): {
  phases: Map<string, number>;
  poses: Map<string, MobPose>;
} {
  const phases = new Map<string, number>();
  const poses = new Map<string, MobPose>();
  for (const m of mobs) {
    const phase = m.orderIndex * 1.45;
    phases.set(m.id, phase);
    const p = mobPosFromPhase(m, phase);
    poses.set(m.id, { ...p, paused: true });
  }
  return { phases, poses };
}

/** 챕터 전환 시 탐험 위치·카메라·씬 상태가 깔끔히 초기화되도록 key로 분리 */
export function MapleFocusMap(props: MapleFocusMapProps) {
  return <MapleFocusMapInner key={props.chapterNumber} {...props} />;
}

function MapleFocusMapInner({
  chapterNumber,
  chapterTitle,
  units,
  urls,
  materials,
  assets,
  quizMap,
  progress,
  chapters,
  onSwitchChapter,
  onStudyNode,
  onLootReview,
  onVictory,
  onClose,
  onReady,
}: MapleFocusMapProps) {
  const { revised } = useSubjectView();
  const world = useMemo(
    () => buildTopDownWorld(chapterNumber, chapterTitle, units),
    [chapterNumber, chapterTitle, units],
  );

  const chapterPack = CHAPTER_BATTLE_PACKS[String(chapterNumber)];
  const chapterLesson = CHAPTER_LESSONS[chapterNumber];
  const linkedChapterId = chapters?.find((chapter) => chapter.chapterNumber === chapterLesson?.handoff.chapter)?.id;
  const studiedSet = useMemo(() => new Set(progress.studiedNodeIds), [progress.studiedNodeIds]);
  const clearedSet = useMemo(() => new Set(progress.clearedKeys), [progress.clearedKeys]);
  const lootSet = useMemo(() => new Set(progress.collectedLootIds), [progress.collectedLootIds]);
  const getStudy = useCallback((nodeId: string) => getNodeStudy(world, nodeId), [world]);
  const getNodeBattle = useCallback((board: MapBoard) => resolveNodeBattle(
    board.node,
    chapterNumber,
    quizMap.get(board.rawNodeId) ?? quizMap.get(board.nodeId) ?? [],
  ), [chapterNumber, quizMap]);

  const inventoryItems = useMemo<InventoryItem[]>(() => {
    const list: InventoryItem[] = world.boards.map((b) => {
      const meta = chapterPack?.nodeBosses[b.nodeId];
      const vis = NODE_MAP_VISUALS[b.nodeId];
      const cleanTitle = b.node.title.replace(/\\/g, '');
      return {
        key: `node:${b.nodeId}`,
        nodeId: b.nodeId,
        bossName: meta?.name ?? cleanTitle,
        conceptTitle: cleanTitle,
        imageUrl: meta?.avatarUrl ?? vis?.imageUrl,
        loot: meta?.loot ?? {
          id: `loot-${b.nodeId}`,
          name: `${cleanTitle}의 증표`,
          emoji: vis?.emoji ?? '✨',
          rarity: 'common',
          summary: `${cleanTitle}의 핵심 개념을 정리한 증표이다.`,
        },
      };
    });
    if (chapterPack?.chapterBoss) {
      list.push({
        key: `chapter:${chapterNumber}`,
        bossName: chapterPack.chapterBoss.name,
        conceptTitle: `${chapterNumber}장 종합 결전`,
        imageUrl: chapterPack.chapterBoss.avatarUrl ?? CHAPTER_FINAL_IMAGE[String(chapterNumber)],
        loot: chapterPack.chapterBoss.loot,
      });
    }
    return list;
  }, [chapterNumber, chapterPack, world.boards]);

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const [viewSize, setViewSize] = useState({ w: 1200, h: 680 });
  const zoomBounds = useMemo(
    () => computeMapZoomBounds(viewSize.w, viewSize.h, world.width, world.height),
    [viewSize.w, viewSize.h, world.width, world.height],
  );
  const defaultZoom = zoomBounds.default;
  const [zoom, setZoom] = useState<number | null>(null);
  const effectiveScale = zoom !== null ? clampMapZoom(zoom, zoomBounds) : defaultZoom;
  const scaleRef = useRef(effectiveScale);
  const zoomBoundsRef = useRef(zoomBounds);
  const viewSizeRef = useRef(viewSize);

  const clampCam = useCallback(
    (cx: number, cy: number, scale: number, vw: number, vh: number) =>
      clampMapCamera(cx, cy, scale, vw, vh, world.width, world.height),
    [world.width, world.height],
  );

  useLayoutEffect(() => {
    scaleRef.current = effectiveScale;
    zoomBoundsRef.current = zoomBounds;
    viewSizeRef.current = viewSize;
  }, [effectiveScale, zoomBounds, viewSize]);

  // 이 챕터에서 마지막으로 머물렀던 캐릭터 위치를 복원한다 (보행 불가능 좌표면 가장 가까운 길 또는 스폰으로 보정)
  const initialPose = useMemo(() => {
    const saved = loadPlayerPosition(chapterNumber);
    if (saved) {
      if (isWalkable(world, saved.x, saved.y)) return saved;
      const snapped = resolveWalkGoal(world, saved.x, saved.y);
      if (snapped && Math.hypot(snapped[0] - saved.x, snapped[1] - saved.y) <= 140) {
        return { x: snapped[0], y: snapped[1], facing: saved.facing };
      }
    }
    return { x: world.spawnX, y: world.spawnY, facing: 'right' as const };
  }, [chapterNumber, world]);

  const [camPos, setCamPos] = useState(() => ({
    x: Math.min(0, Math.max(1200 - world.width * 0.92, 600 - initialPose.x * 0.92)),
    y: Math.min(0, Math.max(680 - world.height * 0.92, 340 - initialPose.y * 0.92)),
  }));
  const camRef = useRef(camPos);
  const manualPanRef = useRef(false);
  const [isManualPan, setIsManualPan] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const panDragRef = useRef<{ startX: number; startY: number; cx: number; cy: number; moved: boolean } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startMidX: number;
    startMidY: number;
    startScale: number;
    startCamX: number;
    startCamY: number;
    didPan: boolean;
  } | null>(null);
  const suppressClickAfterPinchRef = useRef(false);
  const didCenterInitialRef = useRef(false);

  // 아메바 위치 & 이동 + 클릭 이동/원거리 순간이동
  const playerRef = useRef({
    x: initialPose.x,
    y: initialPose.y,
    facing: initialPose.facing as 'left' | 'right',
    walking: false,
  });

  const persistCurrentPos = useCallback(() => {
    const p = playerRef.current;
    savePlayerPosition(chapterNumber, { x: p.x, y: p.y, facing: p.facing });
  }, [chapterNumber]);

  useEffect(() => () => persistCurrentPos(), [persistCurrentPos]);

  // 현재 활성 씬 (맵 / 개념 보기 / OX 전투)
  const [scene, setScene] = useState<ActiveScene>({ kind: 'map' });

  // 첫 페인트 전에 뷰포트 크기와 초기 카메라 위치를 동기 측정해 아이리스가 열릴 때 위치 튐이 없게 한다
  useLayoutEffect(() => {
    if (scene.kind !== 'map') return;
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth === 0 || el.clientHeight === 0) return;
      const w = Math.max(320, el.clientWidth);
      const h = Math.max(260, el.clientHeight);
      setViewSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      // 실제 뷰포트 크기를 처음 측정한 직후 복원된 캐릭터 위치를 화면 중앙에 맞춘다
      if (!didCenterInitialRef.current) {
        didCenterInitialRef.current = true;
        const initBounds = computeMapZoomBounds(w, h, world.width, world.height);
        const initScale = initBounds.default;
        scaleRef.current = initScale;
        zoomBoundsRef.current = initBounds;
        viewSizeRef.current = { w, h };
        const p = playerRef.current;
        const centered = clampCam(w / 2 - p.x * initScale, h / 2 - p.y * initScale, initScale, w, h);
        camRef.current = centered;
        setCamPos(centered);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scene.kind, clampCam, world.width, world.height]);

  // 맵 초기 마운트·이미지 디코딩이 끝난 뒤 외부 아이리스(집중모드 진입·챕터 전환)가 열리도록 신호를 보낸다
  const reportedReadyRef = useRef(false);
  useEffect(() => {
    if (reportedReadyRef.current || scene.kind !== 'map') return;
    let cancelled = false;
    void waitForImagesIn(viewportRef.current, 1100).then(() => {
      if (cancelled || reportedReadyRef.current) return;
      reportedReadyRef.current = true;
      onReady?.();
    });
    return () => {
      cancelled = true;
    };
  }, [scene.kind, onReady]);
  const walkPathRef = useRef<[number, number][]>([]);
  const pendingInteractRef = useRef<TalkTarget | null>(null);
  const [walkMarker, setWalkMarker] = useState<{ x: number; y: number; warp?: boolean; nonce: number } | null>(null);
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const joyVecRef = useRef({ dx: 0, dy: 0 });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });
  const joyBaseRef = useRef<HTMLDivElement>(null);

  const [renderPos, setRenderPos] = useState({
    x: initialPose.x,
    y: initialPose.y,
    facing: initialPose.facing as 'left' | 'right',
    walking: false,
  });

  // 길목 몹별 독립 순찰 상태
  const initialMobs = useMemo(() => buildInitialMobMap(world.mobs), [world.mobs]);
  const mobPhasesRef = useRef<Map<string, number>>(initialMobs.phases);
  const mobPosRef = useRef<Map<string, MobPose>>(initialMobs.poses);
  const [mobPositions, setMobPositions] = useState<Map<string, MobPose>>(() => initialMobs.poses);

  const conceptScrollRef = useRef<HTMLDivElement>(null);
  const conceptNodeKey = scene.kind === 'concept' ? scene.board.nodeId : '';
  const conceptStepIdx = scene.kind === 'concept' ? scene.stepIdx : -1;

  // 비주얼 노벨 개념 공간에서 스텝 이동 시 현재 [data-step]으로 자동 스크롤
  useEffect(() => {
    if (revised || !conceptNodeKey || conceptStepIdx < 0) return;
    const frame = requestAnimationFrame(() => {
      const box = conceptScrollRef.current;
      if (!box) return;
      if (conceptStepIdx === 0) {
        box.scrollTop = 0;
        return;
      }
      const el = box.querySelector<HTMLElement>(`[data-step="${conceptStepIdx}"]`);
      if (!el) return;
      const boxRect = box.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const desiredTop = box.scrollTop + (elRect.top - boxRect.top) - Math.min(84, box.clientHeight * 0.22);
      box.scrollTo({ top: Math.max(0, desiredTop), behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [revised, conceptNodeKey, conceptStepIdx]);

  // 씬 전환 (원형 아이리스 와이프: 플레이어 위치에서 동그랗게 닫힘 → 씬 교체 → 동그랗게 열림)
  const { phase: irisPhase, origin: irisOrigin, isClosedOrClosing, runTransition } = useIrisTransition();
  const [returnVfx, setReturnVfx] = useState<ActiveReturnVfx | null>(null);
  const vfxTimersRef = useRef<number[]>([]);
  const sessionVictoryRef = useRef<ReturnVfxSpec | null>(null);

  const clearReturnVfxTimers = useCallback(() => {
    for (const id of vfxTimersRef.current) window.clearTimeout(id);
    vfxTimersRef.current = [];
  }, []);

  useEffect(() => () => clearReturnVfxTimers(), [clearReturnVfxTimers]);

  // 시각 위계 계산: 현재 집중 목표(다음 수행 노드) · 활성 진행 길 · 완료된 길 · 깨어 있을 몹
  const finalCleared = clearedSet.has(`chapter:${chapterNumber}`);
  const hierarchy = useMemo(() => {
    const practiceIds = new Set(world.boards.filter((board) => getNodeBattle(board)).map((board) => board.nodeId));
    const isNodeDone = (id: string) =>
      id === FINAL_NODE_ID
        ? finalCleared
        : studiedSet.has(id) && (!practiceIds.has(id) || clearedSet.has(`node:${id}`));

    const requiredBoards = world.boards.filter((board) => !board.node.out);
    const doneBoardCount = requiredBoards.filter((board) => isNodeDone(board.nodeId)).length;
    const objective = getLearningTarget(world, studiedSet, clearedSet, (id) => practiceIds.has(id));
    const primaryObjectiveId = objective?.nodeId ?? null;

    const completedEdgeIds = new Set<string>();
    const activeEdgeIds = new Set<string>();

    for (const e of world.edges) {
      const fromDone = isNodeDone(e.fromId);
      const toDone = isNodeDone(e.toId);
      if (fromDone && toDone) {
        completedEdgeIds.add(e.id);
      } else if (primaryObjectiveId) {
        // 완료한 노드에서 현재 목표로 이어지는 진행 경로를 강조한다
        if (e.toId === primaryObjectiveId && fromDone) {
          activeEdgeIds.add(e.id);
        } else if (e.fromId === primaryObjectiveId && toDone) {
          activeEdgeIds.add(e.id);
        }
      }
    }

    // 아직 아무 노드도 끝내지 않은 초반(또는 진입선이 없는 경우)엔 첫 목표에서 뻗어 나가는 첫 길목만 은은히 비춘다
    if (primaryObjectiveId && activeEdgeIds.size === 0) {
      const firstOut = world.edges.find((e) => e.fromId === primaryObjectiveId);
      if (firstOut) activeEdgeIds.add(firstOut.id);
    }

    const activeFrontierMobIds = new Set<string>();
    for (const m of world.mobs) {
      if (clearedSet.has(`mob:${m.id}`)) continue;
      if (activeEdgeIds.has(m.edgeId)) {
        activeFrontierMobIds.add(m.id);
      }
    }

    return {
      doneBoardCount,
      boardCount: requiredBoards.length,
      isNodeDone,
      objective,
      primaryObjectiveId,
      completedEdgeIds,
      activeEdgeIds,
      activeFrontierMobIds,
    };
  }, [world, studiedSet, clearedSet, finalCleared, getNodeBattle]);

  const activeFrontierMobsRef = useRef<ReadonlySet<string>>(hierarchy.activeFrontierMobIds);
  const clearedSetRef = useRef<ReadonlySet<string>>(clearedSet);
  useEffect(() => {
    activeFrontierMobsRef.current = hierarchy.activeFrontierMobIds;
  }, [hierarchy.activeFrontierMobIds]);
  useEffect(() => {
    clearedSetRef.current = clearedSet;
  }, [clearedSet]);

  const getPlayerIrisOrigin = useCallback((): IrisOrigin => {
    const scale = scaleRef.current;
    const cur = clampCam(camRef.current.x, camRef.current.y, scale, viewSize.w, viewSize.h);
    const p = playerRef.current;
    // 뷰포트 상단 HUD(54px)를 고려한 화면 기준 아메바 중심 좌표
    const hudOffset = 54;
    const screenX = p.x * scale + cur.x;
    const screenY = p.y * scale + cur.y + hudOffset;
    const vw = typeof window !== 'undefined' ? Math.max(320, window.innerWidth) : viewSize.w;
    const vh = typeof window !== 'undefined' ? Math.max(240, window.innerHeight) : viewSize.h + hudOffset;
    return {
      x: Math.max(0.18, Math.min(0.82, screenX / vw)),
      y: Math.max(0.18, Math.min(0.82, screenY / vh)),
    };
  }, [clampCam, viewSize.w, viewSize.h]);

  const pendingSceneReadyRef = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    pendingSceneReadyRef.current?.();
    pendingSceneReadyRef.current = null;
  }, []);

  // 내부 씬 전환(맵 ↔ 개념 ↔ 전투) 직후 새 씬 DOM과 이미지가 준비된 뒤 아이리스가 열리게 한다
  useEffect(() => {
    const resolve = pendingSceneReadyRef.current;
    if (!resolve) return;
    let cancelled = false;
    const targetRoot =
      scene.kind === 'map'
        ? viewportRef.current
        : scene.kind === 'concept'
          ? conceptScrollRef.current
          : rootRef.current;
    void waitForImagesIn(targetRoot, 900).then(() => {
      if (cancelled) return;
      if (pendingSceneReadyRef.current === resolve) {
        pendingSceneReadyRef.current = null;
      }
      resolve();
    });
    return () => {
      cancelled = true;
    };
  }, [scene]);

  const transitionTo = useCallback((
    nextScene: ActiveScene,
    afterSwap?: () => void,
    options?: { origin?: IrisOrigin; onOpenStart?: () => void },
  ) => {
    let readyPromise: Promise<void> | undefined;
    runTransition(
      () => {
        pendingSceneReadyRef.current?.();
        readyPromise = new Promise<void>((resolve) => {
          pendingSceneReadyRef.current = resolve;
        });
        setScene(nextScene);
        afterSwap?.();
      },
      {
        ignoreWhileBusy: true,
        origin: options?.origin,
        waitForReady: () => readyPromise ?? Promise.resolve(),
        onOpenStart: options?.onOpenStart,
      },
    );
  }, [runTransition]);

  // 맵 하단 비주얼 노벨 대화창 (길목 몹 / 장별 안내원 / 종합 보스)
  const [openTalk, setOpenTalk] = useState<Exclude<TalkTarget, { kind: 'sign' }> | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [showBigPicture, setShowBigPicture] = useState(false);
  const [overviewRegion, setOverviewRegion] = useState<string>();

  const movementPaused =
    scene.kind !== 'map' ||
    openTalk !== null ||
    showInventory ||
    showBigPicture ||
    isClosedOrClosing;

  const nearbyTarget =
    scene.kind === 'map' && !openTalk && !showInventory && !showBigPicture
      ? findNearbyTarget(world, mobPositions, renderPos.x, renderPos.y)
      : null;

  const clampedCam = clampCam(camPos.x, camPos.y, effectiveScale, viewSize.w, viewSize.h);
  const camX = clampedCam.x;
  const camY = clampedCam.y;
  const isPannedAway = isManualPan || Math.abs(effectiveScale - defaultZoom) > 0.12;
  const zoomPercent = relativeZoomPercent(effectiveScale, zoomBounds);
  const canZoomOut = effectiveScale > zoomBounds.min + 0.002;
  const canZoomIn = effectiveScale < zoomBounds.max - 0.002;

  const applyCamera = useCallback(
    (nx: number, ny: number, scale = scaleRef.current) => {
      const clamped = clampCam(nx, ny, scale, viewSizeRef.current.w, viewSizeRef.current.h);
      camRef.current = clamped;
      setCamPos(clamped);
    },
    [clampCam],
  );

  // 브라우저 확대가 아닌 맵 월드 카메라 시점(거리)만 안전 범위 내에서 부드럽게 조절한다
  const applyZoomTo = useCallback(
    (
      rawNextScale: number,
      anchor?: {
        x: number;
        y: number;
        targetX?: number;
        targetY?: number;
        fromStart?: { camX: number; camY: number; scale: number };
      },
    ) => {
      const bounds = zoomBoundsRef.current;
      const vs = viewSizeRef.current;
      const prevScale = anchor?.fromStart?.scale ?? scaleRef.current;
      const nextScale = clampMapZoom(rawNextScale, bounds);
      const baseCam = anchor?.fromStart
        ? { x: anchor.fromStart.camX, y: anchor.fromStart.camY }
        : clampMapCamera(camRef.current.x, camRef.current.y, prevScale, vs.w, vs.h, world.width, world.height);

      let anchorX = anchor?.x ?? vs.w / 2;
      let anchorY = anchor?.y ?? vs.h / 2;
      let targetAnchorX = anchor?.targetX ?? anchorX;
      let targetAnchorY = anchor?.targetY ?? anchorY;

      // 따라가기 모드에서는 캐릭터 위치를 중심으로 시점을 당기거나 넓혀 화면 튐을 없앤다
      if (!manualPanRef.current && !anchor?.fromStart) {
        const p = playerRef.current;
        const padX = Math.min(vs.w * 0.34, 340);
        const padY = Math.min(vs.h * 0.32, 220);
        anchorX = p.x * prevScale + baseCam.x;
        anchorY = p.y * prevScale + baseCam.y;
        targetAnchorX = Math.max(padX, Math.min(vs.w - padX, anchorX));
        targetAnchorY = Math.max(padY, Math.min(vs.h - padY, anchorY));
      }

      if (nextScale === prevScale && targetAnchorX === anchorX && targetAnchorY === anchorY) {
        return;
      }

      const nextCam = zoomCameraAroundPoint({
        camX: baseCam.x,
        camY: baseCam.y,
        prevScale,
        nextScale,
        anchorX,
        anchorY,
        targetAnchorX,
        targetAnchorY,
        viewWidth: vs.w,
        viewHeight: vs.h,
        worldWidth: world.width,
        worldHeight: world.height,
      });

      scaleRef.current = nextScale;
      camRef.current = nextCam;
      setZoom(Math.abs(nextScale - bounds.default) < 0.002 ? null : nextScale);
      setCamPos(nextCam);
    },
    [world.width, world.height],
  );

  const stepZoom = useCallback(
    (direction: 1 | -1) => {
      const factor = direction > 0 ? MAP_ZOOM_STEP_FACTOR : 1 / MAP_ZOOM_STEP_FACTOR;
      applyZoomTo(scaleRef.current * factor);
    },
    [applyZoomTo],
  );

  const resetZoomOnly = useCallback(() => {
    applyZoomTo(zoomBoundsRef.current.default);
  }, [applyZoomTo]);

  const movePlayerTo = useCallback((wx: number, wy: number, showWarpRipple = false, targetScale?: number) => {
    walkPathRef.current = [];
    pendingInteractRef.current = null;
    const prevX = playerRef.current.x;
    playerRef.current.x = wx;
    playerRef.current.y = wy;
    if (Math.abs(wx - prevX) > 4) {
      playerRef.current.facing = wx < prevX ? 'left' : 'right';
    }
    playerRef.current.walking = false;
    setRenderPos({
      x: wx,
      y: wy,
      facing: playerRef.current.facing,
      walking: false,
    });
    setWalkMarker(showWarpRipple ? { x: wx, y: wy, warp: true, nonce: Date.now() } : null);
    manualPanRef.current = false;
    setIsManualPan(false);
    const nextScale = targetScale !== undefined ? clampMapZoom(targetScale, zoomBoundsRef.current) : scaleRef.current;
    if (targetScale !== undefined) {
      scaleRef.current = nextScale;
    }
    applyCamera(viewSizeRef.current.w / 2 - wx * nextScale, viewSizeRef.current.h / 2 - wy * nextScale, nextScale);
    persistCurrentPos();
  }, [applyCamera, persistCurrentPos]);

  // 나무 게시판 상호작용 → 곧장 비주얼 노벨 형식 개념box 씬으로 입장
  const enterConceptSpace = useCallback((board: MapBoard) => {
    setOpenTalk(null);
    movePlayerTo(board.x + 8, board.y + 62);
    transitionTo(
      { kind: 'concept', board, stepIdx: 0 },
      undefined,
      { origin: getPlayerIrisOrigin() },
    );
  }, [movePlayerTo, transitionTo, getPlayerIrisOrigin]);

  // 길목 개별 몹 OX 전투 입장
  const enterMobBattle = useCallback((mob: WorldMob, board: MapBoard) => {
    const cfg = resolveMobBattle(
      mob,
      board.node,
      chapterNumber,
      quizMap.get(board.rawNodeId) ?? quizMap.get(board.nodeId) ?? [],
    );
    if (!cfg) return;
    sessionVictoryRef.current = null;
    setOpenTalk(null);
    transitionTo(
      { kind: 'battle', config: cfg, motif: board.motif },
      undefined,
      { origin: getPlayerIrisOrigin() },
    );
  }, [chapterNumber, quizMap, transitionTo, getPlayerIrisOrigin]);

  // 개념 전체 OX 전투 입장 (개념 공간 상단 [OX 대결] 버튼)
  const enterNodeBattle = useCallback((board: MapBoard) => {
    const cfg = getNodeBattle(board);
    if (!cfg) return false;
    sessionVictoryRef.current = null;
    setOpenTalk(null);
    movePlayerTo(board.x + 8, board.y + 62);
    transitionTo({ kind: 'battle', config: cfg, motif: board.motif });
    return true;
  }, [getNodeBattle, movePlayerTo, transitionTo]);

  const enterFinalBattle = useCallback(() => {
    const fallback = world.boards.flatMap((b) => quizMap.get(b.rawNodeId) ?? quizMap.get(b.nodeId) ?? []);
    const cfg = resolveChapterBossBattle(chapterNumber, chapterTitle, fallback);
    if (!cfg) return;
    sessionVictoryRef.current = null;
    setOpenTalk(null);
    transitionTo(
      { kind: 'battle', config: cfg, motif: defaultMotifForChapter(chapterNumber) },
      undefined,
      { origin: getPlayerIrisOrigin() },
    );
  }, [chapterNumber, chapterTitle, world.boards, quizMap, transitionTo, getPlayerIrisOrigin]);

  const exitToMap = useCallback((celebration?: ReturnVfxSpec) => {
    clearReturnVfxTimers();
    setReturnVfx(null);
    const origin = getPlayerIrisOrigin();
    transitionTo(
      { kind: 'map' },
      undefined,
      {
        origin,
        onOpenStart: celebration
          ? () => {
              // 아이리스가 캐릭터 주위로 열리기 시작하는 순간에 맞춰 귀환·클리어 VFX를 터뜨린다
              const triggerId = window.setTimeout(() => {
                setReturnVfx({ ...celebration, nonce: Date.now() });
                playReturnChimeSfx(celebration.kind);
              }, 110);
              const clearId = window.setTimeout(() => {
                setReturnVfx(null);
              }, 2250);
              vfxTimersRef.current.push(triggerId, clearId);
            }
          : undefined,
      },
    );
  }, [clearReturnVfxTimers, getPlayerIrisOrigin, transitionTo]);

  const exitFromBattle = useCallback(() => {
    const won = sessionVictoryRef.current;
    sessionVictoryRef.current = null;
    exitToMap(won ?? undefined);
  }, [exitToMap]);

  // 대상별 상호작용 즉시 실행 (게시판은 비주얼 노벨 개념 씬 직행, 몹/안내원/최종보스는 간결한 VN 대화창)
  const triggerInteraction = useCallback((target: TalkTarget) => {
    if (target.kind === 'sign') {
      const board = world.boards.find((b) => b.nodeId === target.nodeId);
      if (board) enterConceptSpace(board);
      return;
    }
    setOpenTalk(target);
  }, [world.boards, enterConceptSpace]);

  // 가까운 목적지는 걷고, 먼 곳(TELEPORT_DIST 초과)은 즉시 순간이동!
  const startWalkTo = useCallback(
    (goalX: number, goalY: number, interactOnArrival: TalkTarget | null = null) => {
      const p = playerRef.current;
      if (interactOnArrival && Math.hypot(goalX - p.x, goalY - p.y) <= 78) {
        walkPathRef.current = [];
        pendingInteractRef.current = null;
        setWalkMarker(null);
        triggerInteraction(interactOnArrival);
        return;
      }

      const resolved = resolveWalkGoal(world, goalX, goalY);
      if (!resolved) {
        if (interactOnArrival) triggerInteraction(interactOnArrival);
        return;
      }
      const [destX, destY] = resolved;
      const directDist = Math.hypot(destX - p.x, destY - p.y);
      const path = directDist <= TELEPORT_DIST ? findWalkPath(world, p.x, p.y, destX, destY) : [];
      const pathLen = path.length > 0 ? measurePathLength(p.x, p.y, path) : directDist;

      // 먼 곳을 클릭하면 하루 종일 걷지 않고 깔끔하게 순간이동한다
      if (directDist > TELEPORT_DIST || pathLen > TELEPORT_DIST || path.length === 0) {
        setOpenTalk(null);
        movePlayerTo(destX, destY, true);
        if (interactOnArrival) triggerInteraction(interactOnArrival);
        return;
      }

      setOpenTalk(null);
      walkPathRef.current = path;
      pendingInteractRef.current = interactOnArrival;
      manualPanRef.current = false;
      setIsManualPan(false);
      const finalWp = path[path.length - 1]!;
      setWalkMarker({ x: finalWp[0], y: finalWp[1], warp: false, nonce: Date.now() });
    },
    [world, movePlayerTo, triggerInteraction],
  );

  // 드래그 둘러보기 · 두 손가락 터치 핀치 시점 확대/축소 · 짧은 클릭 걷기/원거리 순간이동
  const handleViewportDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (scene.kind !== 'map') return;
    if ((e.target as HTMLElement).closest('button, select, input, .mm-vn-dialog, .mm-mobile-pad, .mm-zoom-controls')) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 합성 포인터 등 캡처 불가 환경은 무시
    }

    if (activePointersRef.current.size === 2) {
      panDragRef.current = null;
      setIsDragging(false);
      suppressClickAfterPinchRef.current = true;
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const [p1, p2] = [...activePointersRef.current.values()];
      if (!p1 || !p2) return;
      const startScale = scaleRef.current;
      const curCam = clampCam(camRef.current.x, camRef.current.y, startScale, viewSizeRef.current.w, viewSizeRef.current.h);
      camRef.current = curCam;
      pinchRef.current = {
        startDist: Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        startMidX: (p1.x + p2.x) / 2 - rect.left,
        startMidY: (p1.y + p2.y) / 2 - rect.top,
        startScale,
        startCamX: curCam.x,
        startCamY: curCam.y,
        didPan: false,
      };
      return;
    }

    if (activePointersRef.current.size > 2 || openTalk !== null) return;

    const cur = clampCam(camRef.current.x, camRef.current.y, scaleRef.current, viewSizeRef.current.w, viewSizeRef.current.h);
    camRef.current = cur;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      cx: cur.x,
      cy: cur.y,
      moved: false,
    };
  };

  const handleViewportMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const pinch = pinchRef.current;
    if (pinch && activePointersRef.current.size >= 2) {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const [p1, p2] = [...activePointersRef.current.values()];
      if (!p1 || !p2) return;
      const curDist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const curMidX = (p1.x + p2.x) / 2 - rect.left;
      const curMidY = (p1.y + p2.y) / 2 - rect.top;
      if (!pinch.didPan && Math.hypot(curMidX - pinch.startMidX, curMidY - pinch.startMidY) > 12) {
        pinch.didPan = true;
        manualPanRef.current = true;
        setIsManualPan(true);
      }
      applyZoomTo(pinch.startScale * (curDist / pinch.startDist), {
        x: pinch.startMidX,
        y: pinch.startMidY,
        targetX: curMidX,
        targetY: curMidY,
        fromStart: { camX: pinch.startCamX, camY: pinch.startCamY, scale: pinch.startScale },
      });
      return;
    }

    const drag = panDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      manualPanRef.current = true;
      setIsManualPan(true);
      setIsDragging(true);
    }
    if (drag.moved) {
      applyCamera(drag.cx + dx, drag.cy + dy);
    }
  };

  const handleViewportUp = (e: ReactPointerEvent<HTMLElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (activePointersRef.current.size < 2) {
        pinchRef.current = null;
      }
      if (activePointersRef.current.size === 0) {
        suppressClickAfterPinchRef.current = false;
      }
      panDragRef.current = null;
      setIsDragging(false);
      return;
    }
    if (suppressClickAfterPinchRef.current) {
      panDragRef.current = null;
      setIsDragging(false);
      if (activePointersRef.current.size === 0) {
        suppressClickAfterPinchRef.current = false;
      }
      return;
    }

    const drag = panDragRef.current;
    panDragRef.current = null;
    if (!drag) return;
    if (drag.moved) {
      setIsDragging(false);
      return;
    }
    if (scene.kind !== 'map' || openTalk !== null) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const curScale = scaleRef.current;
    const cur = clampCam(camRef.current.x, camRef.current.y, curScale, viewSizeRef.current.w, viewSizeRef.current.h);
    const wx = (e.clientX - rect.left - cur.x) / curScale;
    const wy = (e.clientY - rect.top - cur.y) / curScale;
    startWalkTo(wx, wy, null);
  };

  const handleViewportCancel = (e: ReactPointerEvent<HTMLElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      suppressClickAfterPinchRef.current = false;
    }
    panDragRef.current = null;
    setIsDragging(false);
  };

  // 네이티브 non-passive 휠·트랙패드 핀치·Safari 제스처 리스너:
  // React onWheel은 passive라 브라우저 페이지 확대(HUD·대사까지 커짐)를 막지 못하므로 직접 가로챈다
  useEffect(() => {
    if (scene.kind !== 'map' || showBigPicture || showInventory) return;
    const rootEl = rootRef.current;
    if (!rootEl) return;

    const onWheel = (e: WheelEvent) => {
      const isPinchOrCtrl = e.ctrlKey || e.metaKey;
      const target = e.target instanceof Element ? e.target : null;
      const inViewport = Boolean(target && viewportRef.current?.contains(target));
      const inOverlayUi = Boolean(target?.closest('.mm-vn-dialog, .mm-mobile-pad, .mm-zoom-controls'));

      if (isPinchOrCtrl) {
        e.preventDefault();
      }
      if (!inViewport || inOverlayUi) return;
      if (!isPinchOrCtrl) {
        e.preventDefault();
      }

      const factor = wheelDeltaToZoomFactor(e.deltaY, e.deltaMode, isPinchOrCtrl);
      if (factor === 1) return;

      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      applyZoomTo(scaleRef.current * factor, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    };

    interface SafariGestureEvent extends Event {
      scale: number;
      clientX?: number;
      clientY?: number;
    }
    let gestureStart: { scale: number; camX: number; camY: number; ax: number; ay: number } | null = null;

    const onGestureStart = (ev: Event) => {
      ev.preventDefault();
      const ge = ev as SafariGestureEvent;
      const rect = viewportRef.current?.getBoundingClientRect();
      const curScale = scaleRef.current;
      const vs = viewSizeRef.current;
      const curCam = clampMapCamera(camRef.current.x, camRef.current.y, curScale, vs.w, vs.h, world.width, world.height);
      const ax = manualPanRef.current
        ? (rect && typeof ge.clientX === 'number' ? ge.clientX - rect.left : vs.w / 2)
        : playerRef.current.x * curScale + curCam.x;
      const ay = manualPanRef.current
        ? (rect && typeof ge.clientY === 'number' ? ge.clientY - rect.top : vs.h / 2)
        : playerRef.current.y * curScale + curCam.y;
      gestureStart = { scale: curScale, camX: curCam.x, camY: curCam.y, ax, ay };
    };

    const onGestureChange = (ev: Event) => {
      ev.preventDefault();
      if (!gestureStart) return;
      const ge = ev as SafariGestureEvent;
      if (!Number.isFinite(ge.scale) || ge.scale <= 0) return;
      applyZoomTo(gestureStart.scale * ge.scale, {
        x: gestureStart.ax,
        y: gestureStart.ay,
        fromStart: { camX: gestureStart.camX, camY: gestureStart.camY, scale: gestureStart.scale },
      });
    };

    const onGestureEnd = (ev: Event) => {
      ev.preventDefault();
      gestureStart = null;
    };

    rootEl.addEventListener('wheel', onWheel, { passive: false });
    rootEl.addEventListener('gesturestart', onGestureStart, { passive: false });
    rootEl.addEventListener('gesturechange', onGestureChange, { passive: false });
    rootEl.addEventListener('gestureend', onGestureEnd, { passive: false });
    return () => {
      rootEl.removeEventListener('wheel', onWheel);
      rootEl.removeEventListener('gesturestart', onGestureStart);
      rootEl.removeEventListener('gesturechange', onGestureChange);
      rootEl.removeEventListener('gestureend', onGestureEnd);
    };
  }, [scene.kind, showBigPicture, showInventory, applyZoomTo, world.width, world.height]);

  const recenterOnPlayer = useCallback(() => {
    manualPanRef.current = false;
    setIsManualPan(false);
    const def = zoomBoundsRef.current.default;
    scaleRef.current = def;
    setZoom(null);
    const p = playerRef.current;
    applyCamera(viewSizeRef.current.w / 2 - p.x * def, viewSizeRef.current.h / 2 - p.y * def, def);
  }, [applyCamera]);

  const setConceptStep = useCallback((nextIdx: number) => {
    if (scene.kind !== 'concept') return;
    const total = Math.max(1, stepCount(scene.board.node));
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    setScene({ ...scene, stepIdx: clamped });
  }, [scene]);

  const finishStudy = useCallback((board: MapBoard) => {
    onStudyNode(board.nodeId);
    if (!clearedSet.has(`node:${board.nodeId}`) && enterNodeBattle(board)) return;
    exitToMap({ kind: 'study', label: '개념 읽기 완료!', targetNodeId: board.nodeId });
  }, [onStudyNode, clearedSet, enterNodeBattle, exitToMap]);

  const handleBattleVictoryWrapped = useCallback((battleKey: string, maxCombo: number, lootId: string) => {
    const extraNodeKey = scene.kind === 'battle' ? scene.config.nodeBattleKey : undefined;
    if (battleKey.startsWith('node:')) {
      sessionVictoryRef.current = {
        kind: 'battle',
        label: '격파 완료!',
        targetNodeId: battleKey.slice(5),
      };
    } else if (battleKey.startsWith('mob:')) {
      const nodeId = extraNodeKey?.startsWith('node:') ? extraNodeKey.slice(5) : undefined;
      sessionVictoryRef.current = {
        kind: 'battle',
        label: '격파 완료!',
        targetMobId: battleKey.slice(4),
        targetNodeId: nodeId,
      };
    } else if (battleKey.startsWith('chapter:')) {
      sessionVictoryRef.current = {
        kind: 'final',
        label: '챕터 정복!',
        targetNodeId: FINAL_NODE_ID,
      };
    }
    onVictory(battleKey, maxCombo, lootId);
  }, [scene, onVictory]);

  const enterConceptById = useCallback((nodeId: string) => {
    if (nodeId === FINAL_NODE_ID) {
      enterFinalBattle();
      return;
    }
    const target = world.boards.find((b) => b.nodeId === nodeId);
    if (target) enterConceptSpace(target);
  }, [world.boards, enterConceptSpace, enterFinalBattle]);

  const openLearningTarget = () => {
    const { objective } = hierarchy;
    if (!objective) return;
    if (objective.mode === 'practice') {
      const board = world.boards.find((entry) => entry.nodeId === objective.nodeId);
      if (board) enterNodeBattle(board);
      return;
    }
    enterConceptById(objective.nodeId);
  };

  const locateNodeById = useCallback((nodeId: string) => {
    const def = zoomBoundsRef.current.default;
    if (nodeId === FINAL_NODE_ID) {
      setZoom(null);
      setOpenTalk(null);
      movePlayerTo(world.finalPortal.x, world.finalPortal.y + 68, true, def);
      return;
    }
    const target = world.boards.find((b) => b.nodeId === nodeId);
    if (!target) return;
    setZoom(null);
    setOpenTalk(null);
    movePlayerTo(target.x + 8, target.y + 62, true, def);
  }, [world.boards, world.finalPortal.x, world.finalPortal.y, movePlayerTo]);

  // 키보드 조작 (전 씬 상호작용·진행 키를 Space로 통일)
  useEffect(() => {
    const isSpaceKey = (e: KeyboardEvent) => e.key === ' ' || e.code === 'Space';

    if (showInventory || showBigPicture) {
      const escModal = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowInventory(false);
          setShowBigPicture(false);
        }
      };
      window.addEventListener('keydown', escModal);
      return () => window.removeEventListener('keydown', escModal);
    }

    if (scene.kind === 'concept') {
      const onConceptKey = (e: KeyboardEvent) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isClosedOrClosing) return;
        if (document.querySelector('dialog[open]')) return;
        if (e.key === 'Escape') { e.preventDefault(); exitToMap(); return; }
        if (revised) return;
        if (e.target instanceof Element) {
          if (e.target.closest('.mm-concept-head button, .learn-node button, .learn-node summary')) return;
          if ((isSpaceKey(e) || e.key === 'Enter') && e.target.closest('.mm-vn-dot-btn, .fb-ghost-btn, .fm-item-no, .fm-trap-no')) return;
        }
        if (e.key === 'ArrowLeft') { e.preventDefault(); setConceptStep(scene.stepIdx - 1); }
        else if (e.key === 'ArrowRight' || isSpaceKey(e) || e.key === 'Enter') {
          e.preventDefault();
          if ((isSpaceKey(e) || e.key === 'Enter') && e.repeat) return;
          const total = Math.max(1, stepCount(scene.board.node));
          if (scene.stepIdx < total - 1) {
            setConceptStep(scene.stepIdx + 1);
          } else {
            finishStudy(scene.board);
          }
        }
      };
      window.addEventListener('keydown', onConceptKey);
      return () => window.removeEventListener('keydown', onConceptKey);
    }

    if (scene.kind !== 'map') return undefined;

    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || isClosedOrClosing) return;

      // Ctrl/Cmd + +/-/0 도 브라우저 화면 확대 대신 맵 시점(카메라)만 조절한다
      if (e.ctrlKey || e.metaKey) {
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
          e.preventDefault();
          stepZoom(1);
        } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          stepZoom(-1);
        } else if (e.key === '0' || e.code === 'Numpad0') {
          e.preventDefault();
          resetZoomOnly();
        }
        return;
      }

      if (openTalk) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setOpenTalk(null);
          return;
        }
        if (isSpaceKey(e) || e.key === 'Enter') {
        if (e.target instanceof Element && e.target.closest('.mm-vn-dialog button, .mm-vn-dialog summary')) {
            return;
          }
          e.preventDefault();
          if (e.repeat) return;
          if (openTalk.kind === 'mob') {
            const mob = world.mobs.find((m) => m.id === openTalk.mobId);
            const board = world.boards.find((it) => it.nodeId === openTalk.nodeId);
            if (mob && board) enterMobBattle(mob, board);
          } else if (openTalk.kind === 'final') {
            enterFinalBattle();
          } else if (openTalk.kind === 'guide') {
            setOpenTalk(null);
          }
          return;
        }
        return;
      }

      if (e.target instanceof Element) {
        if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        if (e.target.closest('button') && (isSpaceKey(e) || e.key === 'Enter')) return;
      }

      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        stepZoom(1);
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        stepZoom(-1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        keysRef.current.left = true;
        walkPathRef.current = [];
        pendingInteractRef.current = null;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        keysRef.current.right = true;
        walkPathRef.current = [];
        pendingInteractRef.current = null;
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        keysRef.current.up = true;
        walkPathRef.current = [];
        pendingInteractRef.current = null;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        keysRef.current.down = true;
        walkPathRef.current = [];
        pendingInteractRef.current = null;
      } else if (isSpaceKey(e) || e.key === 'Enter') {
        if (!nearbyTarget) {
          if (isSpaceKey(e)) e.preventDefault();
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        walkPathRef.current = [];
        pendingInteractRef.current = null;
        keysRef.current = { left: false, right: false, up: false, down: false };
        triggerInteraction(nearbyTarget);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [
    scene,
    isClosedOrClosing,
    showInventory,
    showBigPicture,
    openTalk,
    nearbyTarget,
    world.boards,
    world.mobs,
    enterMobBattle,
    enterFinalBattle,
    exitToMap,
    setConceptStep,
    revised,
    finishStudy,
    triggerInteraction,
    stepZoom,
    resetZoomOnly,
    onClose,
  ]);

  // 모바일 가상 조이스틱
  const updateJoystick = (clientX: number, clientY: number) => {
    const rect = joyBaseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_R) {
      dx = (dx / dist) * JOY_MAX_R;
      dy = (dy / dist) * JOY_MAX_R;
    }
    setJoyKnob({ x: dx, y: dy, active: true });
    joyVecRef.current = { dx: dx / JOY_MAX_R, dy: dy / JOY_MAX_R };
  };
  const handleJoyDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setOpenTalk(null);
    walkPathRef.current = [];
    pendingInteractRef.current = null;
    updateJoystick(e.clientX, e.clientY);
  };
  const handleJoyMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!joyKnob.active) return;
    updateJoystick(e.clientX, e.clientY);
  };
  const handleJoyUp = () => {
    setJoyKnob({ x: 0, y: 0, active: false });
    joyVecRef.current = { dx: 0, dy: 0 };
  };

  // 60fps 이동 + 데드존 카메라 + 길목 몹 순찰 루프
  useEffect(() => {
    if (movementPaused) {
      keysRef.current = { left: false, right: false, up: false, down: false };
      return;
    }
    let raf = 0;
    let last = performance.now();
    let patrolAccum = 0;
    let saveAccum = 0;
    let wasWalking = false;

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const p = playerRef.current;
      const k = keysRef.current;

      let dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      let dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
      if (dx === 0 && dy === 0) {
        dx = joyVecRef.current.dx;
        dy = joyVecRef.current.dy;
      } else if (dx !== 0 && dy !== 0) {
        const inv = 1 / Math.SQRT2;
        dx *= inv;
        dy *= inv;
      }

      const hasManualInput = Math.hypot(dx, dy) > 0.08;
      if (hasManualInput) {
        walkPathRef.current = [];
        pendingInteractRef.current = null;
        if (dx < -0.1) p.facing = 'left';
        if (dx > 0.1) p.facing = 'right';
        p.walking = true;

        const nextX = p.x + dx * WALK_SPEED * dt;
        if (isWalkable(world, nextX, p.y)) p.x = nextX;
        const nextY = p.y + dy * WALK_SPEED * dt;
        if (isWalkable(world, p.x, nextY)) p.y = nextY;

        if (manualPanRef.current) {
          manualPanRef.current = false;
          setIsManualPan(false);
        }
      } else if (walkPathRef.current.length > 0) {
        let remaining = WALK_SPEED * dt;
        let arrivedTarget: TalkTarget | null = null;
        while (remaining > 0 && walkPathRef.current.length > 0) {
          const wp = walkPathRef.current[0]!;
          const vx = wp[0] - p.x;
          const vy = wp[1] - p.y;
          const dist = Math.hypot(vx, vy);
          if (vx < -1) p.facing = 'left';
          else if (vx > 1) p.facing = 'right';

          if (dist <= remaining || dist <= 5) {
            if (isWalkable(world, wp[0], wp[1])) {
              p.x = wp[0];
              p.y = wp[1];
            }
            walkPathRef.current.shift();
            remaining -= dist;
            if (walkPathRef.current.length === 0) {
              arrivedTarget = pendingInteractRef.current;
              pendingInteractRef.current = null;
            }
          } else {
            const nx = p.x + (vx / dist) * remaining;
            const ny = p.y + (vy / dist) * remaining;
            if (isWalkable(world, nx, ny)) {
              p.x = nx;
              p.y = ny;
            } else {
              walkPathRef.current = [];
              pendingInteractRef.current = null;
            }
            remaining = 0;
          }
        }
        p.walking = walkPathRef.current.length > 0;
        if (manualPanRef.current) {
          manualPanRef.current = false;
          setIsManualPan(false);
        }
        if (arrivedTarget) {
          setWalkMarker(null);
          triggerInteraction(arrivedTarget);
        }
      } else {
        p.walking = false;
      }

      // 데드존 기반 카메라 추적 (scaleRef·viewSizeRef를 직접 읽어 줌 중 rAF 재시작·튐 방지)
      if (!manualPanRef.current) {
        const curScale = scaleRef.current;
        const vw = viewSizeRef.current.w;
        const vh = viewSizeRef.current.h;
        const cur = clampCam(camRef.current.x, camRef.current.y, curScale, vw, vh);
        const sx = p.x * curScale + cur.x;
        const sy = p.y * curScale + cur.y;
        const padX = Math.min(vw * 0.34, 340);
        const padY = Math.min(vh * 0.32, 220);

        let targetX = cur.x;
        let targetY = cur.y;
        if (sx < padX) targetX += padX - sx;
        else if (sx > vw - padX) targetX -= sx - (vw - padX);
        if (sy < padY) targetY += padY - sy;
        else if (sy > vh - padY) targetY -= sy - (vh - padY);

        const clampedTarget = clampCam(targetX, targetY, curScale, vw, vh);
        const lerp = Math.min(1, dt * 6.8);
        const nx = cur.x + (clampedTarget.x - cur.x) * lerp;
        const ny = cur.y + (clampedTarget.y - cur.y) * lerp;
        if (Math.abs(nx - camRef.current.x) > 0.35 || Math.abs(ny - camRef.current.y) > 0.35) {
          camRef.current = { x: nx, y: ny };
          setCamPos({ x: nx, y: ny });
        }
      }

      setRenderPos((prev) => {
        if (
          Math.abs(prev.x - p.x) < 0.25 &&
          Math.abs(prev.y - p.y) < 0.25 &&
          prev.facing === p.facing &&
          prev.walking === p.walking
        ) {
          return prev;
        }
        return { x: p.x, y: p.y, facing: p.facing, walking: p.walking };
      });

      // 이동 중 주기적으로, 그리고 멈추는 즉시 마지막 위치를 저장한다
      if (p.walking) {
        wasWalking = true;
        saveAccum += dt;
        if (saveAccum >= 0.3) {
          saveAccum = 0;
          persistCurrentPos();
        }
      } else if (wasWalking) {
        wasWalking = false;
        saveAccum = 0;
        persistCurrentPos();
      }

      // 길목 몹 순찰: 활성 구간이나 플레이어 근처의 미격파 몹만 차분하게 움직여 전체 화면의 산만함을 없앤다
      patrolAccum += dt;
      if (patrolAccum >= 0.08) {
        const stepDt = patrolAccum;
        patrolAccum = 0;
        let changed = false;
        const nextPoses = new Map<string, MobPose>();
        const activeMobs = activeFrontierMobsRef.current;
        const clearedMobs = clearedSetRef.current;

        for (const m of world.mobs) {
          const prevPhase = mobPhasesRef.current.get(m.id) ?? m.orderIndex * 1.45;
          const curPose = mobPosRef.current.get(m.id) ?? { ...mobPosFromPhase(m, prevPhase), paused: false };
          const isClearedMob = clearedMobs.has(`mob:${m.id}`);
          const distToPlayer = Math.hypot(curPose.x - p.x, curPose.y - p.y);
          const isAwake = !isClearedMob && (activeMobs.has(m.id) || distToPlayer < 290);

          if (!isAwake) {
            // 격파되었거나 먼 대기 몹은 제자리에 차분히 멈춘다
            if (!curPose.paused) {
              changed = true;
              nextPoses.set(m.id, { ...curPose, paused: true });
            } else {
              nextPoses.set(m.id, curPose);
            }
          } else if (distToPlayer < MOB_PAUSE_RADIUS) {
            const nextFacing = p.x < curPose.x ? 'left' : 'right';
            if (!curPose.paused || curPose.facing !== nextFacing) changed = true;
            nextPoses.set(m.id, {
              x: curPose.x,
              y: curPose.y,
              facing: nextFacing,
              paused: true,
            });
          } else {
            const nextPhase = prevPhase + stepDt * 0.85;
            mobPhasesRef.current.set(m.id, nextPhase);
            const moved = mobPosFromPhase(m, nextPhase);
            if (moved.x !== curPose.x || moved.y !== curPose.y || moved.facing !== curPose.facing || curPose.paused) {
              changed = true;
            }
            nextPoses.set(m.id, { ...moved, paused: false });
          }
        }
        if (changed) {
          mobPosRef.current = nextPoses;
          setMobPositions(nextPoses);
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [movementPaused, world, clampCam, triggerInteraction, persistCurrentPos]);

  const finalBossImg = CHAPTER_FINAL_IMAGE[String(chapterNumber)];
  const finalBossEmoji = CHAPTER_FINAL_EMOJI[String(chapterNumber)] ?? '👑';
  const collectedLootCount = inventoryItems.filter((it) => lootSet.has(it.loot.id)).length;

  // 현재 열린 VN 대화 대상 정보
  const talkMob: WorldMob | null =
    openTalk?.kind === 'mob'
      ? world.mobs.find((m) => m.id === openTalk.mobId) ?? null
      : null;
  const talkBoard: MapBoard | null =
    openTalk?.kind === 'mob'
      ? world.boards.find((b) => b.nodeId === openTalk.nodeId) ?? null
      : null;
  const talkGuide: ChapterGuideNpc | null =
    openTalk?.kind === 'guide'
      ? world.guides.find((g) => g.id === openTalk.guideId) ?? null
      : null;
  const talkMobCleared = talkMob ? clearedSet.has(`mob:${talkMob.id}`) : false;
  const guideLesson = talkGuide && chapterLesson?.regions[talkGuide.regionId];

  // 현재 비주얼 노벨 개념 공간 데이터
  const activeConcept = scene.kind === 'concept'
    ? (() => {
        const board = scene.board;
        const node = board.node;
        const meta = chapterPack?.nodeBosses[board.nodeId];
        const totalSteps = Math.max(1, stepCount(node));
        const detailed = buildDetailedStepExplanation(board, scene.stepIdx, totalSteps, meta);
        const stepItems = getConceptStepMetas(board, totalSteps);
        return {
          board,
          node,
          stepIdx: scene.stepIdx,
          totalSteps,
          stepItems,
          detailed,
          study: getStudy(board.nodeId),
          cleanTitle: node.title.replace(/\\/g, ''),
          isStudied: studiedSet.has(board.nodeId),
          isCleared: clearedSet.has(`node:${board.nodeId}`),
          canPractice: Boolean(getNodeBattle(board)),
        };
      })()
    : null;

  const boardHeading = `${chapterNumber}장 · 개념 게시판`;
  const interactPromptLabel = nearbyTarget
    ? nearbyTarget.kind === 'sign'
      ? '개념 보기'
      : nearbyTarget.kind === 'mob'
        ? 'OX 대결'
        : nearbyTarget.kind === 'guide'
          ? '안내 듣기'
          : '종합 결전'
    : '';

  return (
    <div ref={rootRef} className="mm-fullscreen" role="dialog" aria-modal="true" aria-label={`${chapterNumber}장 개념 탐험 맵`}>
      {/* ═══ 씬 1: 탑뷰 탐험 맵 ═══ */}
      {scene.kind === 'map' && (
        <>
          <header className="mm-hud">
            <div className="mm-hud-left">
              {chapters && chapters.length > 1 && onSwitchChapter ? (
                <select
                  className="mm-ch-select"
                  aria-label="챕터 선택"
                  value={chapters.find((c) => c.chapterNumber === chapterNumber)?.id ?? ''}
                  onChange={(e) => { if (e.target.value) onSwitchChapter(e.target.value); }}
                >
                  {chapters.map((c) => (
                    <option key={c.id} value={c.id}>{c.chapterNumber}장 · {c.title}</option>
                  ))}
                </select>
              ) : (
                <span className="mm-ch-badge">{chapterNumber}장 · {chapterTitle}</span>
              )}

              <button
                type="button"
                className="mm-hud-btn"
                onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); setOverviewRegion(undefined); setShowBigPicture(true); }}
              >
                <Compass size={14} aria-hidden /> 1페이지 정리
              </button>

              <button
                type="button"
                className={`mm-progress-pill${hierarchy.primaryObjectiveId === null ? ' is-all-done' : ''}`}
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  openLearningTarget();
                }}
                disabled={hierarchy.objective === null}
                title={hierarchy.primaryObjectiveId ? '다음 학습으로 이동' : '이 장의 학습을 완료했어요'}
              >
                {hierarchy.primaryObjectiveId ? <Target size={13} aria-hidden /> : <Check size={13} aria-hidden />}
                <span>{hierarchy.objective?.mode === 'read' ? '다음 개념' : hierarchy.objective?.mode === 'practice' ? '이해 확인' : hierarchy.objective?.mode === 'boss' ? '종합 결전' : '완료'} {hierarchy.doneBoardCount}/{hierarchy.boardCount}</span>
                <span className="mm-progress-track" aria-hidden>
                  <span
                    className="mm-progress-fill"
                    style={{ width: `${hierarchy.boardCount ? Math.round((hierarchy.doneBoardCount / hierarchy.boardCount) * 100) : 0}%` }}
                  />
                </span>
              </button>
            </div>

            <div className="mm-hud-right">
              {isPannedAway && (
                <button
                  type="button"
                  className="mm-hud-btn"
                  onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); recenterOnPlayer(); }}
                >
                  <LocateFixed size={14} aria-hidden /> 내 위치
                </button>
              )}
              <button
                type="button"
                className="mm-inv-btn"
                onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); setShowInventory(true); }}
              >
                <Backpack size={14} aria-hidden /> 도감 {collectedLootCount}/{inventoryItems.length}
              </button>
              <button type="button" className="fb-close" onClick={onClose} aria-label="탐험 나가기">
                <X size={17} aria-hidden />
              </button>
            </div>
          </header>

          <section
            ref={viewportRef}
            className={`mm-viewport${isDragging ? ' is-dragging' : ''}`}
            style={{ background: chapterViewportGradient(chapterNumber) }}
            onPointerDown={handleViewportDown}
            onPointerMove={handleViewportMove}
            onPointerUp={handleViewportUp}
            onPointerCancel={handleViewportCancel}
            aria-label="개념 탐험 맵 (길 클릭 이동·원거리 순간이동, 방향키 이동, 휠·핀치 시점 조절, Space 상호작용)"
          >
            {/* 이동(translate)은 합성 레이어로 싸게, 배율(scale)은 안쪽에서 실제 크기로 다시 그린다.
                한 레이어에 will-change+scale을 같이 두면 Chrome이 처음 배율로 거대한 월드 전체를 래스터해 축소 시 타일이 빈다. */}
            <div
              className="mm-world-pan"
              style={{
                width: Math.ceil(world.width * effectiveScale),
                height: Math.ceil(world.height * effectiveScale),
                transform: `translate3d(${camX}px, ${camY}px, 0)`,
              }}
            >
            <div
              className="mm-world"
              style={{
                width: world.width,
                height: world.height,
                transform: `scale(${effectiveScale})`,
              }}
            >
              <WorldMapBackdrop
                world={world}
                studiedSet={studiedSet}
                clearedSet={clearedSet}
                activeNodeId={hierarchy.primaryObjectiveId}
                activeEdgeIds={hierarchy.activeEdgeIds}
                completedEdgeIds={hierarchy.completedEdgeIds}
                playerPos={renderPos}
              />

              {/* 클릭 이동 / 순간이동 목적지 물결 */}
              {walkMarker && (
                <span
                  key={walkMarker.nonce}
                  className={`mm-walk-ripple${walkMarker.warp ? ' is-warp' : ''}`}
                  style={{ left: walkMarker.x, top: walkMarker.y }}
                  aria-hidden
                />
              )}

              {/* 구역 지명 워터마크 */}
              {world.regions.map((reg) => (
                <div
                  key={`rname-${reg.id}`}
                  className="mm-biome-caption"
                  style={{ left: reg.x + 36, top: reg.y + 22 }}
                  aria-hidden
                >
                  {reg.title}
                </div>
              ))}

              {/* 각 개념 광장: 🪵 나무 게시판 (완료 상태 배지·깃발 + 현재 목표 집중 강조) */}
              {world.boards.map((b) => {
                const isStudied = studiedSet.has(b.nodeId);
                const isCleared = hierarchy.isNodeDone(b.nodeId);
                const isDone = isStudied || isCleared;
                const cleanTitle = b.node.title.replace(/\\/g, '');
                const signFocused = nearbyTarget?.kind === 'sign' && nearbyTarget.nodeId === b.nodeId;
                const isObjective = hierarchy.primaryObjectiveId === b.nodeId;
                const isNear = Math.hypot(b.x - renderPos.x, b.y - renderPos.y) <= BOARD_NEAR_RADIUS;
                const isDormant = !isObjective && !isNear && !signFocused && !isDone;
                const isJustCompleted = returnVfx?.targetNodeId === b.nodeId;

                return (
                  <button
                    key={b.nodeId}
                    type="button"
                    className={`mm-sign-post${signFocused ? ' is-talking' : ''}${isStudied ? ' is-studied' : ''}${isCleared ? ' is-cleared' : ''}${isObjective ? ' is-objective' : ''}${isNear ? ' is-near' : ''}${isDormant ? ' is-dormant' : ''}${isJustCompleted ? ' is-just-completed' : ''}${b.node.out ? ' is-omitted' : ''}`}
                    style={{ left: b.signX, top: b.signY }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.detail > 0) e.currentTarget.blur();
                      if (panDragRef.current?.moved) return;
                      startWalkTo(b.x + 8, b.y + 62, { kind: 'sign', nodeId: b.nodeId });
                    }}
                    aria-label={`${cleanTitle} 개념 보기${isCleared ? ' (완료)' : isStudied ? ' (읽음)' : isObjective ? ' (현재 목표)' : ''}`}
                  >
                    {isObjective && (
                      <span className="mm-objective-pill" aria-hidden>
                        <Target size={10} /> 지금 목표
                      </span>
                    )}
                    <span className="mm-sign-visual">
                      {isObjective && <span className="mm-sign-beacon" aria-hidden />}
                      {isJustCompleted && <span className="mm-complete-ripple" aria-hidden />}
                      <WoodenSignSprite
                        studied={isStudied}
                        cleared={isCleared}
                        focused={isObjective || isNear || signFocused}
                        size={54}
                      />
                      {isDone && (
                        <span
                          className={`mm-done-stamp${isCleared ? ' is-cleared' : ' is-studied'}`}
                          aria-hidden
                        >
                          <Check size={11} strokeWidth={3.2} />
                        </span>
                      )}
                    </span>
                    <span className="mm-sign-title">
                      {isDone && (
                        <span className={`mm-sign-status${isCleared ? ' is-cleared' : ' is-studied'}`}>
                          <Check size={10} strokeWidth={3} aria-hidden />
                          {isCleared ? '완료' : '읽음'}
                        </span>
                      )}
                      <span>{cleanTitle}</span>
                    </span>
                  </button>
                );
              })}

              {/* 👾 길목(도로) 위에 개념별 세부 주제로 배치된 복수 몹들 (활성 구간·근접 대상만 선명하게) */}
              {world.mobs.map((m) => {
                const isMobCleared = clearedSet.has(`mob:${m.id}`);
                const mobFocused =
                  (openTalk?.kind === 'mob' && openTalk.mobId === m.id) ||
                  (nearbyTarget?.kind === 'mob' && nearbyTarget.mobId === m.id);
                const mp = mobPositions.get(m.id) ?? {
                  x: m.homeX,
                  y: m.homeY,
                  facing: 'right' as const,
                  paused: true,
                };
                const isNear = Math.hypot(mp.x - renderPos.x, mp.y - renderPos.y) <= MOB_NEAR_RADIUS;
                const isAwake = !isMobCleared && (hierarchy.activeFrontierMobIds.has(m.id) || isNear || mobFocused);
                const isDormant = !isMobCleared && !isAwake;
                const isJustCompleted = returnVfx?.targetMobId === m.id;

                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`mm-roam-mob${mobFocused ? ' is-talking' : ''}${mp.paused ? ' is-paused' : ''}${isMobCleared ? ' is-cleared' : ''}${isAwake ? ' is-awake' : ''}${isDormant ? ' is-dormant' : ''}${isNear ? ' is-near' : ''}${isJustCompleted ? ' is-just-completed' : ''}${mp.facing === 'left' ? ' is-left' : ''}`}
                    style={{
                      left: mp.x,
                      top: mp.y,
                      '--entity-color': m.themeColor,
                    } as CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.detail > 0) e.currentTarget.blur();
                      if (panDragRef.current?.moved) return;
                      startWalkTo(mp.x, mp.y + 22, { kind: 'mob', mobId: m.id, nodeId: m.nodeId });
                    }}
                    aria-label={`${m.name} (${m.focusLabel}) — OX 대결${isMobCleared ? ' (격파 완료)' : ''}`}
                  >
                    <span className="mm-mob-glow" aria-hidden />
                    {isJustCompleted && <span className="mm-complete-ripple is-gold" aria-hidden />}
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt="" className="mm-mob-art" />
                    ) : (
                      <span className="mm-mob-emoji" aria-hidden>{m.avatarEmoji}</span>
                    )}
                    {isMobCleared && (
                      <span className="mm-mob-done-badge" aria-hidden>
                        <Check size={10} strokeWidth={3.2} />
                      </span>
                    )}
                    <span className="mm-mob-chip">
                      {isMobCleared && <Check size={10} className="mm-entity-chk" aria-hidden />}
                      <span>{m.focusLabel}</span>
                    </span>
                  </button>
                );
              })}

              {/* 🧭 장별 생물학 안내원 (가까이 왔을 때만 잔잔히 반응) */}
              {world.guides.map((g) => {
                const gFocused =
                  (openTalk?.kind === 'guide' && openTalk.guideId === g.id) ||
                  (nearbyTarget?.kind === 'guide' && nearbyTarget.guideId === g.id);
                const isNear = Math.hypot(g.x - renderPos.x, g.y - renderPos.y) <= GUIDE_NEAR_RADIUS;
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`mm-guide-npc${gFocused ? ' is-talking' : ''}${isNear ? ' is-near' : ' is-dormant'}`}
                    style={{ left: g.x, top: g.y }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.detail > 0) e.currentTarget.blur();
                      if (panDragRef.current?.moved) return;
                      startWalkTo(g.x + 28, g.y + 8, { kind: 'guide', guideId: g.id });
                    }}
                    aria-label={`${g.name}에게 안내 듣기`}
                  >
                    <ChapterGuideSprite
                      kind={g.guideKind}
                      accentColor={g.accentColor}
                      talking={openTalk?.kind === 'guide' && openTalk.guideId === g.id}
                      active={gFocused || isNear}
                      size={48}
                    />
                    <span className="mm-guide-tag">{g.name}</span>
                  </button>
                );
              })}

              {/* 👑 챕터 종합 결전 보스 */}
              {(() => {
                const finalFocused = openTalk?.kind === 'final' || nearbyTarget?.kind === 'final';
                const finalObjective = hierarchy.primaryObjectiveId === FINAL_NODE_ID;
                const finalNear = Math.hypot(world.finalPortal.x - renderPos.x, world.finalPortal.y - renderPos.y) <= FINAL_NEAR_RADIUS;
                const finalDormant = !finalObjective && !finalNear && !finalFocused && !finalCleared;
                const finalJustCompleted = returnVfx?.targetNodeId === FINAL_NODE_ID;
                return (
                  <button
                    type="button"
                    className={`mm-entity is-final${finalCleared ? ' is-cleared' : ''}${finalFocused ? ' is-talking' : ''}${finalObjective ? ' is-objective' : ''}${finalNear ? ' is-near' : ''}${finalDormant ? ' is-dormant' : ''}${finalJustCompleted ? ' is-just-completed' : ''}`}
                    style={{
                      left: world.finalPortal.x,
                      top: world.finalPortal.y,
                      '--entity-color': '#facc15',
                    } as CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.detail > 0) e.currentTarget.blur();
                      if (panDragRef.current?.moved) return;
                      startWalkTo(world.finalPortal.x, world.finalPortal.y + 68, { kind: 'final' });
                    }}
                    aria-label={`${world.finalPortal.title} — 종합 결전${finalCleared ? ' (정복 완료)' : ''}`}
                  >
                    {finalObjective && (
                      <span className="mm-objective-pill is-gold" aria-hidden>
                        <Crown size={10} /> 최종 결전
                      </span>
                    )}
                    <span className="mm-entity-glow is-final" aria-hidden />
                    {finalJustCompleted && <span className="mm-complete-ripple is-gold" aria-hidden />}
                    {finalBossImg ? (
                      <img src={finalBossImg} alt="" className="mm-entity-img is-final" />
                    ) : (
                      <span className="mm-entity-emoji is-final" aria-hidden>{finalBossEmoji}</span>
                    )}
                    {finalCleared && (
                      <span className="mm-done-stamp is-cleared is-final-stamp" aria-hidden>
                        <Check size={13} strokeWidth={3.2} />
                      </span>
                    )}
                    <span className="mm-entity-label is-final">
                      {finalCleared ? <Check size={12} className="mm-entity-chk" aria-hidden /> : <Crown size={12} aria-hidden />}
                      <span>{world.finalPortal.title}</span>
                      {finalCleared && <span className="mm-final-done-tag">정복</span>}
                    </span>
                  </button>
                );
              })()}

              {/* 아메바 플레이어 + 수행 복귀 축하 VFX + 근접 시 머리 위 [Space] 상호작용 */}
              <div
                className={`mm-player-amoeba${returnVfx ? ` is-vfx is-vfx-${returnVfx.kind}` : ''}`}
                style={{ left: renderPos.x, top: renderPos.y }}
              >
                {returnVfx && (
                  <div className={`mm-return-vfx is-${returnVfx.kind}`} key={returnVfx.nonce} aria-live="polite">
                    <span className="mm-vfx-aura" aria-hidden />
                    <span className="mm-vfx-ring is-inner" aria-hidden />
                    <span className="mm-vfx-ring is-outer" aria-hidden />
                    {RETURN_VFX_PARTICLES.map((pt, idx) => (
                      <span
                        key={idx}
                        className={`mm-vfx-particle${pt.diamond ? ' is-diamond' : ''}`}
                        style={{
                          '--p-deg': `${pt.deg}deg`,
                          '--p-dist': `${pt.dist}px`,
                          '--p-delay': `${pt.delay}s`,
                          '--p-size': `${pt.size}px`,
                        } as CSSProperties}
                        aria-hidden
                      />
                    ))}
                    <span className="mm-vfx-banner">
                      {returnVfx.kind === 'final' ? (
                        <Crown size={13} aria-hidden />
                      ) : returnVfx.kind === 'battle' ? (
                        <Sparkles size={13} aria-hidden />
                      ) : (
                        <Check size={13} strokeWidth={3} aria-hidden />
                      )}
                      <span>{returnVfx.label}</span>
                    </span>
                  </div>
                )}

                {nearbyTarget && !openTalk && !returnVfx && (
                  <button
                    type="button"
                    className={`mm-head-interact kind-${nearbyTarget.kind}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.detail > 0) e.currentTarget.blur();
                      walkPathRef.current = [];
                      pendingInteractRef.current = null;
                      triggerInteraction(nearbyTarget);
                    }}
                    aria-label={`${interactPromptLabel} (Space)`}
                  >
                    <kbd>Space</kbd>
                    <span>{interactPromptLabel}</span>
                  </button>
                )}
                <AmoebaSprite
                  size={54}
                  facing={renderPos.facing}
                  moving={renderPos.walking}
                  celebrating={returnVfx ? (returnVfx.kind === 'study' ? 'study' : 'battle') : null}
                />
              </div>
              </div>
            </div>

            {/* 모바일 가상 아날로그 조이스틱 */}
            <div className="mm-mobile-pad">
              <div
                ref={joyBaseRef}
                className={`mm-joystick-base${joyKnob.active ? ' is-active' : ''}`}
                onPointerDown={handleJoyDown}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyUp}
                onPointerCancel={handleJoyUp}
                aria-label="이동 조이스틱"
              >
                <div className="mm-joystick-knob" style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }} />
              </div>
            </div>

            {/* 시점(카메라) 축소·복원·확대 조작 (월드 바깥 UI라 대사·HUD와 함께 크기 고정) */}
            {!openTalk && (
              <div
                className="mm-zoom-controls"
                role="group"
                aria-label="맵 시점 확대 · 축소"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="mm-zoom-btn"
                  disabled={!canZoomOut}
                  aria-label="시점 축소"
                  title="시점 축소 (-)"
                  onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); stepZoom(-1); }}
                >
                  <Minus size={14} aria-hidden />
                </button>
                <button
                  type="button"
                  className={`mm-zoom-pct${zoomPercent !== 100 ? ' is-adjusted' : ''}`}
                  aria-label={`현재 시점 ${zoomPercent}%, 누르면 기본 시점으로 복원`}
                  title="기본 시점(100%)으로 되돌리기"
                  onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); resetZoomOnly(); }}
                >
                  {zoomPercent}%
                </button>
                <button
                  type="button"
                  className="mm-zoom-btn"
                  disabled={!canZoomIn}
                  aria-label="시점 확대"
                  title="시점 확대 (+)"
                  onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); stepZoom(1); }}
                >
                  <Plus size={14} aria-hidden />
                </button>
              </div>
            )}

            {/* ── 깔끔한 비주얼 노벨 하단 대화창 (길목 몹 / 장별 안내원 / 종합 보스) ── */}
            {openTalk?.kind === 'mob' && talkMob && talkBoard && (
              <section
                className="mm-vn-dialog"
                onPointerDown={(e) => e.stopPropagation()}
                aria-live="polite"
                aria-label={`${talkMob.name} 대화`}
              >
                <header className="mm-vn-head">
                  <div className="mm-vn-avatar" aria-hidden>
                    {talkMob.avatarUrl ? <img src={talkMob.avatarUrl} alt="" /> : <span>{talkMob.avatarEmoji}</span>}
                  </div>
                  <div className="mm-vn-speaker">
                    <strong>{talkMob.name}</strong>
                    <span className="mm-vn-pill">{talkMob.focusLabel}</span>
                    {talkMobCleared && <span className="mm-vn-pill is-done">격파 완료</span>}
                  </div>
                  <button type="button" className="mm-vn-close" onClick={() => setOpenTalk(null)} aria-label="닫기">
                    <X size={16} aria-hidden />
                  </button>
                </header>

                <p className="mm-vn-text">{talkMob.encounterLine}</p>

                <footer className="mm-vn-actions">
                  <button type="button" className="fb-ghost-btn" onClick={() => enterConceptSpace(talkBoard)}>
                    <BookOpen size={14} aria-hidden /> 개념 보기
                  </button>
                  <button type="button" className="fb-primary-btn" onClick={() => enterMobBattle(talkMob, talkBoard)}>
                    <Swords size={15} aria-hidden /> OX 대결 <kbd className="mm-btn-kbd">Space</kbd>
                  </button>
                </footer>
              </section>
            )}

            {openTalk?.kind === 'guide' && talkGuide && (
              <section
                className="mm-vn-dialog"
                onPointerDown={(e) => e.stopPropagation()}
                aria-live="polite"
                aria-label={`${talkGuide.name} 브릿지 안내`}
              >
                <header className="mm-vn-head">
                  <div className="mm-vn-avatar" aria-hidden>
                    <ChapterGuideSprite
                      kind={talkGuide.guideKind}
                      accentColor={talkGuide.accentColor}
                      talking
                      size={44}
                    />
                  </div>
                  <div className="mm-vn-speaker">
                    <strong>{talkGuide.name}</strong>
                    <span className="mm-vn-pill">{talkGuide.regionTitle}</span>
                  </div>
                </header>

                <div className="mm-vn-lines">
                  <p className="mm-vn-text">{guideLesson?.question ?? talkGuide.greeting}</p>
                  <p className="mm-vn-sub">{guideLesson?.connection ?? talkGuide.pathHint}</p>
                </div>

                <footer className="mm-vn-actions">
                  {guideLesson && <button type="button" className="fb-ghost-btn" onClick={() => { setOpenTalk(null); setOverviewRegion(talkGuide.regionId); setShowBigPicture(true); }}>
                    <Compass size={14} aria-hidden /> 장의 흐름 보기
                  </button>}
                  <button type="button" className="fb-primary-btn" onClick={() => setOpenTalk(null)}>
                    알겠어 <kbd className="mm-btn-kbd">Space</kbd>
                  </button>
                </footer>
              </section>
            )}

            {openTalk?.kind === 'final' && (
              <section
                className="mm-vn-dialog is-final"
                onPointerDown={(e) => e.stopPropagation()}
                aria-live="polite"
                aria-label={`${world.finalPortal.title} 대화`}
              >
                <header className="mm-vn-head">
                  <div className="mm-vn-avatar" aria-hidden>
                    {finalBossImg ? <img src={finalBossImg} alt="" /> : <span>{finalBossEmoji}</span>}
                  </div>
                  <div className="mm-vn-speaker">
                    <strong>{chapterPack?.chapterBoss.name ?? world.finalPortal.title}</strong>
                    <span className="mm-vn-pill is-gold">{chapterNumber}장 종합 결전</span>
                  </div>
                  <button type="button" className="mm-vn-close" onClick={() => setOpenTalk(null)} aria-label="닫기">
                    <X size={16} aria-hidden />
                  </button>
                </header>

                <p className="mm-vn-text">
                  {chapterLesson?.question ?? chapterPack?.chapterBoss.introLine ?? `${chapterNumber}장 전체 개념으로 겨뤄 보자!`}
                </p>

                <footer className="mm-vn-actions">
                  <button type="button" className="fb-primary-btn" onClick={enterFinalBattle}>
                    <Crown size={15} aria-hidden /> 종합 결전 <kbd className="mm-btn-kbd">Space</kbd>
                  </button>
                </footer>
              </section>
            )}
          </section>
        </>
      )}

      {/* ═══ 씬 2: 비주얼 노벨 형식 개념box 학습 씬 (군더더기 ZERO · 최고 가독성) ═══ */}
      {activeConcept && (
        <div className="mm-concept-scene" aria-label={`${activeConcept.cleanTitle} 개념 보기`}>
          <EncounterBackdrop chapterNumber={chapterNumber} motif={activeConcept.board.motif} mood="study" />

          <div className="mm-concept-shell">
            <header className="mm-concept-head">
              <button type="button" className="fb-exit-btn" onClick={() => exitToMap()}>
                <ArrowLeft size={15} aria-hidden /> 맵으로
              </button>

              <div className="mm-concept-title-wrap">
                <h2>{revised ? boardHeading : activeConcept.cleanTitle}</h2>
                {(activeConcept.isCleared || activeConcept.isStudied) && (
                  <span className={`mm-concept-done-pill${activeConcept.isCleared ? ' is-cleared' : ''}`}>
                    <Check size={11} strokeWidth={3} aria-hidden />
                    {activeConcept.isCleared ? 'OX 통과' : '읽음'}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="mm-concept-battle-btn"
                disabled={!activeConcept.canPractice}
                onClick={() => enterNodeBattle(activeConcept.board)}
              >
                <Swords size={14} aria-hidden /> OX 대결
              </button>
            </header>

            {revised ? (
            <div key={activeConcept.board.node.id} className="mm-concept-scroll" ref={conceptScrollRef} tabIndex={0} role="region" aria-label="개념 본문" autoFocus>
              <BoardReading board={activeConcept.board} study={activeConcept.study} chapterNumber={chapterNumber}
                urls={urls} materials={materials} assets={assets} stepNotes={chapterPack?.nodeBosses[activeConcept.board.nodeId]?.stepNotes} onOpen={enterConceptById} />
              <footer className="board-finish">
                <button type="button" className="fb-primary-btn" onClick={() => finishStudy(activeConcept.board)}>
                  <Check size={16} aria-hidden /> {activeConcept.canPractice && !activeConcept.isCleared ? '읽기 완료 · 이해 확인' : '읽기 완료 · 맵으로'}
                </button>
              </footer>
            </div>
            ) : <>
            <div className="mm-concept-scroll" ref={conceptScrollRef}>
              <div className="mm-concept-card-frame">
                {activeConcept.study && <NodeLearningPanel key={activeConcept.board.nodeId} study={activeConcept.study} nodeId={activeConcept.board.nodeId} chapterNumber={chapterNumber} onOpen={enterConceptById} />}
                <FocusCard
                  node={activeConcept.node}
                  urls={urls}
                  myTraps=""
                  current={false}
                  count={0}
                  o={0}
                  peek={0}
                  x={0}
                  onOpen={() => {}}
                  step={activeConcept.stepIdx}
                  onStep={(_id, idx) => setConceptStep(idx)}
                />
              </div>
            </div>

            <footer
              className={`mm-vn-box${activeConcept.detailed.isTrapStep ? ' is-trap' : ''}`}
              aria-live="polite"
            >
              <span
                className="mm-vn-progress-bar"
                style={{ width: `${Math.round(((activeConcept.stepIdx + 1) / activeConcept.totalSteps) * 100)}%` }}
                aria-hidden
              />
              {activeConcept.detailed.isTrapStep && (
                <span className="mm-vn-trap-kicker">
                  <TriangleAlert size={13} aria-hidden /> 시험 함정
                </span>
              )}

              <div className="mm-vn-box-body" key={`${activeConcept.board.nodeId}:${activeConcept.stepIdx}`}>
                <FocusText text={activeConcept.detailed.lead} />
              </div>

              {activeConcept.detailed.bridge && (
                <p className="mm-vn-bridge">↳ {activeConcept.detailed.bridge}</p>
              )}

              <div className="mm-vn-nav">
                <button
                  type="button"
                  className="fb-ghost-btn"
                  disabled={activeConcept.stepIdx <= 0}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    setConceptStep(activeConcept.stepIdx - 1);
                  }}
                >
                  <ArrowLeft size={14} aria-hidden /> 이전
                </button>

                {activeConcept.totalSteps > 1 && (
                  activeConcept.totalSteps <= 8 ? (
                    <nav className="mm-vn-stepper" aria-label="개념 진행 단계">
                      {activeConcept.stepItems.map((item, idx) => {
                        const isNow = idx === activeConcept.stepIdx;
                        const isPast = idx < activeConcept.stepIdx;
                        const stepLabel = item.isTrap ? `${idx + 1}단계 · 시험 함정` : `${idx + 1}단계 · ${item.label}`;
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={`mm-vn-dot-btn${isNow ? ' is-now' : isPast ? ' is-past' : ''}${item.isTrap ? ' is-trap' : ''}`}
                            aria-label={stepLabel}
                            aria-current={isNow ? 'step' : undefined}
                            title={stepLabel}
                            onClick={(e) => {
                              if (e.detail > 0) e.currentTarget.blur();
                              setConceptStep(idx);
                            }}
                          >
                            <span className="mm-vn-dot" aria-hidden />
                          </button>
                        );
                      })}
                    </nav>
                  ) : (
                    <span className="mm-vn-count" aria-label={`${activeConcept.totalSteps}단계 중 ${activeConcept.stepIdx + 1}단계`}>
                      {activeConcept.stepIdx + 1} / {activeConcept.totalSteps}
                    </span>
                  )
                )}

                {activeConcept.stepIdx < activeConcept.totalSteps - 1 ? (
                  <button
                    type="button"
                    className="fb-primary-btn"
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      setConceptStep(activeConcept.stepIdx + 1);
                    }}
                  >
                    다음 <kbd className="mm-btn-kbd">Space</kbd> <ArrowRight size={14} aria-hidden />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="fb-primary-btn is-complete-cta"
                    onClick={() => finishStudy(activeConcept.board)}
                  >
                    <Check size={14} aria-hidden /> {activeConcept.canPractice && !activeConcept.isCleared ? '읽기 완료 · 이해 확인' : '읽기 완료 · 맵으로'} <kbd className="mm-btn-kbd">Space</kbd>
                  </button>
                )}
              </div>
            </footer>
            </>}
          </div>
        </div>
      )}

      {/* ═══ 씬 3: 풀스크린 OX 전투 씬 ═══ */}
      {scene.kind === 'battle' && (
        <BossBattleView
          key={scene.config.battleKey}
          config={scene.config}
          chapterNumber={chapterNumber}
          motif={scene.motif}
          onVictory={handleBattleVictoryWrapped}
          onClose={exitFromBattle}
          getStudy={getStudy}
        />
      )}

      {/* 1페이지 정리 */}
      {showBigPicture && (
        <ChapterOverviewModal
          world={world}
          studiedSet={studiedSet}
          clearedSet={clearedSet}
          collectedIds={lootSet}
          initialRegion={overviewRegion}
          followChapter={linkedChapterId && onSwitchChapter ? () => { setShowBigPicture(false); onSwitchChapter(linkedChapterId); } : undefined}
          onEnterConcept={enterConceptById}
          onLocateNode={(nid) => {
            if (scene.kind !== 'map') {
              transitionTo({ kind: 'map' }, () => locateNodeById(nid));
            } else {
              locateNodeById(nid);
            }
          }}
          onClose={() => setShowBigPicture(false)}
        />
      )}

      {/* 전리품 도감 모달 */}
      {showInventory && (
        <InventoryModal
          title={`${chapterNumber}장`}
          items={inventoryItems}
          collectedIds={lootSet}
          world={world}
          getStudy={getStudy}
          lastLootReview={progress.lastLootReview}
          onReview={onLootReview}
          onEnterConcept={enterConceptById}
          onClose={() => setShowInventory(false)}
        />
      )}

      <IrisCurtain phase={irisPhase} origin={irisOrigin} zIndex={120} />
    </div>
  );
}
