/**
 * 생명과학 전 챕터(7·8·9·12·13장) 오픈월드 탑뷰 개념 탐험 맵.
 * - 기본 화면이 전체 구성을 한눈에 보는 카메라 + 자유 드래그 카메라 이동 + 휠 줌(별도 '전체 도식' 토글 없음).
 * - 격자·원형 발판·도식선·가짜 동접·가짜 랭킹·'나(치탁)' 라벨을 모두 걷어내고,
 *   챕터·구역별 유기적 게임 배경 위를 뽈롱뽈롱 아메바로 자유롭게 돌아다닌다.
 * - 각 개념(전리품)에 다가가거나 클릭하면 전리품이 직접 말을 걸고,
 *   부드러운 페이드아웃→페이드인 전환으로 해당 개념의 풀스크린 공간 또는 OX 대결 씬에 들어가고 나올 수 있다.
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
  List,
  LocateFixed,
  Sparkles,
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
  defaultMotifForChapter,
  FINAL_NODE_ID,
  getNodeNeighbors,
  isWalkable,
  type BiomeMotif,
  type MapBoard,
  type UnitInput,
} from './mapLayout';
import { EncounterBackdrop, WorldMapBackdrop } from './SceneBackdrop';
import type { BattleProgress } from './storage';
import type { BattleSessionConfig } from './types';
import './MapleFocusMap.css';

const WALK_SPEED = 290;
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
  onOpenTree?: () => void;
  onStudyNode: (nodeId: string) => void;
  onVictory: (battleKey: string, maxCombo: number, lootId: string) => void;
  onClose: () => void;
}

type ActiveScene =
  | { kind: 'map' }
  | { kind: 'concept'; board: MapBoard; stepIdx: number }
  | { kind: 'battle'; config: BattleSessionConfig; motif: BiomeMotif; nextNodeId?: string };

/** 개념(전리품)이 자기 자리 주변에서 숨 쉬듯 부드럽게 유영하는 미세 오프셋 */
function artifactDrift(board: MapBoard, tick: number): [number, number] {
  const dx = Math.sin(tick * 0.65 + board.orderNum * 1.3) * 8;
  const dy = Math.cos(tick * 0.55 + board.orderNum * 0.9) * 6;
  return [Math.round(board.x + dx), Math.round(board.y + dy)];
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
  onOpenTree,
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

  // 뷰포트 크기 & 자유 드래그 카메라 상태 (기본 = 전체가 한눈에 들어오는 카메라)
  const viewportRef = useRef<HTMLElement>(null);
  const [viewSize, setViewSize] = useState({ w: 1200, h: 680 });
  const [zoomMul, setZoomMul] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const panDragRef = useRef<{ startX: number; startY: number; ox: number; oy: number; moved: boolean } | null>(null);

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

  // 필드 전리품 미세 유영 틱
  const [driftTick, setDriftTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setDriftTick((v) => v + 1), 2200);
    return () => window.clearInterval(t);
  }, []);

  // 씬 전환 (페이드아웃 → 씬 교체 → 페이드인)
  const [scene, setScene] = useState<ActiveScene>({ kind: 'map' });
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

  // 현재 말을 걸고 있는 개념(전리품) 또는 최종 보스
  const [talkTarget, setTalkTarget] = useState<string | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [showBigPicture, setShowBigPicture] = useState(false);

  const movementPaused = scene.kind !== 'map' || showInventory || showBigPicture || fadeState === 'out';

  // 개념(전리품) 현재 위치
  const entityPositions = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const b of world.boards) {
      map.set(b.nodeId, artifactDrift(b, driftTick));
    }
    return map;
  }, [world.boards, driftTick]);

  // 아메바와 가까이 있는 개념(전리품) 자동 감지
  const nearbyBoard = useMemo(
    () => world.boards.find((b) => Math.hypot(b.x - renderPos.x, b.y - renderPos.y) < 76) ?? null,
    [world.boards, renderPos.x, renderPos.y],
  );
  const onFinalPortal = Math.hypot(world.finalPortal.x - renderPos.x, world.finalPortal.y - renderPos.y) < 86;

  // 말을 걸고 있는 대상: 명시적 클릭 대상 우선, 아니면 가까이 다가간 대상
  const activeTalkId = talkTarget ?? (onFinalPortal ? FINAL_NODE_ID : nearbyBoard?.nodeId ?? null);
  const activeTalkBoard = activeTalkId && activeTalkId !== FINAL_NODE_ID
    ? world.boards.find((b) => b.nodeId === activeTalkId) ?? null
    : null;
  const activeTalkIsFinal = activeTalkId === FINAL_NODE_ID;

  // 기본 줌 = 전체 맵이 여유 있게 한눈에 들어오는 배율 (별도 '전체 도식' 버튼 없음)
  const baseFitScale = useMemo(() => {
    const padW = Math.max(240, viewSize.w - 40);
    const padH = Math.max(220, viewSize.h - 40);
    return Math.max(0.28, Math.min(0.95, Math.min(padW / world.width, padH / world.height)));
  }, [viewSize.w, viewSize.h, world.width, world.height]);

  const effectiveScale = Math.max(baseFitScale * 0.78, Math.min(1.45, baseFitScale * zoomMul));

  // 기본 상태(줌 1배)에서는 맵 중앙이 화면 중앙에, 확대 시에는 아메바/드래그 중심으로 자연스럽게 배치
  const baseCamX = (viewSize.w - world.width * effectiveScale) / 2;
  const baseCamY = (viewSize.h - world.height * effectiveScale) / 2;
  const camX = baseCamX + panOffset.x;
  const camY = baseCamY + panOffset.y;

  const isCameraMoved = Math.abs(panOffset.x) > 12 || Math.abs(panOffset.y) > 12 || Math.abs(zoomMul - 1) > 0.08;

  // 드래그로 카메라 자유 이동 (항상 동작!)
  const handleViewportDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (scene.kind !== 'map') return;
    if ((e.target as HTMLElement).closest('button, select, input, .mm-talk-bar, .mm-mobile-pad')) return;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      ox: panOffset.x,
      oy: panOffset.y,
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
      setIsDragging(true);
    }
    if (drag.moved) {
      setPanOffset({ x: drag.ox + dx, y: drag.oy + dy });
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
    setZoomMul((prev) => Math.max(0.85, Math.min(2.6, Number((prev * factor).toFixed(3)))));
  };

  const recenterCamera = useCallback(() => {
    setZoomMul(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  const focusCameraOn = useCallback((wx: number, wy: number) => {
    playerRef.current.x = wx;
    playerRef.current.y = wy;
    setRenderPos((prev) => ({ ...prev, x: wx, y: wy }));
    const targetMul = Math.max(1.35, zoomMul);
    const nextScale = Math.max(baseFitScale * 0.78, Math.min(1.45, baseFitScale * targetMul));
    const centeredBaseX = (viewSize.w - world.width * nextScale) / 2;
    const centeredBaseY = (viewSize.h - world.height * nextScale) / 2;
    const desiredCamX = viewSize.w / 2 - wx * nextScale;
    const desiredCamY = viewSize.h / 2 - wy * nextScale;
    setZoomMul(targetMul);
    setPanOffset({ x: desiredCamX - centeredBaseX, y: desiredCamY - centeredBaseY });
  }, [baseFitScale, viewSize.w, viewSize.h, world.width, world.height, zoomMul]);

  // 개념 공간으로 페이드아웃→페이드인 입장
  const enterConceptSpace = useCallback((board: MapBoard) => {
    setTalkTarget(null);
    playerRef.current.x = board.x;
    playerRef.current.y = board.y;
    setRenderPos((prev) => ({ ...prev, x: board.x, y: board.y }));
    const total = Math.max(1, stepCount(board.node));
    transitionTo({ kind: 'concept', board, stepIdx: 0 }, () => {
      if (total <= 1) onStudyNode(board.nodeId);
    });
  }, [onStudyNode, transitionTo]);

  // OX 대결 씬으로 페이드아웃→페이드인 입장
  const enterNodeBattle = useCallback((board: MapBoard) => {
    const cfg = resolveNodeBattle(
      board.node,
      chapterNumber,
      quizMap.get(board.rawNodeId) ?? quizMap.get(board.nodeId) ?? [],
    );
    if (!cfg) return;
    setTalkTarget(null);
    const idx = world.boards.findIndex((b) => b.nodeId === board.nodeId);
    const nextNodeId = idx >= 0 ? world.boards[idx + 1]?.nodeId : undefined;
    transitionTo({ kind: 'battle', config: cfg, motif: board.motif, nextNodeId });
  }, [chapterNumber, quizMap, world.boards, transitionTo]);

  const enterFinalBattle = useCallback(() => {
    const fallback = world.boards.flatMap((b) => quizMap.get(b.rawNodeId) ?? quizMap.get(b.nodeId) ?? []);
    const cfg = resolveChapterBossBattle(chapterNumber, chapterTitle, fallback);
    if (!cfg) return;
    setTalkTarget(null);
    transitionTo({ kind: 'battle', config: cfg, motif: defaultMotifForChapter(chapterNumber) });
  }, [chapterNumber, chapterTitle, world.boards, quizMap, transitionTo]);

  // 현재 씬에서 맵으로 부드럽게 페이드 복귀
  const exitToMap = useCallback(() => {
    transitionTo({ kind: 'map' });
  }, [transitionTo]);

  // 개념 공간 내 스텝 이동 (마지막 스텝 도달 시 학습 완료 기록)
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
    focusCameraOn(target.x, target.y);
    setTalkTarget(target.nodeId);
  }, [world.boards, focusCameraOn]);

  // 키보드 조작 (맵 이동 · Space 상호작용 · Esc 나가기)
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
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keysRef.current.left = true; setTalkTarget(null); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keysRef.current.right = true; setTalkTarget(null); }
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); keysRef.current.up = true; setTalkTarget(null); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); keysRef.current.down = true; setTalkTarget(null); }
      else if (e.key === ' ' || e.key === 'Enter') {
        if (activeTalkIsFinal) { e.preventDefault(); enterFinalBattle(); }
        else if (activeTalkBoard) { e.preventDefault(); enterConceptSpace(activeTalkBoard); }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (talkTarget) setTalkTarget(null);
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
    talkTarget,
    activeTalkBoard,
    activeTalkIsFinal,
    enterConceptSpace,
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
    setTalkTarget(null);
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

  // 60fps 오픈월드 아메바 자유 이동 루프
  useEffect(() => {
    if (movementPaused) return;
    let raf = 0;
    let last = performance.now();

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

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [movementPaused, world]);

  const finalBossImg = CHAPTER_FINAL_IMAGE[String(chapterNumber)];
  const finalBossEmoji = CHAPTER_FINAL_EMOJI[String(chapterNumber)] ?? '👑';
  const collectedLootCount = inventoryItems.filter((it) => lootSet.has(it.loot.id)).length;

  // 말을 거는 개념(전리품) 데이터
  const talkMeta = activeTalkBoard ? chapterPack?.nodeBosses[activeTalkBoard.nodeId] : undefined;
  const talkVis = activeTalkBoard ? NODE_MAP_VISUALS[activeTalkBoard.nodeId] : undefined;
  const talkCleanTitle = activeTalkBoard ? activeTalkBoard.node.title.replace(/\\/g, '') : '';
  const talkStudied = activeTalkBoard ? studiedSet.has(activeTalkBoard.nodeId) : false;
  const talkCleared = activeTalkBoard ? clearedSet.has(`node:${activeTalkBoard.nodeId}`) : false;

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
        const vis = NODE_MAP_VISUALS[board.nodeId];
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
          speakerArt: meta?.avatarUrl ?? vis?.imageUrl,
          speakerEmoji: meta?.loot.emoji ?? meta?.avatarEmoji ?? vis?.emoji ?? '✨',
        };
      })()
    : null;

  return (
    <div className="mm-fullscreen" role="dialog" aria-modal="true" aria-label={`${chapterNumber}장 개념 탐험 맵`}>
      {/* ═══ 씬 1: 오픈월드 탑뷰 탐험 맵 ═══ */}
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
              {isCameraMoved && (
                <button type="button" className="mm-hud-btn" onClick={recenterCamera} title="전체 화면으로 맞추기">
                  <LocateFixed size={14} aria-hidden /> 전체 맞춤
                </button>
              )}
              <button type="button" className="mm-inv-btn" onClick={() => setShowInventory(true)}>
                <Backpack size={14} aria-hidden /> 도감 {collectedLootCount}/{inventoryItems.length}
              </button>
              {onOpenTree && (
                <button type="button" className="mm-hud-btn" onClick={onOpenTree} title="개념 목록 보기">
                  <List size={14} aria-hidden /> 목록
                </button>
              )}
              <button type="button" className="fb-close" onClick={onClose} aria-label="탐험 나가기">
                <X size={17} aria-hidden />
              </button>
            </div>
          </header>

          <section
            ref={viewportRef}
            className={`mm-viewport${isDragging ? ' is-dragging' : ''}`}
            onPointerDown={handleViewportDown}
            onPointerMove={handleViewportMove}
            onPointerUp={handleViewportUp}
            onPointerCancel={handleViewportUp}
            onWheel={handleViewportWheel}
            aria-label="오픈월드 개념 탐험 화면 (드래그로 카메라 이동)"
          >
            <div
              className="mm-world"
              style={{
                width: world.width,
                height: world.height,
                transform: `translate(${camX}px, ${camY}px) scale(${effectiveScale})`,
              }}
            >
              {/* 격자·원형 발판·도식선 0%: 챕터·구역별 유기적 게임 월드 배경 */}
              <WorldMapBackdrop world={world} />

              {/* 구역 자연 지명 워터마크 (은은하게 바닥에 스며들어 위계만 전달) */}
              {world.regions.map((reg) => (
                <div
                  key={`rname-${reg.id}`}
                  className="mm-biome-caption"
                  style={{ left: reg.x + 28, top: reg.y + 18 }}
                  aria-hidden
                >
                  {reg.title}
                </div>
              ))}

              {/* 각 개념 = 하나의 전리품(개념체): 테두리 없는 누끼 아트 + 깔끔한 제목 */}
              {world.boards.map((b) => {
                const vis = NODE_MAP_VISUALS[b.nodeId];
                const meta = chapterPack?.nodeBosses[b.nodeId];
                const isStudied = studiedSet.has(b.nodeId);
                const isCleared = clearedSet.has(`node:${b.nodeId}`);
                const isTalking = activeTalkId === b.nodeId;
                const cleanTitle = b.node.title.replace(/\\/g, '');
                const [ex, ey] = entityPositions.get(b.nodeId) ?? [b.x, b.y];
                const artUrl = meta?.avatarUrl ?? vis?.imageUrl;

                return (
                  <button
                    key={b.nodeId}
                    type="button"
                    className={`mm-entity${isStudied ? ' is-studied' : ''}${isCleared ? ' is-cleared' : ''}${isTalking ? ' is-talking' : ''}${b.node.out ? ' is-omitted' : ''}`}
                    style={{
                      left: ex,
                      top: ey,
                      '--entity-color': meta?.themeColor ?? '#60a5fa',
                    } as CSSProperties}
                    onClick={() => {
                      if (panDragRef.current?.moved) return;
                      playerRef.current.x = b.x;
                      playerRef.current.y = b.y + 42;
                      setRenderPos((prev) => ({ ...prev, x: b.x, y: b.y + 42 }));
                      setTalkTarget(b.nodeId);
                    }}
                    aria-label={`${cleanTitle} — 말 걸기`}
                  >
                    <span className="mm-entity-glow" aria-hidden />
                    {artUrl ? (
                      <img src={artUrl} alt="" className="mm-entity-img" />
                    ) : (
                      <span className="mm-entity-emoji" aria-hidden>
                        {meta?.loot.emoji ?? meta?.avatarEmoji ?? vis?.emoji ?? '✨'}
                      </span>
                    )}
                    <span className="mm-entity-label">
                      {isCleared && <Check size={11} className="mm-entity-chk" aria-hidden />}
                      <span>{cleanTitle}</span>
                    </span>
                  </button>
                );
              })}

              {/* 챕터 종합 결전 랜드마크 (테두리 없는 누끼 아트) */}
              <button
                type="button"
                className={`mm-entity is-final${clearedSet.has(`chapter:${chapterNumber}`) ? ' is-cleared' : ''}${activeTalkIsFinal ? ' is-talking' : ''}`}
                style={{
                  left: world.finalPortal.x,
                  top: world.finalPortal.y,
                  '--entity-color': '#facc15',
                } as CSSProperties}
                onClick={() => {
                  if (panDragRef.current?.moved) return;
                  playerRef.current.x = world.finalPortal.x;
                  playerRef.current.y = world.finalPortal.y + 52;
                  setRenderPos((prev) => ({ ...prev, x: world.finalPortal.x, y: world.finalPortal.y + 52 }));
                  setTalkTarget(FINAL_NODE_ID);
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

              {/* 뽈롱뽈롱 아메바 플레이어 ('나(치탁)' 라벨 없음!) */}
              <div
                className="mm-player-amoeba"
                style={{ left: renderPos.x, top: renderPos.y }}
              >
                <AmoebaSprite size={58} facing={renderPos.facing} moving={renderPos.walking} />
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

          {/* 전리품(개념)이 직접 말을 거는 하단 RPG 대화창 */}
          {activeTalkBoard && (
            <section className="mm-talk-bar" aria-live="polite" aria-label={`${talkCleanTitle} 대화`}>
              <div className="mm-talk-portrait" aria-hidden>
                {talkMeta?.avatarUrl ?? talkVis?.imageUrl ? (
                  <img src={talkMeta?.avatarUrl ?? talkVis?.imageUrl} alt="" />
                ) : (
                  <span>{talkMeta?.loot.emoji ?? talkMeta?.avatarEmoji ?? talkVis?.emoji ?? '✨'}</span>
                )}
              </div>
              <div className="mm-talk-body">
                <div className="mm-talk-head">
                  <strong>{talkMeta?.loot.name ?? talkCleanTitle}</strong>
                  <span className="mm-talk-concept">{talkCleanTitle}</span>
                  {talkCleared && <span className="mm-talk-tag is-done">도감 획득 완료</span>}
                  {!talkCleared && talkStudied && <span className="mm-talk-tag is-ready">이야기 완료</span>}
                </div>
                <p className="mm-talk-line">
                  {talkCleared
                    ? `이미 도감에 함께하고 있어! ‘${talkCleanTitle}’ 공간에 다시 들어가거나 OX로 복습해 볼래?`
                    : talkStudied
                      ? `‘${talkCleanTitle}’ 이야기는 다 들었네! 이제 OX 대결에서 이겨 나를 도감에 담아 봐.`
                      : `안녕, 나는 ‘${talkCleanTitle}’의 전리품이야. ${activeTalkBoard.macroRole}. 안으로 들어와 내 이야기를 들어볼래?`}
                </p>
              </div>
              <div className="mm-talk-actions">
                <button
                  type="button"
                  className={talkStudied && !talkCleared ? 'fb-ghost-btn' : 'fb-primary-btn'}
                  onClick={() => enterConceptSpace(activeTalkBoard)}
                >
                  <BookOpen size={15} aria-hidden /> 안으로 들어가기
                </button>
                <button
                  type="button"
                  className={talkStudied && !talkCleared ? 'fb-primary-btn' : 'fb-ghost-btn'}
                  onClick={() => enterNodeBattle(activeTalkBoard)}
                >
                  <Swords size={15} aria-hidden /> OX 대결
                </button>
                <button
                  type="button"
                  className="mm-talk-dismiss"
                  onClick={() => setTalkTarget(null)}
                  aria-label="대화 닫기"
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}

          {activeTalkIsFinal && (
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
                <button
                  type="button"
                  className="mm-talk-dismiss"
                  onClick={() => setTalkTarget(null)}
                  aria-label="대화 닫기"
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* ═══ 씬 2: 전리품(개념) 안으로 들어간 풀스크린 몰입 학습 공간 ═══ */}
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

            {/* 큰 그림 속 연결 흐름 (이전 ↔ 다음 개념으로 바로 이동) */}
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

            {/* 축약 0% 원본 개념 내용 */}
            <div className="mm-concept-scroll">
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

            {/* 하단 전리품(개념) 대화 진행 바 */}
            <footer className="mm-concept-talk">
              <div className="mm-concept-talk-top">
                <div className="mm-concept-speaker-art" aria-hidden>
                  {activeConcept.speakerArt ? <img src={activeConcept.speakerArt} alt="" /> : <span>{activeConcept.speakerEmoji}</span>}
                </div>
                <div className="mm-concept-talk-copy">
                  <div className="mm-concept-talk-meta">
                    <strong>{activeConcept.speakerName}</strong>
                    <span>{activeConcept.stepIdx + 1} / {activeConcept.totalSteps}</span>
                    {activeConcept.isCleared ? (
                      <span className="mm-talk-tag is-done">도감 획득 완료</span>
                    ) : activeConcept.isStudied ? (
                      <span className="mm-talk-tag is-ready">알아보기 완료</span>
                    ) : null}
                  </div>
                  <div className="mm-board-talk"><FocusText text={activeConcept.currentTalk} /></div>
                  {activeConcept.stepIdx === activeConcept.totalSteps - 1 && activeConcept.node.next && (
                    <p className="mm-board-bridge">다음 흐름: {activeConcept.node.next}</p>
                  )}
                </div>
              </div>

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
                    <Sparkles size={15} aria-hidden /> OX 대결로 획득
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

      {/* 1페이지 정리 모달 */}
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
