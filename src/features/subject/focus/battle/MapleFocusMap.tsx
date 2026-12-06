/**
 * 슈퍼마리오 63 감성의 생명과학 전 챕터(7·8·9·12·13장) 탑뷰 탐험 맵.
 * - 카메라는 기본적으로 뽈롱뽈롱 아메바를 부드럽게(데드존 + 월드 경계 클램프) 따라다니며 배경 잘림이 없다.
 * - 갈 수 있는 길·광장을 클릭하면 유기적 도로를 따라 아메바가 걸어가고, 방향키/WASD·조이스틱으로도 이동한다.
 * - 3단계 학습 흐름:
 *   1) 장별 생물학 가이드(다윈 핀치·암모나이트·원생생물·미니 뉴런·적혈구)에게 큰 그림과 길을 듣고,
 *   2) 나무 게시판 앞에서 Z/Space를 눌러 슈퍼마리오 63 게시판 모달 → 풀스크린 상세 공부(풍부한 스텝별 해설)를 익힌 뒤,
 *   3) 돌아다니는 개념 몹에게 다가가면 몹이 멈추고 머리 위 상호작용 키가 뜨며, 핵심 리마인드를 듣고 OX 대결에 도전한다.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  BookOpen,
  Check,
  Compass,
  Crown,
  LocateFixed,
  Swords,
  X,
} from 'lucide-react';
import type { Quiz } from '../../../../types/schema';
import { FocusText } from '../blank';
import { stepCount } from '../build';
import { FocusCard } from '../FocusCard';
import { resolveChapterBossBattle, resolveNodeBattle } from './adapter';
import { AmoebaSprite } from './AmoebaSprite';
import { BossBattleView } from './BossBattleView';
import { ChapterOverviewModal } from './ChapterOverview';
import { CHAPTER_BATTLE_PACKS } from './data';
import { CHAPTER_FINAL_EMOJI, CHAPTER_FINAL_IMAGE, NODE_MAP_VISUALS } from './data/nodeProps';
import { InventoryModal, type InventoryItem } from './InventoryModal';
import {
  buildTopDownWorld,
  chapterViewportGradient,
  defaultMotifForChapter,
  FINAL_NODE_ID,
  findWalkPath,
  getNodeNeighbors,
  isWalkable,
  type BiomeMotif,
  type ChapterGuideNpc,
  type MapBoard,
  type UnitInput,
} from './mapLayout';
import { EncounterBackdrop, WorldMapBackdrop } from './SceneBackdrop';
import type { BattleProgress } from './storage';
import { buildDetailedStepExplanation, buildMobReminder, buildSignSummary } from './studyHelpers';
import type { BattleSessionConfig } from './types';
import { ChapterGuideSprite, WoodenSignSprite } from './WorldProps';
import './MapleFocusMap.css';

const WALK_SPEED = 265;
const JOY_MAX_R = 42;
const FADE_OUT_MS = 210;
const FADE_IN_MS = 240;
const MOB_PAUSE_RADIUS = 96;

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
  quizMap: Map<string, Quiz[]>;
  progress: BattleProgress;
  chapters?: ChapterSwitchItem[];
  onSwitchChapter?: (chapterId: string) => void;
  onStudyNode: (nodeId: string) => void;
  onVictory: (battleKey: string, maxCombo: number, lootId: string) => void;
  onClose: () => void;
}

type ActiveScene =
  | { kind: 'map' }
  | { kind: 'concept'; board: MapBoard; stepIdx: number }
  | { kind: 'battle'; config: BattleSessionConfig; motif: BiomeMotif; nextNodeId?: string };

type TalkTarget =
  | { kind: 'sign'; nodeId: string }
  | { kind: 'mob'; nodeId: string }
  | { kind: 'guide'; guideId: string }
  | { kind: 'final' };

interface MobPose {
  x: number;
  y: number;
  facing: 'left' | 'right';
  paused: boolean;
}

/** 몹 개별 phase에 따른 순찰 위치 계산 */
function mobPosFromPhase(board: MapBoard, phase: number): { x: number; y: number; facing: 'left' | 'right' } {
  const dx = Math.sin(phase) * 20;
  const dy = Math.sin(phase * 2) * 12;
  const vx = Math.cos(phase);
  return {
    x: Math.round(board.mobHomeX + dx),
    y: Math.round(board.mobHomeY + dy),
    facing: vx < 0 ? 'left' : 'right',
  };
}

/** 가까이 다가간 상호작용 대상 감지 — 머리 위 상호작용 키(Z/Space) 표시에만 사용 (자동 팝업 X) */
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

  tryPick(Math.hypot(world.finalPortal.x - px, world.finalPortal.y - py), 96, { kind: 'final' });
  for (const g of world.guides) {
    tryPick(Math.hypot(g.x - px, g.y - py), 74, { kind: 'guide', guideId: g.id });
  }
  for (const b of world.boards) {
    const mp = mobPositions.get(b.nodeId);
    if (mp) tryPick(Math.hypot(mp.x - px, mp.y - py), 78, { kind: 'mob', nodeId: b.nodeId });
    tryPick(Math.hypot(b.signX - px, b.signY - py), 76, { kind: 'sign', nodeId: b.nodeId });
  }
  return best;
}

function buildInitialMobMap(boards: MapBoard[]): {
  phases: Map<string, number>;
  poses: Map<string, MobPose>;
} {
  const phases = new Map<string, number>();
  const poses = new Map<string, MobPose>();
  for (const b of boards) {
    const phase = b.orderNum * 1.7;
    phases.set(b.nodeId, phase);
    const p = mobPosFromPhase(b, phase);
    poses.set(b.nodeId, { ...p, paused: false });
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
  quizMap,
  progress,
  chapters,
  onSwitchChapter,
  onStudyNode,
  onVictory,
  onClose,
}: MapleFocusMapProps) {
  const world = useMemo(
    () => buildTopDownWorld(chapterNumber, chapterTitle, units),
    [chapterNumber, chapterTitle, units],
  );

  const chapterPack = CHAPTER_BATTLE_PACKS[String(chapterNumber)];
  const studiedSet = useMemo(() => new Set(progress.studiedNodeIds), [progress.studiedNodeIds]);
  const clearedSet = useMemo(() => new Set(progress.clearedKeys), [progress.clearedKeys]);
  const lootSet = useMemo(() => new Set(progress.collectedLootIds), [progress.collectedLootIds]);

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
          summary: cleanTitle,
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

  // 뷰포트 크기 & 경계 클램프·데드존 기반 카메라 (슈퍼마리오 63 감성 · 배경 잘림 0%)
  const viewportRef = useRef<HTMLElement>(null);
  const [viewSize, setViewSize] = useState({ w: 1200, h: 680 });
  const defaultZoom = Math.max(
    viewSize.w < 760 ? 0.72 : 0.92,
    viewSize.w / world.width,
    viewSize.h / world.height,
  );
  const [zoom, setZoom] = useState<number | null>(null);

  const clampCam = useCallback(
    (cx: number, cy: number, scale: number, vw: number, vh: number) => {
      const scaledW = world.width * scale;
      const scaledH = world.height * scale;
      const x = scaledW <= vw ? (vw - scaledW) / 2 : Math.max(vw - scaledW, Math.min(0, cx));
      const y = scaledH <= vh ? (vh - scaledH) / 2 : Math.max(vh - scaledH, Math.min(0, cy));
      return { x, y };
    },
    [world.width, world.height],
  );

  const [camPos, setCamPos] = useState(() => ({
    x: Math.min(0, Math.max(1200 - world.width * 0.92, 600 - world.spawnX * 0.92)),
    y: Math.min(0, Math.max(680 - world.height * 0.92, 340 - world.spawnY * 0.92)),
  }));
  const camRef = useRef(camPos);
  const manualPanRef = useRef(false);
  const [isManualPan, setIsManualPan] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const panDragRef = useRef<{ startX: number; startY: number; cx: number; cy: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewSize({ w: Math.max(320, el.clientWidth), h: Math.max(260, el.clientHeight) });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 아메바 위치 & 이동 + 클릭-투-워크 경로
  const playerRef = useRef({
    x: world.spawnX,
    y: world.spawnY,
    facing: 'right' as 'left' | 'right',
    walking: false,
  });
  const walkPathRef = useRef<[number, number][]>([]);
  const pendingInteractRef = useRef<TalkTarget | null>(null);
  const [walkMarker, setWalkMarker] = useState<{ x: number; y: number; nonce: number } | null>(null);
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const joyVecRef = useRef({ dx: 0, dy: 0 });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });
  const joyBaseRef = useRef<HTMLDivElement>(null);

  const [renderPos, setRenderPos] = useState({
    x: world.spawnX,
    y: world.spawnY,
    facing: 'right' as 'left' | 'right',
    walking: false,
  });

  // 몹별 독립 순찰 상태 (플레이어가 가까이 가면 해당 몹은 멈춰 서서 플레이어를 바라봄 → 깜빡임 완전 방지)
  const initialMobs = useMemo(() => buildInitialMobMap(world.boards), [world.boards]);
  const mobPhasesRef = useRef<Map<string, number>>(initialMobs.phases);
  const mobPosRef = useRef<Map<string, MobPose>>(initialMobs.poses);
  const [mobPositions, setMobPositions] = useState<Map<string, MobPose>>(() => initialMobs.poses);

  // 씬 전환 (페이드아웃 → 씬 교체 → 페이드인)
  const [scene, setScene] = useState<ActiveScene>({ kind: 'map' });
  const conceptScrollRef = useRef<HTMLDivElement>(null);
  const conceptNodeKey = scene.kind === 'concept' ? scene.board.nodeId : '';
  const conceptStepIdx = scene.kind === 'concept' ? scene.stepIdx : -1;

  // 개념 공간에서 다음/이전 스텝 이동 시 해당 [data-step] 위치로 부드럽게 자동 스크롤
  useEffect(() => {
    if (!conceptNodeKey || conceptStepIdx < 0) return;
    const frame = requestAnimationFrame(() => {
      const box = conceptScrollRef.current;
      if (!box) return;
      const el = box.querySelector<HTMLElement>(`[data-step="${conceptStepIdx}"]`);
      if (!el) {
        if (conceptStepIdx === 0) box.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const boxRect = box.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const desiredTop = box.scrollTop + (elRect.top - boxRect.top) - Math.min(96, box.clientHeight * 0.22);
      box.scrollTo({ top: Math.max(0, desiredTop), behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [conceptNodeKey, conceptStepIdx]);

  const [fadeState, setFadeState] = useState<'idle' | 'out' | 'in'>('idle');
  const fadeTimerRef = useRef<number[]>([]);
  const clearFadeTimers = useCallback(() => {
    for (const id of fadeTimerRef.current) window.clearTimeout(id);
    fadeTimerRef.current = [];
  }, []);
  useEffect(() => clearFadeTimers, [clearFadeTimers]);

  const transitionTo = useCallback((nextScene: ActiveScene, afterSwap?: () => void) => {
    clearFadeTimers();
    setFadeState('out');
    const t1 = window.setTimeout(() => {
      setScene(nextScene);
      afterSwap?.();
      setFadeState('in');
      const t2 = window.setTimeout(() => setFadeState('idle'), FADE_IN_MS);
      fadeTimerRef.current.push(t2);
    }, FADE_OUT_MS);
    fadeTimerRef.current.push(t1);
  }, [clearFadeTimers]);

  // 명시적으로 연 대화·게시판 모달 (근접만으로 자동 열리지 않음 → 깜빡임/마우스 오작동 0%)
  const [openTalk, setOpenTalk] = useState<TalkTarget | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [showBigPicture, setShowBigPicture] = useState(false);

  // 대화창·게시판 모달·도감·1페이지 정리가 열려 있으면 플레이어와 몹 모두 차분히 정지
  const movementPaused =
    scene.kind !== 'map' ||
    openTalk !== null ||
    showInventory ||
    showBigPicture ||
    fadeState === 'out';

  // 플레이어가 가까이 다가간 상호작용 대상 (머리 위 상호작용 키 표시용)
  const nearbyTarget =
    scene.kind === 'map' && !openTalk && !showInventory && !showBigPicture
      ? findNearbyTarget(world, mobPositions, renderPos.x, renderPos.y)
      : null;

  // 줌 범위: 최소(화면 전체를 빈틈없이 채우는 cover 배율) ~ 최대(1.35)
  const minCoverScale = useMemo(
    () => Math.max(viewSize.w / world.width, viewSize.h / world.height),
    [viewSize.w, viewSize.h, world.width, world.height],
  );
  const effectiveScale = zoom !== null
    ? Math.max(minCoverScale, Math.min(1.35, zoom))
    : defaultZoom;

  const clampedCam = clampCam(camPos.x, camPos.y, effectiveScale, viewSize.w, viewSize.h);
  const camX = clampedCam.x;
  const camY = clampedCam.y;
  const isPannedAway = isManualPan || (zoom !== null && Math.abs(zoom - defaultZoom) > 0.12);

  const applyCamera = useCallback(
    (nx: number, ny: number, scale = effectiveScale) => {
      const clamped = clampCam(nx, ny, scale, viewSize.w, viewSize.h);
      camRef.current = clamped;
      setCamPos(clamped);
    },
    [clampCam, effectiveScale, viewSize.w, viewSize.h],
  );

  // 지정한 월드 좌표로 유기적 도로를 따라 자동 이동 시작 (도착 후 상호작용 옵션)
  const startWalkTo = useCallback(
    (goalX: number, goalY: number, interactOnArrival: TalkTarget | null = null) => {
      const p = playerRef.current;
      if (interactOnArrival && Math.hypot(goalX - p.x, goalY - p.y) <= 78) {
        walkPathRef.current = [];
        pendingInteractRef.current = null;
        setWalkMarker(null);
        setOpenTalk(interactOnArrival);
        return;
      }

      const path = findWalkPath(world, p.x, p.y, goalX, goalY);
      if (path.length === 0) {
        if (interactOnArrival) {
          setOpenTalk(interactOnArrival);
        }
        return;
      }

      setOpenTalk(null);
      walkPathRef.current = path;
      pendingInteractRef.current = interactOnArrival;
      manualPanRef.current = false;
      setIsManualPan(false);
      const dest = path[path.length - 1]!;
      setWalkMarker({ x: dest[0], y: dest[1], nonce: Date.now() });
    },
    [world],
  );

  // 화면 드래그로 카메라 자유 이동 · 짧은 클릭은 갈 수 있는 길/광장으로 걸어가기!
  const handleViewportDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (scene.kind !== 'map' || openTalk !== null) return;
    if ((e.target as HTMLElement).closest('button, select, input, .mm-talk-bar, .mm-sign-modal, .mm-mobile-pad')) return;
    const cur = clampCam(camRef.current.x, camRef.current.y, effectiveScale, viewSize.w, viewSize.h);
    camRef.current = cur;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      cx: cur.x,
      cy: cur.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleViewportMove = (e: ReactPointerEvent<HTMLElement>) => {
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
    const drag = panDragRef.current;
    panDragRef.current = null;
    if (!drag) return;
    if (drag.moved) {
      setIsDragging(false);
      return;
    }
    // 드래그하지 않고 맵의 보행 가능 지점을 클릭 → 아메바가 길을 따라 걸어감!
    if (scene.kind !== 'map' || openTalk !== null) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cur = clampCam(camRef.current.x, camRef.current.y, effectiveScale, viewSize.w, viewSize.h);
    const wx = (e.clientX - rect.left - cur.x) / effectiveScale;
    const wy = (e.clientY - rect.top - cur.y) / effectiveScale;
    startWalkTo(wx, wy, null);
  };

  const handleViewportWheel = (e: ReactWheelEvent<HTMLElement>) => {
    if (scene.kind !== 'map' || openTalk !== null) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const prevScale = effectiveScale;
    const nextScale = Math.max(minCoverScale, Math.min(1.35, Number((prevScale * factor).toFixed(3))));
    if (nextScale === prevScale) return;
    const worldMidX = (viewSize.w / 2 - camRef.current.x) / prevScale;
    const worldMidY = (viewSize.h / 2 - camRef.current.y) / prevScale;
    setZoom(nextScale);
    applyCamera(viewSize.w / 2 - worldMidX * nextScale, viewSize.h / 2 - worldMidY * nextScale, nextScale);
  };

  const recenterOnPlayer = useCallback(() => {
    manualPanRef.current = false;
    setIsManualPan(false);
    setZoom(null);
    const p = playerRef.current;
    applyCamera(viewSize.w / 2 - p.x * defaultZoom, viewSize.h / 2 - p.y * defaultZoom, defaultZoom);
  }, [applyCamera, defaultZoom, viewSize.w, viewSize.h]);

  const movePlayerTo = useCallback((wx: number, wy: number) => {
    walkPathRef.current = [];
    pendingInteractRef.current = null;
    setWalkMarker(null);
    playerRef.current.x = wx;
    playerRef.current.y = wy;
    playerRef.current.walking = false;
    setRenderPos((prev) => ({ ...prev, x: wx, y: wy, walking: false }));
    manualPanRef.current = false;
    setIsManualPan(false);
    applyCamera(viewSize.w / 2 - wx * effectiveScale, viewSize.h / 2 - wy * effectiveScale);
  }, [applyCamera, effectiveScale, viewSize.w, viewSize.h]);

  // 개념 공간으로 페이드아웃→페이드인 입장
  const enterConceptSpace = useCallback((board: MapBoard) => {
    setOpenTalk(null);
    movePlayerTo(board.x, board.y + 18);
    const total = Math.max(1, stepCount(board.node));
    transitionTo({ kind: 'concept', board, stepIdx: 0 }, () => {
      if (total <= 1) onStudyNode(board.nodeId);
    });
  }, [movePlayerTo, onStudyNode, transitionTo]);

  // OX 대결 씬으로 페이드아웃→페이드인 입장
  const enterNodeBattle = useCallback((board: MapBoard) => {
    const cfg = resolveNodeBattle(
      board.node,
      chapterNumber,
      quizMap.get(board.rawNodeId) ?? quizMap.get(board.nodeId) ?? [],
    );
    if (!cfg) return;
    setOpenTalk(null);
    movePlayerTo(board.x, board.y + 18);
    const idx = world.boards.findIndex((b) => b.nodeId === board.nodeId);
    const nextNodeId = idx >= 0 ? world.boards[idx + 1]?.nodeId : undefined;
    transitionTo({ kind: 'battle', config: cfg, motif: board.motif, nextNodeId });
  }, [chapterNumber, quizMap, world.boards, movePlayerTo, transitionTo]);

  const enterFinalBattle = useCallback(() => {
    const fallback = world.boards.flatMap((b) => quizMap.get(b.rawNodeId) ?? quizMap.get(b.nodeId) ?? []);
    const cfg = resolveChapterBossBattle(chapterNumber, chapterTitle, fallback);
    if (!cfg) return;
    setOpenTalk(null);
    transitionTo({ kind: 'battle', config: cfg, motif: defaultMotifForChapter(chapterNumber) });
  }, [chapterNumber, chapterTitle, world.boards, quizMap, transitionTo]);

  const exitToMap = useCallback(() => {
    transitionTo({ kind: 'map' });
  }, [transitionTo]);

  const setConceptStep = useCallback((nextIdx: number) => {
    if (scene.kind !== 'concept') return;
    const total = Math.max(1, stepCount(scene.board.node));
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    setScene({ ...scene, stepIdx: clamped });
    if (clamped >= total - 1) {
      onStudyNode(scene.board.nodeId);
    }
  }, [scene, onStudyNode]);

  const handleBattleVictoryWrapped = useCallback((battleKey: string, maxCombo: number, lootId: string) => {
    if (battleKey.startsWith('node:')) {
      onStudyNode(battleKey.slice(5));
    }
    onVictory(battleKey, maxCombo, lootId);
  }, [onStudyNode, onVictory]);

  const enterConceptById = useCallback((nodeId: string) => {
    if (nodeId === FINAL_NODE_ID) {
      enterFinalBattle();
      return;
    }
    const target = world.boards.find((b) => b.nodeId === nodeId);
    if (target) enterConceptSpace(target);
  }, [world.boards, enterConceptSpace, enterFinalBattle]);

  const locateNodeById = useCallback((nodeId: string) => {
    const target = world.boards.find((b) => b.nodeId === nodeId);
    if (!target) return;
    setZoom(null);
    movePlayerTo(target.x, target.y + 22);
    setOpenTalk({ kind: 'sign', nodeId: target.nodeId });
  }, [world.boards, movePlayerTo]);

  // 키보드 조작 (길 따라 이동 · Z/Space/Enter로 상호작용 열기·실행 · Esc 닫기)
  useEffect(() => {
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
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') { e.preventDefault(); exitToMap(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); setConceptStep(scene.stepIdx - 1); }
        else if (e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          const total = Math.max(1, stepCount(scene.board.node));
          if (scene.stepIdx < total - 1) setConceptStep(scene.stepIdx + 1);
        }
      };
      window.addEventListener('keydown', onConceptKey);
      return () => window.removeEventListener('keydown', onConceptKey);
    }

    if (scene.kind !== 'map') return undefined;

    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;

      // 대화창·게시판 모달이 열려 있을 때의 키 조작 (움직이지 않고 차분히 읽기)
      if (openTalk) {
        if (e.key === 'Escape' || e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          setOpenTalk(null);
          return;
        }
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (openTalk.kind === 'sign') {
            const b = world.boards.find((it) => it.nodeId === openTalk.nodeId);
            if (b) enterConceptSpace(b);
          } else if (openTalk.kind === 'mob') {
            const b = world.boards.find((it) => it.nodeId === openTalk.nodeId);
            if (b) enterNodeBattle(b);
          } else if (openTalk.kind === 'final') {
            enterFinalBattle();
          } else if (openTalk.kind === 'guide') {
            setOpenTalk(null);
          }
          return;
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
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
      } else if (e.key === 'z' || e.key === 'Z' || e.key === ' ' || e.key === 'Enter') {
        if (!nearbyTarget) return;
        e.preventDefault();
        walkPathRef.current = [];
        pendingInteractRef.current = null;
        keysRef.current = { left: false, right: false, up: false, down: false };
        setOpenTalk(nearbyTarget);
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
    showInventory,
    showBigPicture,
    openTalk,
    nearbyTarget,
    world.boards,
    enterConceptSpace,
    enterNodeBattle,
    enterFinalBattle,
    exitToMap,
    setConceptStep,
    onClose,
  ]);

  // 모바일 360도 가상 조이스틱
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

  // 60fps 길 따라 이동(키보드·조이스틱·클릭-투-워크) + 데드존 카메라 + 근접 시 멈추는 몹 순찰 루프
  useEffect(() => {
    if (movementPaused) {
      keysRef.current = { left: false, right: false, up: false, down: false };
      return;
    }
    let raf = 0;
    let last = performance.now();
    let patrolAccum = 0;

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
        // 클릭-투-워크 자동 이동: 유기적 도로 웨이포인트를 따라 부드럽게 걸어감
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
              // 혹시 경계에 걸리면 경로 중단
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
          setOpenTalk(arrivedTarget);
        }
      } else {
        p.walking = false;
      }

      // 데드존 기반 부드러운 카메라 추적 (중앙 고정 X · 월드 경계에 닿으면 배경 잘림 없이 멈춤)
      if (!manualPanRef.current) {
        const cur = clampCam(camRef.current.x, camRef.current.y, effectiveScale, viewSize.w, viewSize.h);
        const sx = p.x * effectiveScale + cur.x;
        const sy = p.y * effectiveScale + cur.y;
        const padX = Math.min(viewSize.w * 0.34, 340);
        const padY = Math.min(viewSize.h * 0.32, 220);

        let targetX = cur.x;
        let targetY = cur.y;
        if (sx < padX) targetX += padX - sx;
        else if (sx > viewSize.w - padX) targetX -= sx - (viewSize.w - padX);
        if (sy < padY) targetY += padY - sy;
        else if (sy > viewSize.h - padY) targetY -= sy - (viewSize.h - padY);

        const clampedTarget = clampCam(targetX, targetY, effectiveScale, viewSize.w, viewSize.h);
        const lerp = Math.min(1, dt * 8);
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

      // 돌아다니는 몹 순찰: 아메바가 가까이 오면 그 몹은 제자리에 멈추고 아메바 쪽을 바라봄
      patrolAccum += dt;
      if (patrolAccum >= 0.065) {
        const stepDt = patrolAccum;
        patrolAccum = 0;
        const nextPoses = new Map<string, MobPose>();
        for (const b of world.boards) {
          const prevPhase = mobPhasesRef.current.get(b.nodeId) ?? b.orderNum * 1.7;
          const curPose = mobPosRef.current.get(b.nodeId) ?? { ...mobPosFromPhase(b, prevPhase), paused: false };
          const distToPlayer = Math.hypot(curPose.x - p.x, curPose.y - p.y);
          if (distToPlayer < MOB_PAUSE_RADIUS) {
            nextPoses.set(b.nodeId, {
              x: curPose.x,
              y: curPose.y,
              facing: p.x < curPose.x ? 'left' : 'right',
              paused: true,
            });
          } else {
            const nextPhase = prevPhase + stepDt * 1.15;
            mobPhasesRef.current.set(b.nodeId, nextPhase);
            const moved = mobPosFromPhase(b, nextPhase);
            nextPoses.set(b.nodeId, { ...moved, paused: false });
          }
        }
        mobPosRef.current = nextPoses;
        setMobPositions(nextPoses);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [movementPaused, world, clampCam, effectiveScale, viewSize.w, viewSize.h]);

  const finalBossImg = CHAPTER_FINAL_IMAGE[String(chapterNumber)];
  const finalBossEmoji = CHAPTER_FINAL_EMOJI[String(chapterNumber)] ?? '👑';
  const collectedLootCount = inventoryItems.filter((it) => lootSet.has(it.loot.id)).length;

  // 현재 명시적으로 연 대화·게시판 모달 정보 구성
  const talkBoard: MapBoard | null =
    openTalk && (openTalk.kind === 'sign' || openTalk.kind === 'mob')
      ? world.boards.find((b) => b.nodeId === openTalk.nodeId) ?? null
      : null;
  const talkGuide: ChapterGuideNpc | null =
    openTalk?.kind === 'guide'
      ? world.guides.find((g) => g.id === openTalk.guideId) ?? null
      : null;
  const talkMeta = talkBoard ? chapterPack?.nodeBosses[talkBoard.nodeId] : undefined;
  const talkVis = talkBoard ? NODE_MAP_VISUALS[talkBoard.nodeId] : undefined;
  const talkCleanTitle = talkBoard ? talkBoard.node.title.replace(/\\/g, '') : '';
  const talkStudied = talkBoard ? studiedSet.has(talkBoard.nodeId) : false;
  const talkCleared = talkBoard ? clearedSet.has(`node:${talkBoard.nodeId}`) : false;

  const signSummary = openTalk?.kind === 'sign' && talkBoard ? buildSignSummary(talkBoard) : null;
  const mobReminder = openTalk?.kind === 'mob' && talkBoard ? buildMobReminder(talkBoard, talkMeta, talkCleared) : null;

  // 현재 개념 공간 데이터 (풍부한 스텝별 해설 포함)
  const conceptNeighbors = useMemo(
    () => (scene.kind === 'concept' ? getNodeNeighbors(world, scene.board.nodeId) : null),
    [world, scene],
  );
  const activeConcept = scene.kind === 'concept'
    ? (() => {
        const board = scene.board;
        const node = board.node;
        const meta = chapterPack?.nodeBosses[board.nodeId];
        const totalSteps = Math.max(1, stepCount(node));
        const detailed = buildDetailedStepExplanation(board, scene.stepIdx, totalSteps);
        return {
          board,
          node,
          stepIdx: scene.stepIdx,
          totalSteps,
          detailed,
          cleanTitle: node.title.replace(/\\/g, ''),
          isStudied: studiedSet.has(board.nodeId),
          isCleared: clearedSet.has(`node:${board.nodeId}`),
          speakerName: meta?.loot.name ?? node.title.replace(/\\/g, ''),
        };
      })()
    : null;

  const interactPromptLabel = nearbyTarget
    ? nearbyTarget.kind === 'sign'
      ? '게시판 읽기'
      : nearbyTarget.kind === 'mob'
        ? '리마인드 · OX'
        : nearbyTarget.kind === 'guide'
          ? '안내 듣기'
          : '최종 결전'
    : '';

  return (
    <div className="mm-fullscreen" role="dialog" aria-modal="true" aria-label={`${chapterNumber}장 개념 탐험 맵`}>
      {/* ═══ 씬 1: 슈퍼마리오 63 감성의 탑뷰 탐험 맵 ═══ */}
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

              <button type="button" className="mm-overview-btn" onClick={() => setShowBigPicture(true)}>
                <Compass size={14} aria-hidden /> 1페이지 정리
              </button>
            </div>

            <div className="mm-hud-right">
              {isPannedAway && (
                <button type="button" className="mm-hud-btn" onClick={recenterOnPlayer}>
                  <LocateFixed size={14} aria-hidden /> 내 위치
                </button>
              )}
              <button type="button" className="mm-inv-btn" onClick={() => setShowInventory(true)}>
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
            onPointerCancel={() => { panDragRef.current = null; setIsDragging(false); }}
            onWheel={handleViewportWheel}
            aria-label="개념 탐험 맵 (길 클릭 또는 방향키로 이동, Z·Space로 상호작용, 드래그로 카메라 둘러보기)"
          >
            <div
              className="mm-world"
              style={{
                width: world.width,
                height: world.height,
                transform: `translate(${camX}px, ${camY}px) scale(${effectiveScale})`,
              }}
            >
              {/* 챕터별 자연 지형 + 개념 간 유기성대로 닦인 흙길·돌길·광장 */}
              <WorldMapBackdrop world={world} />

              {/* 클릭-투-워크 목적지 물결 표시 */}
              {walkMarker && (
                <span
                  key={walkMarker.nonce}
                  className="mm-walk-ripple"
                  style={{ left: walkMarker.x, top: walkMarker.y }}
                  aria-hidden
                />
              )}

              {/* 구역 자연 지명 워터마크 */}
              {world.regions.map((reg) => (
                <div
                  key={`rname-${reg.id}`}
                  className="mm-biome-caption"
                  style={{ left: reg.x + 28, top: reg.y + 16 }}
                  aria-hidden
                >
                  {reg.title}
                </div>
              ))}

              {/* 각 개념 광장: 🪵 나무 게시판 + 👾 돌아다니는 개념 몹 */}
              {world.boards.map((b) => {
                const vis = NODE_MAP_VISUALS[b.nodeId];
                const meta = chapterPack?.nodeBosses[b.nodeId];
                const isStudied = studiedSet.has(b.nodeId);
                const isCleared = clearedSet.has(`node:${b.nodeId}`);
                const cleanTitle = b.node.title.replace(/\\/g, '');
                const signFocused =
                  (openTalk?.kind === 'sign' && openTalk.nodeId === b.nodeId) ||
                  (nearbyTarget?.kind === 'sign' && nearbyTarget.nodeId === b.nodeId);
                const mobFocused =
                  (openTalk?.kind === 'mob' && openTalk.nodeId === b.nodeId) ||
                  (nearbyTarget?.kind === 'mob' && nearbyTarget.nodeId === b.nodeId);
                const mp = mobPositions.get(b.nodeId) ?? {
                  x: b.mobHomeX,
                  y: b.mobHomeY,
                  facing: 'right' as const,
                  paused: false,
                };
                const mobArt = meta?.avatarUrl ?? vis?.imageUrl;

                return (
                  <div key={b.nodeId}>
                    {/* 🪵 개념 나무 게시판 (제목 잘림 없음 · 클릭 시 걸어가서 모달 열기) */}
                    <button
                      type="button"
                      className={`mm-sign-post${signFocused ? ' is-talking' : ''}${isStudied ? ' is-studied' : ''}${isCleared ? ' is-cleared' : ''}${b.node.out ? ' is-omitted' : ''}`}
                      style={{ left: b.signX, top: b.signY }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (panDragRef.current?.moved) return;
                        startWalkTo(b.signX + 12, b.signY + 34, { kind: 'sign', nodeId: b.nodeId });
                      }}
                      aria-label={`${cleanTitle} 나무 게시판 읽기`}
                    >
                      <WoodenSignSprite studied={isStudied} cleared={isCleared} size={52} />
                      <span className="mm-sign-title">
                        {isCleared && <Check size={11} className="mm-entity-chk" aria-hidden />}
                        <span>{cleanTitle}</span>
                      </span>
                    </button>

                    {/* 👾 광장을 돌아다니는 개념 몹 (가까이 가면 제자리에 멈춤) */}
                    <button
                      type="button"
                      className={`mm-roam-mob${mobFocused ? ' is-talking' : ''}${mp.paused ? ' is-paused' : ''}${isCleared ? ' is-cleared' : ''}${mp.facing === 'left' ? ' is-left' : ''}`}
                      style={{
                        left: mp.x,
                        top: mp.y,
                        '--entity-color': meta?.themeColor ?? '#60a5fa',
                      } as CSSProperties}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (panDragRef.current?.moved) return;
                        startWalkTo(b.x + 12, b.y + 18, { kind: 'mob', nodeId: b.nodeId });
                      }}
                      aria-label={`${meta?.name ?? cleanTitle} — 개념 리마인드 및 OX 대결`}
                    >
                      <span className="mm-mob-glow" aria-hidden />
                      {mobArt ? (
                        <img src={mobArt} alt="" className="mm-mob-art" />
                      ) : (
                        <span className="mm-mob-emoji" aria-hidden>
                          {meta?.avatarEmoji ?? meta?.loot.emoji ?? vis?.emoji ?? '👾'}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}

              {/* 🧭 장별 컨셉에 맞는 생물학 가이드 NPC (다윈 핀치·암모나이트·원생생물·미니 뉴런·적혈구) */}
              {world.guides.map((g) => {
                const gFocused =
                  (openTalk?.kind === 'guide' && openTalk.guideId === g.id) ||
                  (nearbyTarget?.kind === 'guide' && nearbyTarget.guideId === g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`mm-guide-npc${gFocused ? ' is-talking' : ''}`}
                    style={{ left: g.x, top: g.y }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (panDragRef.current?.moved) return;
                      startWalkTo(g.x + 30, g.y - 4, { kind: 'guide', guideId: g.id });
                    }}
                    aria-label={`${g.name}에게 안내 듣기`}
                  >
                    <ChapterGuideSprite
                      kind={g.guideKind}
                      accentColor={g.accentColor}
                      talking={openTalk?.kind === 'guide' && openTalk.guideId === g.id}
                      size={56}
                    />
                    <span className="mm-guide-tag">{g.name}</span>
                  </button>
                );
              })}

              {/* 👑 챕터 종합 결전 보스 */}
              <button
                type="button"
                className={`mm-entity is-final${clearedSet.has(`chapter:${chapterNumber}`) ? ' is-cleared' : ''}${openTalk?.kind === 'final' || nearbyTarget?.kind === 'final' ? ' is-talking' : ''}`}
                style={{
                  left: world.finalPortal.x,
                  top: world.finalPortal.y,
                  '--entity-color': '#facc15',
                } as CSSProperties}
                onClick={(e) => {
                  e.stopPropagation();
                  if (panDragRef.current?.moved) return;
                  startWalkTo(world.finalPortal.x, world.finalPortal.y + 52, { kind: 'final' });
                }}
                aria-label={`${world.finalPortal.title} — 말 걸기`}
              >
                <span className="mm-entity-glow is-final" aria-hidden />
                {finalBossImg ? (
                  <img src={finalBossImg} alt="" className="mm-entity-img is-final" />
                ) : (
                  <span className="mm-entity-emoji is-final" aria-hidden>{finalBossEmoji}</span>
                )}
                <span className="mm-entity-label is-final">
                  <Crown size={12} aria-hidden />
                  <span>{world.finalPortal.title}</span>
                </span>
              </button>

              {/* 뽈롱뽈롱 아메바 플레이어 + 가까이 다가갔을 때 머리 위 상호작용 키 (Z / Space) */}
              <div
                className="mm-player-amoeba"
                style={{ left: renderPos.x, top: renderPos.y }}
              >
                {nearbyTarget && !openTalk && (
                  <button
                    type="button"
                    className={`mm-head-interact kind-${nearbyTarget.kind}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      walkPathRef.current = [];
                      pendingInteractRef.current = null;
                      setOpenTalk(nearbyTarget);
                    }}
                    aria-label={`${interactPromptLabel} (Z 또는 Space)`}
                  >
                    <kbd>Z</kbd>
                    <span>{interactPromptLabel}</span>
                  </button>
                )}
                <AmoebaSprite size={56} facing={renderPos.facing} moving={renderPos.walking} />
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

            {/* ── 슈퍼마리오 63 나무 게시판 모달 (Z / Space로 읽기 · 일시정지) ── */}
            {openTalk?.kind === 'sign' && talkBoard && signSummary && (
              <div
                className="mm-sign-modal-backdrop"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setOpenTalk(null);
                }}
              >
                <article
                  className="mm-sign-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-label={`${signSummary.title} 나무 게시판`}
                >
                  <header className="mm-sign-modal-head">
                    <div className="mm-sign-modal-icon" aria-hidden>
                      <WoodenSignSprite studied={talkStudied} cleared={talkCleared} size={46} />
                    </div>
                    <div className="mm-sign-modal-titles">
                      <span className="mm-sign-modal-region">{signSummary.regionTitle}</span>
                      <h3>{signSummary.title}</h3>
                    </div>
                    <button
                      type="button"
                      className="mm-sign-modal-close"
                      onClick={() => setOpenTalk(null)}
                      aria-label="게시판 닫기"
                    >
                      <X size={18} aria-hidden />
                    </button>
                  </header>

                  <div className="mm-sign-modal-body">
                    <p className="mm-sign-modal-role">{signSummary.macroRole}</p>
                    {signSummary.overview && signSummary.overview !== signSummary.macroRole && (
                      <p className="mm-sign-modal-overview">{signSummary.overview}</p>
                    )}

                    {signSummary.topics.length > 0 && (
                      <div className="mm-sign-modal-topics">
                        <strong>이 게시판에서 익힐 핵심 단계</strong>
                        <ol>
                          {signSummary.topics.slice(0, 5).map((t, idx) => (
                            <li key={idx}>{t}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {signSummary.trapHint && (
                      <div className="mm-sign-modal-trap">
                        <AlertTriangle size={15} aria-hidden />
                        <span><b>시험 주의:</b> {signSummary.trapHint}</span>
                      </div>
                    )}
                  </div>

                  <footer className="mm-sign-modal-foot">
                    <button type="button" className="mm-sign-close-btn" onClick={() => setOpenTalk(null)}>
                      닫기 <kbd>Z</kbd>
                    </button>
                    <button type="button" className="fb-primary-btn" onClick={() => enterConceptSpace(talkBoard)}>
                      <BookOpen size={15} aria-hidden /> 안으로 들어가서 상세 공부
                    </button>
                  </footer>
                </article>
              </div>
            )}

            {/* ── 플로팅 하단 RPG 대화창 (뷰포트 크기 변동·깜빡임 0%): 몹 리마인드 / 장별 가이드 / 최종 보스 ── */}
            {openTalk?.kind === 'mob' && talkBoard && mobReminder && (
              <section
                className="mm-talk-bar"
                onPointerDown={(e) => e.stopPropagation()}
                aria-live="polite"
                aria-label={`${talkMeta?.name ?? talkCleanTitle} 개념 리마인드`}
              >
                <div className="mm-talk-portrait" aria-hidden>
                  {talkMeta?.avatarUrl ?? talkVis?.imageUrl ? (
                    <img src={talkMeta?.avatarUrl ?? talkVis?.imageUrl} alt="" />
                  ) : (
                    <span>{talkMeta?.avatarEmoji ?? talkMeta?.loot.emoji ?? talkVis?.emoji ?? '👾'}</span>
                  )}
                </div>
                <div className="mm-talk-body">
                  <div className="mm-talk-head">
                    <strong>{talkMeta?.name ?? talkCleanTitle}</strong>
                    <span className="mm-talk-concept">{talkCleanTitle} · 핵심 리마인드</span>
                    {talkCleared && <span className="mm-talk-tag is-done">도감 획득 완료</span>}
                  </div>
                  <p className="mm-talk-line">{mobReminder.headline}</p>
                  <ul className="mm-remind-list">
                    {mobReminder.reminders.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                  {mobReminder.trapTip && (
                    <p className="mm-remind-trap">
                      <AlertTriangle size={13} aria-hidden /> <b>함정 주의:</b> {mobReminder.trapTip}
                    </p>
                  )}
                  <p className="mm-remind-invite">{mobReminder.inviteLine}</p>
                </div>
                <div className="mm-talk-actions">
                  <button type="button" className="fb-ghost-btn" onClick={() => enterConceptSpace(talkBoard)}>
                    <BookOpen size={15} aria-hidden /> 상세 공부
                  </button>
                  <button type="button" className="fb-primary-btn" onClick={() => enterNodeBattle(talkBoard)}>
                    <Swords size={15} aria-hidden /> OX 대결
                  </button>
                  <button type="button" className="mm-talk-dismiss" onClick={() => setOpenTalk(null)} aria-label="대화 닫기">
                    <X size={16} aria-hidden />
                  </button>
                </div>
              </section>
            )}

            {openTalk?.kind === 'guide' && talkGuide && (
              <section
                className="mm-talk-bar"
                onPointerDown={(e) => e.stopPropagation()}
                aria-live="polite"
                aria-label={`${talkGuide.name} 안내`}
              >
                <div className="mm-talk-portrait" aria-hidden>
                  <ChapterGuideSprite
                    kind={talkGuide.guideKind}
                    accentColor={talkGuide.accentColor}
                    talking
                    size={58}
                  />
                </div>
                <div className="mm-talk-body">
                  <div className="mm-talk-head">
                    <strong>{talkGuide.name}</strong>
                    <span className="mm-talk-concept">{talkGuide.regionTitle}</span>
                  </div>
                  <p className="mm-talk-line">{talkGuide.greeting}</p>
                  <p className="mm-guide-hint">{talkGuide.pathHint}</p>
                </div>
                <div className="mm-talk-actions">
                  <button type="button" className="fb-primary-btn" onClick={() => { setOpenTalk(null); setShowBigPicture(true); }}>
                    <Compass size={15} aria-hidden /> 1페이지 정리
                  </button>
                  <button type="button" className="mm-talk-dismiss" onClick={() => setOpenTalk(null)} aria-label="대화 닫기">
                    <X size={16} aria-hidden />
                  </button>
                </div>
              </section>
            )}

            {openTalk?.kind === 'final' && (
              <section
                className="mm-talk-bar is-final"
                onPointerDown={(e) => e.stopPropagation()}
                aria-live="polite"
                aria-label={`${world.finalPortal.title} 대화`}
              >
                <div className="mm-talk-portrait" aria-hidden>
                  {finalBossImg ? <img src={finalBossImg} alt="" /> : <span>{finalBossEmoji}</span>}
                </div>
                <div className="mm-talk-body">
                  <div className="mm-talk-head">
                    <strong>{chapterPack?.chapterBoss.name ?? world.finalPortal.title}</strong>
                    <span className="mm-talk-concept">{chapterNumber}장 종합 결전</span>
                  </div>
                  <p className="mm-talk-line">
                    {chapterPack?.chapterBoss.introLine ?? `${chapterNumber}장 전체 핵심 개념을 OX로 종합 점검해 보세요.`}
                  </p>
                </div>
                <div className="mm-talk-actions">
                  <button type="button" className="fb-primary-btn" onClick={enterFinalBattle}>
                    <Crown size={15} aria-hidden /> 종합 결전 들어가기
                  </button>
                  <button type="button" className="mm-talk-dismiss" onClick={() => setOpenTalk(null)} aria-label="대화 닫기">
                    <X size={16} aria-hidden />
                  </button>
                </div>
              </section>
            )}
          </section>
        </>
      )}

      {/* ═══ 씬 2: 개념 공간 (풀스크린 몰입 학습 + 풍부한 스텝별 해설 + 자동 스크롤) ═══ */}
      {activeConcept && (
        <div className="mm-concept-scene" aria-label={`${activeConcept.cleanTitle} 개념 공간`}>
          <EncounterBackdrop chapterNumber={chapterNumber} motif={activeConcept.board.motif} mood="study" />

          <div className="mm-concept-shell">
            <header className="mm-concept-head">
              <button type="button" className="fb-exit-btn" onClick={exitToMap}>
                <ArrowLeft size={16} aria-hidden /> 맵으로 나가기
              </button>

              <div className="mm-concept-title-wrap">
                <span className="mm-concept-region">{activeConcept.board.regionTitle}</span>
                <h2>{activeConcept.cleanTitle}</h2>
              </div>

              <button type="button" className="mm-overview-btn" onClick={() => setShowBigPicture(true)}>
                <Compass size={14} aria-hidden /> 1페이지 정리
              </button>
            </header>

            {conceptNeighbors && (conceptNeighbors.incoming.length > 0 || conceptNeighbors.outgoing.length > 0) && (
              <nav className="mm-concept-flow-bar" aria-label="연결된 앞뒤 개념">
                <span className="mm-concept-role">{activeConcept.board.macroRole}</span>
                <div className="mm-concept-jumps">
                  {conceptNeighbors.incoming.map((link) => (
                    <button
                      key={link.edgeId}
                      type="button"
                      className="mm-ctx-chip is-in"
                      onClick={() => enterConceptById(link.targetId)}
                    >
                      <ArrowLeft size={12} aria-hidden />
                      <span>{link.targetTitle}</span>
                    </button>
                  ))}
                  {conceptNeighbors.outgoing.map((link) => (
                    <button
                      key={link.edgeId}
                      type="button"
                      className={`mm-ctx-chip${link.isFinal ? ' is-final' : ' is-out'}`}
                      onClick={() => enterConceptById(link.targetId)}
                    >
                      <span>{link.targetTitle}</span>
                      <ArrowRight size={12} aria-hidden />
                    </button>
                  ))}
                </div>
              </nav>
            )}

            <div className="mm-concept-scroll" ref={conceptScrollRef}>
              <div className="mm-concept-card-frame">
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

            <footer className={`mm-concept-talk${activeConcept.detailed.isTrapStep ? ' is-trap' : ''}`} aria-live="polite">
              <div className="mm-concept-talk-meta">
                <span className="mm-step-pill">{activeConcept.stepIdx + 1} / {activeConcept.totalSteps}</span>
                <strong>{activeConcept.detailed.stepBadge}</strong>
                {activeConcept.isCleared ? (
                  <span className="mm-talk-tag is-done">도감 획득 완료</span>
                ) : activeConcept.isStudied ? (
                  <span className="mm-talk-tag is-ready">상세 공부 완료</span>
                ) : null}
              </div>

              <div className="mm-board-talk" key={`${activeConcept.board.nodeId}:${activeConcept.stepIdx}`}>
                <FocusText text={activeConcept.detailed.lead} />
                {activeConcept.detailed.detail && (
                  <p className="mm-board-detail">{activeConcept.detailed.detail}</p>
                )}
              </div>

              {activeConcept.detailed.bridge && (
                <p className="mm-board-bridge">다음 흐름: {activeConcept.detailed.bridge}</p>
              )}

              <div className="mm-concept-nav">
                <button
                  type="button"
                  className="fb-ghost-btn"
                  disabled={activeConcept.stepIdx <= 0}
                  onClick={() => setConceptStep(activeConcept.stepIdx - 1)}
                >
                  <ArrowLeft size={14} aria-hidden /> 이전
                </button>
                <div className="mm-concept-nav-right">
                  {activeConcept.stepIdx < activeConcept.totalSteps - 1 ? (
                    <button
                      type="button"
                      className="fb-primary-btn"
                      onClick={() => setConceptStep(activeConcept.stepIdx + 1)}
                    >
                      다음 단계 <ArrowRight size={14} aria-hidden />
                    </button>
                  ) : !activeConcept.isStudied ? (
                    <button
                      type="button"
                      className="fb-ghost-btn"
                      onClick={() => onStudyNode(activeConcept.board.nodeId)}
                    >
                      <Check size={14} aria-hidden /> 공부 완료
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={activeConcept.stepIdx >= activeConcept.totalSteps - 1 || activeConcept.isStudied ? 'fb-primary-btn' : 'fb-ghost-btn'}
                    onClick={() => enterNodeBattle(activeConcept.board)}
                  >
                    <Swords size={15} aria-hidden /> OX 대결로 획득
                  </button>
                </div>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* ═══ 씬 3: 풀스크린 테마 OX 전투 씬 ═══ */}
      {scene.kind === 'battle' && (
        <BossBattleView
          key={scene.config.battleKey}
          config={scene.config}
          chapterNumber={chapterNumber}
          motif={scene.motif}
          onVictory={handleBattleVictoryWrapped}
          onClose={exitToMap}
          onNextNode={scene.nextNodeId ? () => enterConceptById(scene.nextNodeId!) : undefined}
        />
      )}

      {/* 풀스크린 1페이지 정리 */}
      {showBigPicture && (
        <ChapterOverviewModal
          world={world}
          studiedSet={studiedSet}
          clearedSet={clearedSet}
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

      {/* 아트 우선 전리품 도감 모달 */}
      {showInventory && (
        <InventoryModal
          title={`${chapterNumber}장`}
          items={inventoryItems}
          collectedIds={lootSet}
          onEnterConcept={enterConceptById}
          onClose={() => setShowInventory(false)}
        />
      )}

      {/* 부드러운 페이드아웃 → 페이드인 씬 전환 커튼 */}
      <div className={`mm-fade-curtain is-${fadeState}`} aria-hidden />
    </div>
  );
}
