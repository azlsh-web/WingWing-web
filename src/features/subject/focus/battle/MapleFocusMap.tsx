/**
 * 슈퍼마리오 63 감성의 생명과학 전 챕터(7·8·9·12·13장) 탑뷰 탐험 맵.
 * - 카메라는 기본적으로 뽈롱뽈롱 아메바를 따라다니고, 화면을 끌면 자유롭게 둘러본 뒤 이동 시 다시 아메바를 따라간다.
 * - 개념 간 유기성에 맞춰 그려진 흙길·돌길과 광장을 따라 걸으며:
 *   1) 나무 게시판을 읽어 개념 공간으로 페이드 입장하고,
 *   2) 구역 입구의 버섯 안내원에게 말을 걸어 큰 그림과 길 안내를 들으며,
 *   3) 광장을 돌아다니는 개념 몹을 만나 OX 대결로 처치해 전리품을 도감에 모은다.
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
  getNodeNeighbors,
  isWalkable,
  type BiomeMotif,
  type MapBoard,
  type MushroomNpc,
  type UnitInput,
} from './mapLayout';
import { EncounterBackdrop, WorldMapBackdrop } from './SceneBackdrop';
import type { BattleProgress } from './storage';
import type { BattleSessionConfig } from './types';
import { MushroomNpcSprite, WoodenSignSprite } from './WorldProps';
import './MapleFocusMap.css';

const WALK_SPEED = 265;
const JOY_MAX_R = 42;
const FADE_OUT_MS = 210;
const FADE_IN_MS = 240;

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
  | { kind: 'mushroom'; mushroomId: string }
  | { kind: 'final' };

/** 광장 안에서 개념 몹이 부드럽게 순찰하는 실시간 위치 계산 */
function mobPatrolPos(board: MapBoard, timeSec: number): { x: number; y: number; facing: 'left' | 'right' } {
  const phase = timeSec * 1.15 + board.orderNum * 1.7;
  const dx = Math.sin(phase) * 26;
  const dy = Math.sin(phase * 2) * 14;
  const vx = Math.cos(phase);
  return {
    x: Math.round(board.mobHomeX + dx),
    y: Math.round(board.mobHomeY + dy),
    facing: vx < 0 ? 'left' : 'right',
  };
}

/** 가까이 다가간 상호작용 대상 자동 감지 (버섯 > 몹 > 게시판 > 최종 보스) */
function findProximityTalk(
  world: ReturnType<typeof buildTopDownWorld>,
  mobPositions: Map<string, { x: number; y: number; facing: 'left' | 'right' }>,
  px: number,
  py: number,
): TalkTarget | null {
  if (Math.hypot(world.finalPortal.x - px, world.finalPortal.y - py) < 84) {
    return { kind: 'final' };
  }
  for (const m of world.mushrooms) {
    if (Math.hypot(m.x - px, m.y - py) < 52) {
      return { kind: 'mushroom', mushroomId: m.id };
    }
  }
  for (const b of world.boards) {
    const mp = mobPositions.get(b.nodeId);
    if (mp && Math.hypot(mp.x - px, mp.y - py) < 50) {
      return { kind: 'mob', nodeId: b.nodeId };
    }
  }
  for (const b of world.boards) {
    if (Math.hypot(b.signX - px, b.signY - py) < 54) {
      return { kind: 'sign', nodeId: b.nodeId };
    }
  }
  return null;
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

  // 아메바 위치 & 이동
  const playerRef = useRef({
    x: world.spawnX,
    y: world.spawnY,
    facing: 'right' as 'left' | 'right',
    walking: false,
  });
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

  // 돌아다니는 개념 몹의 실시간 순찰 시간 (부드럽게 이동)
  const [patrolTime, setPatrolTime] = useState(0);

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

  // 대화 대상: 나무 게시판 / 버섯 안내원 / 돌아다니는 몹 / 최종 보스
  const [explicitTalk, setExplicitTalk] = useState<TalkTarget | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [showBigPicture, setShowBigPicture] = useState(false);

  const movementPaused = scene.kind !== 'map' || showInventory || showBigPicture || fadeState === 'out';

  // 실시간 순찰 중인 개념 몹 좌표
  const mobPositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number; facing: 'left' | 'right' }>();
    for (const b of world.boards) {
      map.set(b.nodeId, mobPatrolPos(b, patrolTime));
    }
    return map;
  }, [world.boards, patrolTime]);

  const proximityTalk = findProximityTalk(world, mobPositions, renderPos.x, renderPos.y);
  const activeTalk = explicitTalk ?? proximityTalk;

  // 줌 범위: 최소(화면 전체를 빈틈없이 채우는 cover 배율) ~ 최대(1.35)
  const minCoverScale = useMemo(
    () => Math.max(viewSize.w / world.width, viewSize.h / world.height),
    [viewSize.w, viewSize.h, world.width, world.height],
  );

  const effectiveScale = zoom !== null
    ? Math.max(minCoverScale, Math.min(1.35, zoom))
    : defaultZoom;

  // 항상 월드 경계 안쪽으로 클램프 → 배경화면이 절대 잘려 나오지 않는다!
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

  // 화면 드래그로 카메라 자유 이동 (월드 경계 안에서만 이동해 빈 여백 노출 방지)
  const handleViewportDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (scene.kind !== 'map') return;
    if ((e.target as HTMLElement).closest('button, select, input, .mm-talk-bar, .mm-mobile-pad')) return;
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
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true;
      manualPanRef.current = true;
      setIsManualPan(true);
      setIsDragging(true);
    }
    if (drag.moved) {
      applyCamera(drag.cx + dx, drag.cy + dy);
    }
  };

  const handleViewportUp = () => {
    const drag = panDragRef.current;
    panDragRef.current = null;
    if (drag?.moved) {
      setIsDragging(false);
    }
  };

  const handleViewportWheel = (e: ReactWheelEvent<HTMLElement>) => {
    if (scene.kind !== 'map') return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const prevScale = effectiveScale;
    const nextScale = Math.max(minCoverScale, Math.min(1.35, Number((prevScale * factor).toFixed(3))));
    if (nextScale === prevScale) return;
    // 화면 중앙 기준으로 자연스럽게 줌하며 월드 경계 유지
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
    playerRef.current.x = wx;
    playerRef.current.y = wy;
    setRenderPos((prev) => ({ ...prev, x: wx, y: wy }));
    manualPanRef.current = false;
    setIsManualPan(false);
    applyCamera(viewSize.w / 2 - wx * effectiveScale, viewSize.h / 2 - wy * effectiveScale);
  }, [applyCamera, effectiveScale, viewSize.w, viewSize.h]);

  // 개념 공간으로 페이드아웃→페이드인 입장
  const enterConceptSpace = useCallback((board: MapBoard) => {
    setExplicitTalk(null);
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
    setExplicitTalk(null);
    movePlayerTo(board.x, board.y + 18);
    const idx = world.boards.findIndex((b) => b.nodeId === board.nodeId);
    const nextNodeId = idx >= 0 ? world.boards[idx + 1]?.nodeId : undefined;
    transitionTo({ kind: 'battle', config: cfg, motif: board.motif, nextNodeId });
  }, [chapterNumber, quizMap, world.boards, movePlayerTo, transitionTo]);

  const enterFinalBattle = useCallback(() => {
    const fallback = world.boards.flatMap((b) => quizMap.get(b.rawNodeId) ?? quizMap.get(b.nodeId) ?? []);
    const cfg = resolveChapterBossBattle(chapterNumber, chapterTitle, fallback);
    if (!cfg) return;
    setExplicitTalk(null);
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
    setExplicitTalk({ kind: 'sign', nodeId: target.nodeId });
  }, [world.boards, movePlayerTo]);

  // 키보드 조작 (길 따라 이동 · Space 상호작용 · Esc 나가기)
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
        else if (e.key === 'ArrowRight') { e.preventDefault(); setConceptStep(scene.stepIdx + 1); }
      };
      window.addEventListener('keydown', onConceptKey);
      return () => window.removeEventListener('keydown', onConceptKey);
    }

    if (scene.kind !== 'map') return undefined;

    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keysRef.current.left = true; setExplicitTalk(null); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keysRef.current.right = true; setExplicitTalk(null); }
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); keysRef.current.up = true; setExplicitTalk(null); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); keysRef.current.down = true; setExplicitTalk(null); }
      else if (e.key === ' ' || e.key === 'Enter') {
        if (!activeTalk) return;
        e.preventDefault();
        if (activeTalk.kind === 'final') {
          enterFinalBattle();
        } else if (activeTalk.kind === 'sign') {
          const b = world.boards.find((it) => it.nodeId === activeTalk.nodeId);
          if (b) enterConceptSpace(b);
        } else if (activeTalk.kind === 'mob') {
          const b = world.boards.find((it) => it.nodeId === activeTalk.nodeId);
          if (b) enterNodeBattle(b);
        } else if (activeTalk.kind === 'mushroom') {
          setShowBigPicture(true);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (explicitTalk) setExplicitTalk(null);
        else onClose();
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
    explicitTalk,
    activeTalk,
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
    setExplicitTalk(null);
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

  // 60fps 길 따라 이동 + 아메바 이동 시 카메라 자동 복귀 + 몹 부드러운 순찰 루프
  useEffect(() => {
    if (movementPaused) return;
    let raf = 0;
    let last = performance.now();
    let patrolAccum = 0;
    const startTs = performance.now();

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

      if (dx < -0.1) p.facing = 'left';
      if (dx > 0.1) p.facing = 'right';
      p.walking = Math.hypot(dx, dy) > 0.08;

      if (p.walking) {
        const nextX = p.x + dx * WALK_SPEED * dt;
        if (isWalkable(world, nextX, p.y)) p.x = nextX;
        const nextY = p.y + dy * WALK_SPEED * dt;
        if (isWalkable(world, p.x, nextY)) p.y = nextY;

        if (manualPanRef.current) {
          manualPanRef.current = false;
          setIsManualPan(false);
        }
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

      // 돌아다니는 개념 몹 위치를 약 15fps로 부드럽게 갱신
      patrolAccum += dt;
      if (patrolAccum >= 0.065) {
        patrolAccum = 0;
        setPatrolTime((now - startTs) / 1000);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [movementPaused, world, clampCam, effectiveScale, viewSize.w, viewSize.h]);

  const finalBossImg = CHAPTER_FINAL_IMAGE[String(chapterNumber)];
  const finalBossEmoji = CHAPTER_FINAL_EMOJI[String(chapterNumber)] ?? '👑';
  const collectedLootCount = inventoryItems.filter((it) => lootSet.has(it.loot.id)).length;

  // 현재 대화 대상별 정보 구성
  const talkBoard: MapBoard | null =
    activeTalk && (activeTalk.kind === 'sign' || activeTalk.kind === 'mob')
      ? world.boards.find((b) => b.nodeId === activeTalk.nodeId) ?? null
      : null;
  const talkMushroom: MushroomNpc | null =
    activeTalk?.kind === 'mushroom'
      ? world.mushrooms.find((m) => m.id === activeTalk.mushroomId) ?? null
      : null;
  const talkMeta = talkBoard ? chapterPack?.nodeBosses[talkBoard.nodeId] : undefined;
  const talkVis = talkBoard ? NODE_MAP_VISUALS[talkBoard.nodeId] : undefined;
  const talkCleanTitle = talkBoard ? talkBoard.node.title.replace(/\\/g, '') : '';
  const talkStudied = talkBoard ? studiedSet.has(talkBoard.nodeId) : false;
  const talkCleared = talkBoard ? clearedSet.has(`node:${talkBoard.nodeId}`) : false;

  // 현재 개념 공간 데이터
  const conceptNeighbors = useMemo(
    () => (scene.kind === 'concept' ? getNodeNeighbors(world, scene.board.nodeId) : null),
    [world, scene],
  );
  const activeConcept = scene.kind === 'concept'
    ? (() => {
        const board = scene.board;
        const node = board.node;
        const meta = chapterPack?.nodeBosses[board.nodeId];
        return {
          board,
          node,
          stepIdx: scene.stepIdx,
          totalSteps: Math.max(1, stepCount(node)),
          currentTalk: (node.stepTalks ?? [])[scene.stepIdx] ?? node.title,
          cleanTitle: node.title.replace(/\\/g, ''),
          isStudied: studiedSet.has(board.nodeId),
          isCleared: clearedSet.has(`node:${board.nodeId}`),
          speakerName: meta?.loot.name ?? node.title.replace(/\\/g, ''),
        };
      })()
    : null;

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
            onPointerCancel={handleViewportUp}
            onWheel={handleViewportWheel}
            aria-label="개념 탐험 맵 (방향키로 길을 따라 이동, 드래그로 카메라 둘러보기)"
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
                const signTalking = activeTalk?.kind === 'sign' && activeTalk.nodeId === b.nodeId;
                const mobTalking = activeTalk?.kind === 'mob' && activeTalk.nodeId === b.nodeId;
                const mp = mobPositions.get(b.nodeId) ?? { x: b.mobHomeX, y: b.mobHomeY, facing: 'right' as const };
                const mobArt = meta?.avatarUrl ?? vis?.imageUrl;

                return (
                  <div key={b.nodeId}>
                    {/* 🪵 개념 나무 게시판 */}
                    <button
                      type="button"
                      className={`mm-sign-post${signTalking ? ' is-talking' : ''}${isStudied ? ' is-studied' : ''}${isCleared ? ' is-cleared' : ''}${b.node.out ? ' is-omitted' : ''}`}
                      style={{ left: b.signX, top: b.signY }}
                      onClick={() => {
                        if (panDragRef.current?.moved) return;
                        movePlayerTo(b.x, b.y + 12);
                        setExplicitTalk({ kind: 'sign', nodeId: b.nodeId });
                      }}
                      aria-label={`${cleanTitle} 나무 게시판 읽기`}
                    >
                      <WoodenSignSprite studied={isStudied} cleared={isCleared} size={52} />
                      <span className="mm-sign-title">
                        {isCleared && <Check size={11} className="mm-entity-chk" aria-hidden />}
                        <span>{cleanTitle}</span>
                      </span>
                    </button>

                    {/* 👾 광장을 돌아다니는 개념 몹 */}
                    <button
                      type="button"
                      className={`mm-roam-mob${mobTalking ? ' is-talking' : ''}${isCleared ? ' is-cleared' : ''}${mp.facing === 'left' ? ' is-left' : ''}`}
                      style={{
                        left: mp.x,
                        top: mp.y,
                        '--entity-color': meta?.themeColor ?? '#60a5fa',
                      } as CSSProperties}
                      onClick={() => {
                        if (panDragRef.current?.moved) return;
                        movePlayerTo(b.x, b.y + 12);
                        setExplicitTalk({ kind: 'mob', nodeId: b.nodeId });
                      }}
                      aria-label={`${meta?.name ?? cleanTitle} — 말 걸기 또는 OX 대결`}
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

              {/* 🍄 구역 입구·갈림길의 친절한 버섯 안내원 NPC */}
              {world.mushrooms.map((m) => {
                const mTalking = activeTalk?.kind === 'mushroom' && activeTalk.mushroomId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`mm-mushroom-npc${mTalking ? ' is-talking' : ''}`}
                    style={{ left: m.x, top: m.y }}
                    onClick={() => {
                      if (panDragRef.current?.moved) return;
                      movePlayerTo(m.x + 26, m.y - 6);
                      setExplicitTalk({ kind: 'mushroom', mushroomId: m.id });
                    }}
                    aria-label={`${m.name}에게 말 걸기`}
                  >
                    <MushroomNpcSprite capColor={m.capColor} spotColor={m.spotColor} talking={mTalking} size={52} />
                  </button>
                );
              })}

              {/* 👑 챕터 종합 결전 보스 */}
              <button
                type="button"
                className={`mm-entity is-final${clearedSet.has(`chapter:${chapterNumber}`) ? ' is-cleared' : ''}${activeTalk?.kind === 'final' ? ' is-talking' : ''}`}
                style={{
                  left: world.finalPortal.x,
                  top: world.finalPortal.y,
                  '--entity-color': '#facc15',
                } as CSSProperties}
                onClick={() => {
                  if (panDragRef.current?.moved) return;
                  movePlayerTo(world.finalPortal.x, world.finalPortal.y + 46);
                  setExplicitTalk({ kind: 'final' });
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

              {/* 뽈롱뽈롱 아메바 플레이어 */}
              <div
                className="mm-player-amoeba"
                style={{ left: renderPos.x, top: renderPos.y }}
              >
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
          </section>

          {/* ── 하단 RPG 대화창: 🪵 게시판 / 🍄 버섯 / 👾 몹 / 👑 최종 보스 ── */}
          {activeTalk?.kind === 'sign' && talkBoard && (
            <section className="mm-talk-bar" aria-live="polite" aria-label={`${talkCleanTitle} 게시판`}>
              <div className="mm-talk-portrait" aria-hidden>
                <WoodenSignSprite studied={talkStudied} cleared={talkCleared} size={56} />
              </div>
              <div className="mm-talk-body">
                <div className="mm-talk-head">
                  <strong>{talkCleanTitle}</strong>
                  <span className="mm-talk-concept">나무 게시판 · {talkBoard.regionTitle}</span>
                  {talkCleared && <span className="mm-talk-tag is-done">전리품 획득 완료</span>}
                  {!talkCleared && talkStudied && <span className="mm-talk-tag is-ready">읽음</span>}
                </div>
                <p className="mm-talk-line">{talkBoard.macroRole}</p>
              </div>
              <div className="mm-talk-actions">
                <button type="button" className="fb-primary-btn" onClick={() => enterConceptSpace(talkBoard)}>
                  <BookOpen size={15} aria-hidden /> 안으로 들어가기
                </button>
                <button type="button" className="mm-talk-dismiss" onClick={() => setExplicitTalk(null)} aria-label="대화 닫기">
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}

          {activeTalk?.kind === 'mob' && talkBoard && (
            <section className="mm-talk-bar" aria-live="polite" aria-label={`${talkMeta?.name ?? talkCleanTitle} 대화`}>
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
                  <span className="mm-talk-concept">{talkCleanTitle} · 전리품 ‘{talkMeta?.loot.name ?? talkCleanTitle}’</span>
                  {talkCleared && <span className="mm-talk-tag is-done">도감 획득 완료</span>}
                </div>
                <p className="mm-talk-line">
                  {talkCleared
                    ? `이미 나를 처치해 도감에 담았구나! 다시 OX로 복습하거나 게시판을 읽어 볼래?`
                    : talkStudied
                      ? `게시판에서 ‘${talkCleanTitle}’ 이야기를 보고 왔구나! OX 대결로 나를 처치해 전리품을 얻어 봐.`
                      : `나는 ‘${talkCleanTitle}’ 구역을 지키는 몹이야. 옆 나무 게시판부터 읽고 오거나 바로 OX 대결을 걸어 봐!`}
                </p>
              </div>
              <div className="mm-talk-actions">
                <button type="button" className="fb-ghost-btn" onClick={() => enterConceptSpace(talkBoard)}>
                  <BookOpen size={15} aria-hidden /> 게시판 보기
                </button>
                <button type="button" className="fb-primary-btn" onClick={() => enterNodeBattle(talkBoard)}>
                  <Swords size={15} aria-hidden /> OX 대결
                </button>
                <button type="button" className="mm-talk-dismiss" onClick={() => setExplicitTalk(null)} aria-label="대화 닫기">
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}

          {activeTalk?.kind === 'mushroom' && talkMushroom && (
            <section className="mm-talk-bar" aria-live="polite" aria-label={`${talkMushroom.name} 안내`}>
              <div className="mm-talk-portrait" aria-hidden>
                <MushroomNpcSprite capColor={talkMushroom.capColor} spotColor={talkMushroom.spotColor} talking size={56} />
              </div>
              <div className="mm-talk-body">
                <div className="mm-talk-head">
                  <strong>{talkMushroom.name}</strong>
                  <span className="mm-talk-concept">{talkMushroom.regionTitle}</span>
                </div>
                <p className="mm-talk-line">{talkMushroom.greeting} {talkMushroom.pathHint}</p>
              </div>
              <div className="mm-talk-actions">
                <button type="button" className="fb-primary-btn" onClick={() => setShowBigPicture(true)}>
                  <Compass size={15} aria-hidden /> 1페이지 정리
                </button>
                <button type="button" className="mm-talk-dismiss" onClick={() => setExplicitTalk(null)} aria-label="대화 닫기">
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}

          {activeTalk?.kind === 'final' && (
            <section className="mm-talk-bar is-final" aria-live="polite" aria-label={`${world.finalPortal.title} 대화`}>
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
                <button type="button" className="mm-talk-dismiss" onClick={() => setExplicitTalk(null)} aria-label="대화 닫기">
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* ═══ 씬 2: 개념 공간 (풀스크린 몰입 학습 씬) ═══ */}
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

            <footer className="mm-concept-talk" aria-live="polite">
              <div className="mm-concept-talk-meta">
                <strong>{activeConcept.speakerName}</strong>
                <span className="mm-step-pill">{activeConcept.stepIdx + 1} / {activeConcept.totalSteps}</span>
                {activeConcept.isCleared ? (
                  <span className="mm-talk-tag is-done">도감 획득 완료</span>
                ) : activeConcept.isStudied ? (
                  <span className="mm-talk-tag is-ready">알아보기 완료</span>
                ) : null}
              </div>

              <div className="mm-board-talk" key={`${activeConcept.board.nodeId}:${activeConcept.stepIdx}`}>
                <FocusText text={activeConcept.currentTalk} />
              </div>

              {activeConcept.stepIdx === activeConcept.totalSteps - 1 && activeConcept.node.next && (
                <p className="mm-board-bridge">다음 흐름: {activeConcept.node.next}</p>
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
                      다음 <ArrowRight size={14} aria-hidden />
                    </button>
                  ) : !activeConcept.isStudied ? (
                    <button
                      type="button"
                      className="fb-ghost-btn"
                      onClick={() => onStudyNode(activeConcept.board.nodeId)}
                    >
                      <Check size={14} aria-hidden /> 알아보기 완료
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
