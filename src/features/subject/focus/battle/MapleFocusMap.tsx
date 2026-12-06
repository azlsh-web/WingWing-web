/**
 * 전 챕터(7·8·9·12·13장) 유기적 비대칭 도식화 탑뷰 탐험 맵.
 * - 점선 박스·불필요한 테두리 없이, 공간 위계 + 은은한 지형 빛무리 + 바닥 관계 라벨로 자연스럽게 개념 흐름이 읽히는 오픈 월드.
 * - 각 개념 구역을 돌아다니는 개념 몹(🔍 알아보기 / ⚔️ 처치하기), 공부를 마치면 해금되는 개념 전리품,
 *   다같이 탐험하는 동접 학우 아바타와 실시간 랭킹을 하나의 화면에 녹여 냈다.
 * - PC에서 개념을 열면 왼쪽에 큰 그림 맵(연결 화살표 강조)을 유지한 채 오른쪽에서 축약 없는 원본 FocusCard를 학습한다.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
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
  Lock,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Quiz } from '../../../../types/schema';
import { FocusCard } from '../FocusCard';
import { FocusText } from '../blank';
import { stepCount } from '../build';
import { resolveChapterBossBattle, resolveNodeBattle } from './adapter';
import { BossBattleView } from './BossBattleView';
import { ChapterOverviewModal, RegionMotifSvg } from './ChapterOverview';
import { CHAPTER_BATTLE_PACKS } from './data';
import { CHAPTER_FINAL_EMOJI, CHAPTER_FINAL_IMAGE, NODE_MAP_VISUALS } from './data/nodeProps';
import { InventoryModal } from './InventoryModal';
import {
  buildTopDownWorld,
  FINAL_NODE_ID,
  getNodeNeighbors,
  isWalkable,
  type EdgeKind,
  type FieldPickup,
  type MapBoard,
  type RegionTone,
  type UnitInput,
} from './mapLayout';
import {
  buildLeaderboard,
  createPeerExplorers,
  loadExplorerNickname,
  saveExplorerNickname,
  stepPeerExplorers,
  type PeerExplorer,
} from './social';
import type { BattleProgress } from './storage';
import type { BattleSessionConfig, BossLoot } from './types';
import './MapleFocusMap.css';

const WALK_SPEED = 290;
const JOY_MAX_R = 36;

export interface ChapterSwitchItem {
  id: string;
  chapterNumber: number;
  title: string;
}

const REGION_PALETTE: Record<RegionTone, { glow: string; text: string }> = {
  blue: { glow: 'rgba(59, 130, 246, 0.14)', text: '#93c5fd' },
  teal: { glow: 'rgba(45, 212, 191, 0.14)', text: '#5eead4' },
  amber: { glow: 'rgba(250, 204, 21, 0.14)', text: '#fde047' },
  purple: { glow: 'rgba(192, 132, 252, 0.14)', text: '#d8b4fe' },
  green: { glow: 'rgba(74, 222, 128, 0.14)', text: '#86efac' },
  rose: { glow: 'rgba(251, 113, 133, 0.14)', text: '#fda4af' },
  slate: { glow: 'rgba(148, 163, 184, 0.11)', text: '#94a3b8' },
};

const EDGE_COLOR: Record<EdgeKind, { road: string; line: string; badge: string; sym: string }> = {
  causal: { road: 'rgba(59, 130, 246, 0.24)', line: '#60a5fa', badge: '#bfdbfe', sym: '→' },
  compare: { road: 'rgba(192, 132, 252, 0.22)', line: '#c084fc', badge: '#e9d5ff', sym: '↔' },
  branch: { road: 'rgba(45, 212, 191, 0.22)', line: '#2dd4bf', badge: '#99f6e4', sym: '├' },
  zoom: { road: 'rgba(250, 204, 21, 0.26)', line: '#facc15', badge: '#fef08a', sym: '↓' },
};

function pointsToSvgPath(points: [number, number][]): string {
  if (points.length === 3) {
    const [a, via, b] = points;
    return `M ${a![0]} ${a![1]} Q ${via![0]} ${via![1]} ${b![0]} ${b![1]}`;
  }
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
}

function arrowHeadTransform(points: [number, number][], atStart = false): string {
  const from = atStart ? points[1]! : points[points.length - 2]!;
  const to = atStart ? points[0]! : points[points.length - 1]!;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const dist = Math.min(82, len * 0.35);
  const ax = to[0] - (dx / len) * dist;
  const ay = to[1] - (dy / len) * dist;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return `translate(${ax.toFixed(1)}, ${ay.toFixed(1)}) rotate(${deg.toFixed(1)})`;
}

/** 개념 구역 주위를 천천히 돌아다니는 개념 몹의 현재 위치 계산 */
function mobPosition(board: MapBoard, mobTick: number): [number, number] {
  const baseAngle = Math.atan2(board.portalY - board.y, board.portalX - board.x);
  const sway = Math.sin(mobTick * 0.9 + board.orderNum * 1.7) * 0.62;
  const radius = 64 + Math.cos(mobTick * 0.7 + board.orderNum) * 10;
  return [
    Math.round(board.x + Math.cos(baseAngle + sway) * radius),
    Math.round(board.y + Math.sin(baseAngle + sway) * radius),
  ];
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
  onPickupField: (pickupId: string) => void;
  onVictory: (battleKey: string, maxCombo: number, lootId: string) => void;
  onClose: () => void;
}

/** 챕터 전환 시 모든 탐험 상태(스폰 위치·패널·줌·동접)가 자동으로 초기화되도록 key로 분리 */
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
  onPickupField,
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
  const fieldSet = useMemo(() => new Set(progress.collectedFieldIds), [progress.collectedFieldIds]);

  /** 해당 개념의 전리품/수집품이 해금되었는지 (공부를 마쳤거나 개념 몹을 처치한 경우에만 획득 가능!) */
  const isNodeUnlocked = useCallback(
    (nodeId: string) => studiedSet.has(nodeId) || clearedSet.has(`node:${nodeId}`),
    [studiedSet, clearedSet],
  );

  const inventoryItems = useMemo(() => {
    const list: { key: string; nodeId?: string; bossName: string; imageUrl?: string; loot: BossLoot }[] = world.boards.map((b) => {
      const meta = chapterPack?.nodeBosses[b.nodeId];
      const vis = NODE_MAP_VISUALS[b.nodeId];
      const cleanTitle = b.node.title.replace(/\\/g, '');
      return {
        key: `node:${b.nodeId}`,
        nodeId: b.nodeId,
        bossName: meta?.name ?? cleanTitle,
        imageUrl: meta?.avatarUrl ?? vis?.imageUrl,
        loot: meta?.loot ?? { id: `loot-${b.nodeId}`, name: `${cleanTitle}의 증표`, emoji: vis?.emoji ?? '🏅', rarity: 'common', summary: cleanTitle },
      };
    });
    if (chapterPack?.chapterBoss) {
      list.push({
        key: `chapter:${chapterNumber}`,
        bossName: chapterPack.chapterBoss.name,
        imageUrl: chapterPack.chapterBoss.avatarUrl ?? CHAPTER_FINAL_IMAGE[String(chapterNumber)],
        loot: chapterPack.chapterBoss.loot,
      });
    }
    return list;
  }, [chapterNumber, chapterPack, world.boards]);

  const viewportRef = useRef<HTMLElement>(null);
  const [viewSize, setViewSize] = useState({ w: 1080, h: 620 });
  const [fitOverview, setFitOverview] = useState(false);
  const [manualZoom] = useState(0.84);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const panDragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewSize({ w: Math.max(300, el.clientWidth), h: Math.max(240, el.clientHeight) });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  // 돌아다니는 개념 몹 애니메이션 틱
  const [mobTick, setMobTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setMobTick((v) => v + 1), 2400);
    return () => window.clearInterval(t);
  }, []);

  // 동접 학우 탐험가 & 실시간 랭킹
  const [peers, setPeers] = useState<PeerExplorer[]>(() => createPeerExplorers(world));
  const [nickname, setNickname] = useState(() => loadExplorerNickname());
  const [editingNick, setEditingNick] = useState(false);
  const [showRankBoard, setShowRankBoard] = useState(true);
  const [rankUpBanner, setRankUpBanner] = useState<string | null>(null);

  const [pickupToast, setPickupToast] = useState<FieldPickup | null>(null);
  const [lockedHint, setLockedHint] = useState<{ nodeId: string; nodeTitle: string; itemName: string } | null>(null);
  const [selectedMobId, setSelectedMobId] = useState<string | null>(null);
  const [studyBoard, setStudyBoard] = useState<{ board: MapBoard; stepIdx: number } | null>(null);
  const [activeBattle, setActiveBattle] = useState<BattleSessionConfig | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [showBigPicture, setShowBigPicture] = useState(false);

  useEffect(() => {
    let tickCount = 0;
    const timer = window.setInterval(() => {
      tickCount++;
      setPeers((prev) => stepPeerExplorers(prev, world, tickCount));
    }, 3400);
    return () => window.clearInterval(timer);
  }, [world]);

  const leaderboard = useMemo(
    () => buildLeaderboard(world, progress, peers, nickname),
    [world, progress, peers, nickname],
  );

  const prevRankRef = useRef(leaderboard.myRank);
  useEffect(() => {
    const prevRank = prevRankRef.current;
    prevRankRef.current = leaderboard.myRank;
    if (leaderboard.myRank < prevRank) {
      const msg = `🏆 ${leaderboard.myRank}위로 순위 상승! (${leaderboard.myXp.toLocaleString()} XP)`;
      const showT = window.setTimeout(() => setRankUpBanner(msg), 0);
      const hideT = window.setTimeout(() => setRankUpBanner(null), 3200);
      return () => {
        window.clearTimeout(showT);
        window.clearTimeout(hideT);
      };
    }
    return undefined;
  }, [leaderboard.myRank, leaderboard.myXp]);

  const movementPaused = !!studyBoard || !!activeBattle || showInventory || showBigPicture || editingNick;

  useEffect(() => {
    if (!pickupToast) return;
    const t = window.setTimeout(() => setPickupToast(null), 5200);
    return () => window.clearTimeout(t);
  }, [pickupToast]);

  useEffect(() => {
    if (!lockedHint) return;
    const t = window.setTimeout(() => setLockedHint(null), 4200);
    return () => window.clearTimeout(t);
  }, [lockedHint]);

  // 현재 개념 몹 위치 계산
  const mobPositions = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const b of world.boards) {
      map.set(b.nodeId, mobPosition(b, mobTick));
    }
    return map;
  }, [world.boards, mobTick]);

  const nearbyMob = useMemo(
    () => world.boards.find((b) => {
      const [mx, my] = mobPositions.get(b.nodeId) ?? [b.portalX, b.portalY];
      return Math.hypot(mx - renderPos.x, my - renderPos.y) < 46;
    }) ?? null,
    [world.boards, mobPositions, renderPos.x, renderPos.y],
  );
  const nearbyBoard = useMemo(
    () => world.boards.find((b) => Math.hypot(b.x - renderPos.x, b.y - renderPos.y) < 66) ?? null,
    [world.boards, renderPos.x, renderPos.y],
  );
  const onFinalPortal = Math.hypot(world.finalPortal.x - renderPos.x, world.finalPortal.y - renderPos.y) < 78;

  const studyContext = useMemo(
    () => (studyBoard ? getNodeNeighbors(world, studyBoard.board.nodeId) : null),
    [world, studyBoard],
  );

  const pickupsByNode = useMemo(() => {
    const map = new Map<string, FieldPickup[]>();
    for (const pk of world.pickups) {
      const list = map.get(pk.nodeId) ?? [];
      list.push(pk);
      map.set(pk.nodeId, list);
    }
    return map;
  }, [world.pickups]);

  const warpToBoard = useCallback((board: MapBoard) => {
    playerRef.current.x = board.x;
    playerRef.current.y = board.y;
    setRenderPos((prev) => ({ ...prev, x: board.x, y: board.y }));
    setPanOffset({ x: 0, y: 0 });
  }, []);

  /** 전리품/개념 요소 클릭 처리: 공부를 마친 개념만 획득 가능! */
  const handlePickupClick = useCallback((pk: FieldPickup) => {
    if (!isNodeUnlocked(pk.nodeId)) {
      setLockedHint({ nodeId: pk.nodeId, nodeTitle: pk.nodeTitle, itemName: pk.name });
      return;
    }
    if (!fieldSet.has(pk.id)) {
      onPickupField(pk.id);
    }
    setPickupToast(pk);
  }, [isNodeUnlocked, fieldSet, onPickupField]);

  const enterNodeBattle = useCallback((board: MapBoard) => {
    setSelectedMobId(null);
    const cfg = resolveNodeBattle(
      board.node,
      chapterNumber,
      quizMap.get(board.rawNodeId) ?? quizMap.get(board.nodeId) ?? [],
    );
    if (cfg) setActiveBattle(cfg);
  }, [chapterNumber, quizMap]);

  const enterFinalBattle = useCallback(() => {
    setSelectedMobId(null);
    const fallback = world.boards.flatMap((b) => quizMap.get(b.rawNodeId) ?? quizMap.get(b.nodeId) ?? []);
    const cfg = resolveChapterBossBattle(chapterNumber, chapterTitle, fallback);
    if (cfg) setActiveBattle(cfg);
  }, [chapterNumber, chapterTitle, world.boards, quizMap]);

  /** 개념 열기 (아직 공부 완료 전 — 마지막 스텝에 도달하거나 '공부 완료' 버튼을 눌러야 전리품이 해금된다) */
  const openBoard = useCallback((board: MapBoard) => {
    setSelectedMobId(null);
    setLockedHint(null);
    warpToBoard(board);
    const total = Math.max(1, stepCount(board.node));
    if (total <= 1) onStudyNode(board.nodeId);
    setStudyBoard({ board, stepIdx: 0 });
  }, [onStudyNode, warpToBoard]);

  const setStudyStep = useCallback((nextIdx: number) => {
    if (!studyBoard) return;
    const total = Math.max(1, stepCount(studyBoard.board.node));
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    setStudyBoard({ ...studyBoard, stepIdx: clamped });
    // 마지막 설명까지 끝까지 읽으면 해당 개념 공부 완료 → 맵의 개념 전리품 해금!
    if (clamped >= total - 1) {
      onStudyNode(studyBoard.board.nodeId);
    }
  }, [studyBoard, onStudyNode]);

  const handleBattleVictoryWrapped = useCallback((battleKey: string, maxCombo: number, lootId: string) => {
    if (battleKey.startsWith('node:')) {
      onStudyNode(battleKey.slice(5));
    }
    onVictory(battleKey, maxCombo, lootId);
  }, [onStudyNode, onVictory]);

  const jumpToNodeId = useCallback((nodeId: string, alsoOpen = false) => {
    setSelectedMobId(null);
    if (nodeId === FINAL_NODE_ID) {
      playerRef.current.x = world.finalPortal.x;
      playerRef.current.y = world.finalPortal.y;
      setRenderPos((prev) => ({ ...prev, x: world.finalPortal.x, y: world.finalPortal.y }));
      setStudyBoard(null);
      setPanOffset({ x: 0, y: 0 });
      return;
    }
    const target = world.boards.find((b) => b.nodeId === nodeId);
    if (!target) return;
    if (alsoOpen) openBoard(target);
    else warpToBoard(target);
  }, [world.boards, world.finalPortal, openBoard, warpToBoard]);

  const triggerInteract = useCallback(() => {
    if (movementPaused) return;
    if (onFinalPortal) { enterFinalBattle(); return; }
    if (nearbyMob) {
      if (selectedMobId === nearbyMob.nodeId) {
        enterNodeBattle(nearbyMob);
      } else {
        setSelectedMobId(nearbyMob.nodeId);
      }
      return;
    }
    if (nearbyBoard) { openBoard(nearbyBoard); }
  }, [movementPaused, onFinalPortal, nearbyMob, selectedMobId, nearbyBoard, enterFinalBattle, enterNodeBattle, openBoard]);

  useEffect(() => {
    if (movementPaused) {
      keysRef.current = { left: false, right: false, up: false, down: false };
      joyVecRef.current = { dx: 0, dy: 0 };
      const esc = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || activeBattle || showInventory || showBigPicture || editingNick) return;
        if (studyBoard) { e.preventDefault(); setStudyBoard(null); }
      };
      window.addEventListener('keydown', esc);
      return () => window.removeEventListener('keydown', esc);
    }
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keysRef.current.left = true; setSelectedMobId(null); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keysRef.current.right = true; setSelectedMobId(null); }
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); keysRef.current.up = true; setSelectedMobId(null); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); keysRef.current.down = true; setSelectedMobId(null); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); triggerInteract(); }
      else if (e.key === 'Escape') {
        e.preventDefault();
        if (selectedMobId) setSelectedMobId(null);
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
  }, [movementPaused, activeBattle, showInventory, showBigPicture, editingNick, studyBoard, selectedMobId, triggerInteract, onClose]);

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
    setSelectedMobId(null);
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

  // 60fps 보행 루프 — 공부가 끝난(해금된) 개념의 전리품만 걸어가며 자동 획득!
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

      // 공부를 마친 개념의 전리품만 자동 획득 (공부 전엔 잠겨 있음)
      for (const pk of world.pickups) {
        if (!fieldSet.has(pk.id) && isNodeUnlocked(pk.nodeId) && Math.hypot(pk.x - p.x, pk.y - p.y) < 34) {
          onPickupField(pk.id);
          setPickupToast(pk);
          break;
        }
      }

      setRenderPos({
        x: Math.round(p.x),
        y: Math.round(p.y),
        facing: p.facing,
        walking: p.walking,
      });

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [movementPaused, world, fieldSet, isNodeUnlocked, onPickupField]);

  const fitScale = Math.max(
    0.2,
    Math.min(0.85, Math.min((viewSize.w - 32) / world.width, (viewSize.h - 32) / world.height)),
  );
  const effectiveZoom = fitOverview ? fitScale : studyBoard ? Math.min(manualZoom, 0.72) : manualZoom;

  const effW = viewSize.w / effectiveZoom;
  const effH = viewSize.h / effectiveZoom;
  const focusTargetX = studyBoard ? studyBoard.board.x : renderPos.x;
  const focusTargetY = studyBoard ? studyBoard.board.y : renderPos.y;

  const worldTransform = fitOverview
    ? (() => {
        const tx = (viewSize.w - world.width * effectiveZoom) / 2 + panOffset.x;
        const ty = (viewSize.h - world.height * effectiveZoom) / 2 + panOffset.y;
        return `translate(${tx}px, ${ty}px) scale(${effectiveZoom})`;
      })()
    : (() => {
        const camX = Math.max(0, Math.min(Math.max(0, world.width - effW), focusTargetX - effW / 2 - panOffset.x / effectiveZoom));
        const camY = Math.max(0, Math.min(Math.max(0, world.height - effH), focusTargetY - effH / 2 - panOffset.y / effectiveZoom));
        return `scale(${effectiveZoom}) translate(${-camX}px, ${-camY}px)`;
      })();

  const handleCanvasDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target instanceof Element && e.target.closest('button, select, input, .mm-minimap, .mm-rank-widget, .mm-mobile-controls, .mm-mob-actions')) return;
    setSelectedMobId(null);
    panDragRef.current = { x: e.clientX, y: e.clientY, ox: panOffset.x, oy: panOffset.y };
  };
  const handleCanvasMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!panDragRef.current) return;
    setPanOffset({
      x: panDragRef.current.ox + (e.clientX - panDragRef.current.x),
      y: panDragRef.current.oy + (e.clientY - panDragRef.current.y),
    });
  };
  const handleCanvasUp = () => { panDragRef.current = null; };

  const handleMinimapClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = ((e.clientX - rect.left) / rect.width) * world.width;
    const wy = ((e.clientY - rect.top) / rect.height) * world.height;
    let closest = world.boards[0];
    let minD = Infinity;
    for (const b of world.boards) {
      const d = Math.hypot(b.x - wx, b.y - wy);
      if (d < minD) { minD = d; closest = b; }
    }
    const finalDist = Math.hypot(world.finalPortal.x - wx, world.finalPortal.y - wy);
    if (finalDist < minD) {
      jumpToNodeId(FINAL_NODE_ID);
    } else if (closest) {
      warpToBoard(closest);
    }
  };

  const nearVis = nearbyBoard ? NODE_MAP_VISUALS[nearbyBoard.nodeId] : undefined;
  const nearMobMeta = nearbyMob ? chapterPack?.nodeBosses[nearbyMob.nodeId] : undefined;
  const vnMessage = onFinalPortal
    ? `👑 ${world.finalPortal.title}! 지금 바로 Space로 ${chapterNumber}장 종합 OX 결전에 도전할 수 있어!`
    : nearbyMob
      ? `${nearMobMeta?.avatarEmoji ?? '👾'} '${nearMobMeta?.name ?? nearbyMob.node.title.replace(/\\/g, '')}'(이)가 돌아다니고 있어! Space로 알아보거나 처치해 봐!`
      : nearbyBoard
        ? `${nearVis?.emoji ?? '📌'} [${nearbyBoard.orderNum}. ${nearbyBoard.node.title.replace(/\\/g, '')}] ${nearbyBoard.macroRole}`
        : `잘 정리된 개념의 길을 따라 걸어 다니며 돌아다니는 몹을 만나고, 공부를 마쳐 전리품을 하나씩 모아 봐!`;

  const collectedFieldCount = world.pickups.filter((pk) => fieldSet.has(pk.id)).length;
  const finalBossImg = CHAPTER_FINAL_IMAGE[String(chapterNumber)];
  const finalBossEmoji = CHAPTER_FINAL_EMOJI[String(chapterNumber)] ?? '👑';

  const activeStudy = studyBoard
    ? {
        board: studyBoard.board,
        node: studyBoard.board.node,
        stepIdx: studyBoard.stepIdx,
        totalSteps: Math.max(1, stepCount(studyBoard.board.node)),
        currentTalk: (studyBoard.board.node.stepTalks ?? [])[studyBoard.stepIdx] ?? studyBoard.board.node.title,
        nodePickups: pickupsByNode.get(studyBoard.board.nodeId) ?? [],
        unlocked: isNodeUnlocked(studyBoard.board.nodeId),
        cleanTitle: studyBoard.board.node.title.replace(/\\/g, ''),
      }
    : null;

  return (
    <div className="mm-fullscreen" role="dialog" aria-modal="true" aria-label={`${chapterNumber}장 개념 탐험 맵`}>
      <header className="mm-hud">
        <div className="mm-hud-left">
          {chapters && chapters.length > 1 && onSwitchChapter ? (
            <select
              className="mm-ch-select"
              aria-label="챕터 전환"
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

          <span className="mm-live-pill" title="함께 탐험 중인 학우">
            <span className="mm-live-dot" aria-hidden />
            <Users size={12} aria-hidden /> {peers.length + 1}명 탐험 중
          </span>

          <select
            className="mm-warp-select"
            aria-label="개념 위치 빠른 이동"
            value={studyBoard?.board.nodeId ?? nearbyBoard?.nodeId ?? ''}
            onChange={(e) => {
              if (!e.target.value) return;
              jumpToNodeId(e.target.value, false);
            }}
          >
            <option value="">🗺️ 빠른 이동 ({world.boards.filter((b) => clearedSet.has(`node:${b.nodeId}`)).length}/{world.boards.length})</option>
            {world.boards.map((b) => (
              <option key={b.nodeId} value={b.nodeId}>
                {clearedSet.has(`node:${b.nodeId}`) ? '✔ ' : '• '}
                {b.orderNum}. {b.node.title.replace(/\\/g, '')}
              </option>
            ))}
            <option value={FINAL_NODE_ID}>👑 {world.finalPortal.title}</option>
          </select>

          <button type="button" className="mm-overview-btn" onClick={() => setShowBigPicture(true)}>
            <Compass size={14} aria-hidden /> 1페이지 큰 그림
          </button>
        </div>

        <div className="mm-hud-right">
          <span className="mm-field-pill" title="공부를 마쳐 획득한 개념 요소">
            ✨ {collectedFieldCount}/{world.pickups.length}
          </span>
          <button
            type="button"
            className={`mm-rank-pill${showRankBoard ? ' is-on' : ''}`}
            onClick={() => setShowRankBoard((v) => !v)}
            title="실시간 랭킹 열기/닫기"
          >
            <Trophy size={13} aria-hidden /> {leaderboard.myRank}위 · {leaderboard.myXp.toLocaleString()} XP
          </button>
          <button
            type="button"
            className={`mm-zoom-btn${fitOverview ? ' is-on' : ''}`}
            onClick={() => {
              setFitOverview((v) => !v);
              setPanOffset({ x: 0, y: 0 });
            }}
          >
            {fitOverview ? <><ZoomIn size={14} aria-hidden /> 가까이</> : <><ZoomOut size={14} aria-hidden /> 전체 도식</>}
          </button>
          <button type="button" className="mm-inv-btn" onClick={() => setShowInventory(true)}>
            <Backpack size={14} aria-hidden /> 도감 {inventoryItems.filter((it) => lootSet.has(it.loot.id)).length}/{inventoryItems.length}
          </button>
          <button type="button" className="fb-close" onClick={onClose} aria-label="탐험 맵 닫기">
            <X size={17} aria-hidden />
          </button>
        </div>
      </header>

      <div className={`mm-main-stage${studyBoard ? ' has-study' : ''}`}>
        <section
          className="mm-viewport is-topdown"
          ref={viewportRef}
          aria-label="유기적 비대칭 개념 탐험 필드"
          onPointerDown={handleCanvasDown}
          onPointerMove={handleCanvasMove}
          onPointerUp={handleCanvasUp}
          onPointerCancel={handleCanvasUp}
        >
          <div
            className="mm-world"
            style={{
              width: world.width,
              height: world.height,
              transform: worldTransform,
              transformOrigin: '0 0',
            }}
          >
            {/* SVG 계층: 점선 테두리 박스 없이 은은한 방사형 지형 빛무리 + 배경 도식 + 방향 통로 */}
            <svg className="mm-diagram-svg" viewBox={`0 0 ${world.width} ${world.height}`} aria-hidden>
              <defs>
                {world.regions.map((reg) => {
                  const pal = REGION_PALETTE[reg.tone];
                  return (
                    <radialGradient key={`grad-${reg.id}`} id={`grad-${reg.id}`} cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor={pal.glow} />
                      <stop offset="100%" stopColor="rgba(7, 12, 24, 0)" />
                    </radialGradient>
                  );
                })}
              </defs>

              {/* 1. 경계선 없는 부드러운 지형 빛무리 + 구역 랜드마크 제목 + 큰 그림 배경 모티프 */}
              {world.regions.map((reg) => {
                const pal = REGION_PALETTE[reg.tone];
                return (
                  <g key={reg.id}>
                    <ellipse
                      cx={reg.x + reg.w / 2}
                      cy={reg.y + reg.h / 2}
                      rx={reg.w * 0.56}
                      ry={reg.h * 0.58}
                      fill={`url(#grad-${reg.id})`}
                    />
                    <RegionMotifSvg region={reg} />
                    <text x={reg.x + 22} y={reg.y + 34} fill={pal.text} fontSize={18} fontWeight={900} opacity={0.9}>
                      {reg.title}
                    </text>
                    <text x={reg.x + 22} y={reg.y + 56} fill="rgba(226, 232, 240, 0.58)" fontSize={12} fontWeight={600}>
                      {reg.subtitle}
                    </text>
                  </g>
                );
              })}

              {/* 2. 인과·대비·분기·줌인 연결 통로 */}
              {world.edges.map((e) => {
                const st = EDGE_COLOR[e.kind];
                const d = pointsToSvgPath(e.points);
                const isLit = !studyContext || studyContext.connectedEdgeIds.has(e.id);
                const opacity = isLit ? 1 : 0.2;
                return (
                  <g key={e.id} opacity={opacity}>
                    <path
                      d={d}
                      fill="none"
                      stroke={st.road}
                      strokeWidth={e.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={st.line}
                      strokeWidth={e.kind === 'zoom' ? 3.8 : 2.5}
                      strokeDasharray={e.kind === 'compare' ? '6 6' : e.kind === 'zoom' ? '10 6' : 'none'}
                      strokeOpacity={isLit && studyContext ? 0.95 : 0.62}
                      strokeLinecap="round"
                    />
                    <g transform={arrowHeadTransform(e.points, false)}>
                      <polygon points="0,0 -13,-6.5 -10,0 -13,6.5" fill={st.line} />
                    </g>
                    {e.kind === 'compare' && (
                      <g transform={arrowHeadTransform(e.points, true)}>
                        <polygon points="0,0 -13,-6.5 -10,0 -13,6.5" fill={st.line} />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* 3. 개념 자리 은은한 바닥 스포트라이트 */}
              {world.pads.map((pad) => {
                const pal = REGION_PALETTE[pad.tone];
                return (
                  <circle
                    key={pad.id}
                    cx={pad.x}
                    cy={pad.y}
                    r={pad.r}
                    fill={pad.kind === 'final' ? 'rgba(250, 204, 21, 0.11)' : pal.glow}
                    opacity={pad.kind === 'final' ? 1 : 0.45}
                  />
                );
              })}
            </svg>

            {/* 바닥 관계 라벨 */}
            {world.edges.map((e) => {
              const st = EDGE_COLOR[e.kind];
              const isLit = !studyContext || studyContext.connectedEdgeIds.has(e.id);
              return (
                <div
                  key={`elbl-${e.id}`}
                  className={`mm-edge-label kind-${e.kind}${isLit && studyContext ? ' is-hot' : ''}${!isLit ? ' is-dim' : ''}`}
                  style={{ left: e.labelX, top: e.labelY, '--edge-ink': st.badge } as CSSProperties}
                >
                  <span className="mm-edge-sym" aria-hidden>{st.sym}</span>
                  <span>{e.label}</span>
                </div>
              );
            })}

            {/* 개념 수집품 (공부 완료 전에는 봉인된 실루엣, 공부 완료/몹 처치 후 반짝이며 획득 가능!) */}
            {world.pickups.map((pk) => {
              const unlocked = isNodeUnlocked(pk.nodeId);
              const got = fieldSet.has(pk.id);
              const dim = !!studyContext && !studyContext.connectedNodeIds.has(pk.nodeId);
              return (
                <button
                  key={pk.id}
                  type="button"
                  className={`mm-pickup${got ? ' is-got' : unlocked ? ' is-ready' : ' is-sealed'}${dim ? ' is-dim' : ''}`}
                  style={{ left: pk.x, top: pk.y }}
                  onClick={() => handlePickupClick(pk)}
                  title={unlocked ? `${pk.name} — 눌러서 획득` : `‘${pk.nodeTitle}’ 공부를 마치면 획득할 수 있어요`}
                  aria-label={unlocked ? `${pk.name} 획득하기` : `${pk.name} (공부 완료 후 해금)`}
                >
                  {unlocked && !got && <span className="mm-pickup-glow" aria-hidden />}
                  <span className="mm-pickup-emoji" aria-hidden>{pk.emoji}</span>
                  <span className="mm-pickup-name">{unlocked ? pk.name : '· · ·'}</span>
                </button>
              );
            })}

            {/* 개념 오브젝트 + 구역 주위를 돌아다니는 개념 몹 (🔍 알아보기 / ⚔️ 처치하기) */}
            {world.boards.map((b) => {
              const vis = NODE_MAP_VISUALS[b.nodeId];
              const mob = chapterPack?.nodeBosses[b.nodeId];
              const isStudied = studiedSet.has(b.nodeId);
              const isCleared = clearedSet.has(`node:${b.nodeId}`);
              const isSelected = studyBoard?.board.nodeId === b.nodeId;
              const isDim = !!studyContext && !studyContext.connectedNodeIds.has(b.nodeId);
              const cleanTitle = b.node.title.replace(/\\/g, '');
              const nodePickups = pickupsByNode.get(b.nodeId) ?? [];
              const nodeGot = nodePickups.filter((p) => fieldSet.has(p.id)).length;
              const [mx, my] = mobPositions.get(b.nodeId) ?? [b.portalX, b.portalY];
              const mobMenuOpen = selectedMobId === b.nodeId;

              return (
                <div key={b.nodeId} className={isDim ? 'mm-node-group is-dim' : 'mm-node-group'}>
                  <button
                    type="button"
                    className={`mm-prop-node${isStudied ? ' is-studied' : ''}${isSelected ? ' is-selected' : ''}${nearbyBoard?.nodeId === b.nodeId ? ' is-near' : ''}${b.node.out ? ' is-omitted' : ''}`}
                    style={{ left: b.x, top: b.y }}
                    onClick={() => openBoard(b)}
                    title={`${cleanTitle} — ${b.macroRole}`}
                  >
                    <span className="mm-prop-order">{b.orderNum}</span>
                    {vis?.imageUrl ? (
                      <img src={vis.imageUrl} alt={cleanTitle} className="mm-prop-art" />
                    ) : (
                      <span className="mm-prop-emoji" aria-hidden>{vis?.emoji ?? '📌'}</span>
                    )}
                    <span className="mm-prop-title">{cleanTitle}</span>
                    {b.node.out && <span className="mm-prop-out">{b.node.out}</span>}
                    {nodePickups.length > 0 && isNodeUnlocked(b.nodeId) && (
                      <span className={`mm-prop-pip${nodeGot === nodePickups.length ? ' is-full' : ''}`}>
                        ✨ {nodeGot}/{nodePickups.length}
                      </span>
                    )}
                  </button>

                  {/* 개념 관련 돌아다니는 몹 (누끼 플로팅 — 클릭/Space로 알아보기 또는 처치하기!) */}
                  <div className={`mm-mob-wrap${mobMenuOpen ? ' is-active' : ''}`} style={{ left: mx, top: my }}>
                    {mobMenuOpen && (
                      <div className="mm-mob-actions" role="group" aria-label={`${mob?.name ?? cleanTitle} 행동 선택`}>
                        <button type="button" className="mm-mob-act is-study" onClick={() => openBoard(b)}>
                          <BookOpen size={12} aria-hidden /> 알아보기
                        </button>
                        <button type="button" className="mm-mob-act is-fight" onClick={() => enterNodeBattle(b)}>
                          <Swords size={12} aria-hidden /> 처치하기
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      className={`mm-roam-mob${isCleared ? ' is-tamed' : ''}${nearbyMob?.nodeId === b.nodeId ? ' is-near' : ''}`}
                      onClick={() => setSelectedMobId(mobMenuOpen ? null : b.nodeId)}
                      aria-label={`${mob?.name ?? cleanTitle} — 알아보기 또는 처치하기`}
                      title={`${mob?.name ?? cleanTitle} (${mob?.subtitle ?? cleanTitle})`}
                    >
                      <span className="mm-mob-aura" style={{ '--mob-color': mob?.themeColor ?? '#60a5fa' } as CSSProperties} aria-hidden />
                      {mob?.avatarUrl && mob.avatarUrl !== vis?.imageUrl ? (
                        <img src={mob.avatarUrl} alt={mob.name} className="mm-mob-img" />
                      ) : (
                        <span className="mm-mob-emoji" aria-hidden>{mob?.avatarEmoji ?? '👾'}</span>
                      )}
                      <span className="mm-mob-name">
                        {isCleared && <Check size={10} aria-hidden />} {mob?.name ?? cleanTitle}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}

            {/* 챕터 종합 결전 랜드마크 (테두리 없는 누끼 아트 · 처음부터 열려 있음) */}
            <button
              type="button"
              className={`mm-td-portal is-final is-open${clearedSet.has(`chapter:${chapterNumber}`) ? ' is-cleared' : ''}`}
              style={{ left: world.finalPortal.x, top: world.finalPortal.y }}
              onClick={enterFinalBattle}
              aria-label={`${world.finalPortal.title} 도전하기`}
            >
              <span className="mm-final-aura" aria-hidden />
              {finalBossImg ? (
                <img src={finalBossImg} alt={world.finalPortal.title} className="mm-final-art" />
              ) : (
                <span className="mm-final-emoji" aria-hidden>{finalBossEmoji}</span>
              )}
              <span className="mm-final-label">
                <Crown size={12} aria-hidden /> {world.finalPortal.title}
              </span>
            </button>

            {/* 다같이 탐험 중인 동접 학우 아바타 */}
            {peers.map((peer) => (
              <div
                key={peer.id}
                className="mm-peer"
                style={{ left: peer.x, top: peer.y, '--peer-color': peer.color } as CSSProperties}
                aria-hidden
              >
                <span className="mm-peer-bubble">{peer.statusText}</span>
                <span className="mm-peer-avatar">{peer.avatar}</span>
                <span className="mm-peer-name">{peer.name}</span>
              </div>
            ))}

            {/* 내 치탁 + 머리 위 [Space] 상호작용 안내 */}
            <div
              className={`mm-td-chitak${renderPos.facing === 'left' ? ' is-left' : ''}${renderPos.walking ? ' is-walk' : ''}`}
              style={{ left: renderPos.x, top: renderPos.y }}
            >
              {!studyBoard && (onFinalPortal || nearbyMob || nearbyBoard) && (
                <div className="mm-key-prompt">
                  <kbd>Space</kbd>
                  <span>{onFinalPortal ? '결전' : nearbyMob ? (selectedMobId === nearbyMob.nodeId ? '처치하기' : '만나기') : '보기'}</span>
                </div>
              )}
              <img src="/pets/chitak.webp" alt="치탁" width={50} height={50} />
              <span className="mm-me-tag">{nickname}</span>
            </div>
          </div>

          {/* 우측 상단 실시간 랭킹 위젯 */}
          {showRankBoard && !studyBoard && (
            <aside className="mm-rank-widget" aria-label="실시간 챕터 랭킹">
              <div className="mm-rank-head">
                <span><Trophy size={12} aria-hidden /> {chapterNumber}장 랭킹</span>
                <button type="button" className="mm-rank-nick-btn" onClick={() => setEditingNick((v) => !v)}>
                  {editingNick ? '완료' : '닉네임'}
                </button>
              </div>
              {editingNick && (
                <form
                  className="mm-nick-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setNickname(saveExplorerNickname(nickname));
                    setEditingNick(false);
                  }}
                >
                  <input
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={12}
                    placeholder="탐험가 닉네임"
                    aria-label="내 탐험가 닉네임"
                  />
                  <button type="submit">저장</button>
                </form>
              )}
              <ol className="mm-rank-ol">
                {leaderboard.entries.slice(0, 5).map((entry, idx) => (
                  <li key={entry.id} className={entry.isMe ? 'is-me' : undefined}>
                    <span className="mm-r-no">{idx + 1}</span>
                    <span className="mm-r-av" aria-hidden>{entry.avatar}</span>
                    <span className="mm-r-nm">{entry.name}</span>
                    <span className="mm-r-xp">{entry.xp.toLocaleString()}</span>
                  </li>
                ))}
              </ol>
            </aside>
          )}

          {/* 실시간 클릭 점프 미니맵 */}
          <button
            type="button"
            className={`mm-minimap${showRankBoard && !studyBoard ? ' has-rank-above' : ''}`}
            onClick={handleMinimapClick}
            aria-label="실시간 미니맵 — 클릭하면 해당 구역으로 이동"
            title="클릭하면 해당 구역으로 이동"
          >
            <svg viewBox={`0 0 ${world.width} ${world.height}`} preserveAspectRatio="xMidYMid meet">
              {world.edges.map((e) => (
                <path key={e.id} d={pointsToSvgPath(e.points)} fill="none" stroke={EDGE_COLOR[e.kind].line} strokeWidth={22} strokeOpacity={0.55} />
              ))}
              {world.boards.map((b) => (
                <circle
                  key={b.nodeId}
                  cx={b.x}
                  cy={b.y}
                  r={46}
                  fill={studyBoard?.board.nodeId === b.nodeId ? '#facc15' : clearedSet.has(`node:${b.nodeId}`) ? '#4ade80' : studiedSet.has(b.nodeId) ? '#38bdf8' : '#94a3b8'}
                />
              ))}
              <circle cx={world.finalPortal.x} cy={world.finalPortal.y} r={62} fill="#facc15" />
              {peers.map((p) => (
                <circle key={p.id} cx={p.x} cy={p.y} r={34} fill={p.color} fillOpacity={0.85} />
              ))}
              <circle cx={renderPos.x} cy={renderPos.y} r={58} fill="#ffffff" stroke="#facc15" strokeWidth={24} />
            </svg>
          </button>

          {studyBoard && (
            <div className="mm-split-map-pill">
              <span>📍 큰 그림 속 위치 · 연결 개념 강조</span>
              <button
                type="button"
                onClick={() => { setFitOverview((v) => !v); setPanOffset({ x: 0, y: 0 }); }}
              >
                {fitOverview ? '가까이' : '전체 도식'}
              </button>
            </div>
          )}

          {rankUpBanner && (
            <div className="mm-rankup-toast" role="status">{rankUpBanner}</div>
          )}

          {/* 공부 전 잠긴 전리품 클릭 시 안내 */}
          {lockedHint && (
            <div className="mm-pickup-toast is-locked-hint" role="status">
              <Lock size={18} aria-hidden style={{ color: '#fde047', flexShrink: 0, marginTop: 2 }} />
              <div className="mm-pickup-toast-body">
                <div className="mm-pickup-toast-top">
                  <strong>공부를 마치면 획득할 수 있어요!</strong>
                </div>
                <p>‘{lockedHint.nodeTitle}’ 개념을 끝까지 알아보거나 개념 몹을 처치하면 이 전리품이 해금됩니다.</p>
              </div>
              <button
                type="button"
                className="mm-toast-go"
                onClick={() => {
                  const nid = lockedHint.nodeId;
                  setLockedHint(null);
                  jumpToNodeId(nid, true);
                }}
              >
                알아보기 →
              </button>
            </div>
          )}

          {/* 해금 후 획득한 개념 수집품의 시험 범위 설명 토스트 */}
          {pickupToast && (
            <div className="mm-pickup-toast" role="status">
              <span className="mm-pickup-toast-emoji" aria-hidden>{pickupToast.emoji}</span>
              <div className="mm-pickup-toast-body">
                <div className="mm-pickup-toast-top">
                  <strong>{pickupToast.name}</strong>
                  <span className="mm-pickup-xp">+{pickupToast.xp} XP</span>
                  <span className="mm-pickup-src">{pickupToast.nodeTitle}</span>
                </div>
                <p>{pickupToast.hint}</p>
                {pickupToast.trap && <small>⚠ {pickupToast.trap}</small>}
              </div>
              <button type="button" className="mm-toast-x" onClick={() => setPickupToast(null)} aria-label="알림 닫기">
                <X size={14} />
              </button>
            </div>
          )}

          {!studyBoard && (
            <div className="mm-mobile-controls">
              <div
                ref={joyBaseRef}
                className="mm-joystick-base"
                onPointerDown={handleJoyDown}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyUp}
                onPointerCancel={handleJoyUp}
                aria-label="이동 조이스틱"
              >
                <div className="mm-joystick-knob" style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }} />
              </div>
              <button type="button" className="mm-mobile-action" onClick={triggerInteract}>
                <Zap size={20} aria-hidden />
                <span>{onFinalPortal ? '결전' : nearbyMob ? '만나기' : nearbyBoard ? '보기' : '확인'}</span>
              </button>
            </div>
          )}
        </section>

        {/* 오른쪽 분할 학습 패널: 큰 그림 위치 + 축약 없는 원본 FocusCard + 공부 완료 시 전리품 해금 */}
        {activeStudy && (
          <aside className="mm-study-drawer" aria-label={`${activeStudy.cleanTitle} 개념 학습`}>
            <header className="mm-study-head">
              <div className="mm-study-head-meta">
                <span className="mm-board-unit">{activeStudy.board.orderNum}번 · {activeStudy.board.unitLabel}</span>
                <h3>{activeStudy.cleanTitle}</h3>
              </div>
              <button type="button" className="fb-close" onClick={() => setStudyBoard(null)} aria-label="개념 패널 닫기">
                <X size={17} />
              </button>
            </header>

            {/* 큰 그림 속 위치 & 연결 개념 점프 */}
            <section className="mm-ctx-card" aria-label="큰 그림 속 위치">
              <div className="mm-ctx-region">{activeStudy.board.regionTitle}</div>
              <p className="mm-ctx-role">{activeStudy.board.macroRole}</p>
              {studyContext && (studyContext.incoming.length > 0 || studyContext.outgoing.length > 0) && (
                <div className="mm-ctx-links">
                  {studyContext.incoming.map((link) => (
                    <button
                      key={link.edgeId}
                      type="button"
                      className="mm-ctx-chip is-in"
                      onClick={() => jumpToNodeId(link.targetId, true)}
                    >
                      <ArrowLeft size={12} aria-hidden />
                      <span>{link.targetOrderNum ? `${link.targetOrderNum}. ` : ''}{link.targetTitle}</span>
                      <em>({link.label})</em>
                    </button>
                  ))}
                  {studyContext.outgoing.map((link) => (
                    <button
                      key={link.edgeId}
                      type="button"
                      className={`mm-ctx-chip${link.direction === 'both' ? ' is-both' : link.isFinal ? ' is-final' : ' is-out'}`}
                      onClick={() => {
                        if (link.isFinal) {
                          setStudyBoard(null);
                          enterFinalBattle();
                        } else {
                          jumpToNodeId(link.targetId, true);
                        }
                      }}
                    >
                      <span>{link.direction === 'both' ? '↔ ' : '→ '}{link.targetOrderNum ? `${link.targetOrderNum}. ` : ''}{link.targetTitle}</span>
                      <em>({link.label})</em>
                      <ArrowRight size={12} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 공부 완료 전엔 잠김 → 공부를 마치면 전리품이 해금되어 획득 가능 */}
            {activeStudy.nodePickups.length > 0 && (
              <div className="mm-node-collectibles">
                <span className="mm-nc-label">
                  {activeStudy.unlocked ? '✨ 전리품 해금 완료! 눌러서 획득하세요' : '🔒 끝까지 공부하면 전리품이 해금됩니다'}
                </span>
                <div className="mm-nc-row">
                  {activeStudy.nodePickups.map((pk) => {
                    const got = fieldSet.has(pk.id);
                    return (
                      <button
                        key={pk.id}
                        type="button"
                        className={`mm-nc-chip${got ? ' is-got' : activeStudy.unlocked ? ' is-ready' : ' is-sealed'}`}
                        onClick={() => handlePickupClick(pk)}
                      >
                        <span aria-hidden>{activeStudy.unlocked ? pk.emoji : '🔒'}</span>
                        <span>{activeStudy.unlocked ? pk.name : '미해금'}</span>
                        {got && <Check size={11} aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 축약 0% 원본 FocusCard */}
            <div className="mm-board-card-scroll">
              <FocusCard
                node={activeStudy.node}
                urls={urls}
                myTraps=""
                current={false}
                count={0}
                o={0}
                peek={0}
                x={0}
                onOpen={() => {}}
                step={activeStudy.stepIdx}
                onStep={(_id, idx) => setStudyStep(idx)}
              />
            </div>

            {/* 치탁 단계별 설명 + 공부 완료/전리품 해금 + OX 대결 */}
            <div className="mm-board-chitak-box">
              <div className="mm-board-step-dots">
                <span>⚡ 치탁 설명 {activeStudy.stepIdx + 1} / {activeStudy.totalSteps}</span>
                <span>{activeStudy.unlocked ? '✔ 학습 완료 · 전리품 해금됨' : '마지막까지 보면 전리품 해금'}</span>
              </div>
              <div className="mm-board-talk"><FocusText text={activeStudy.currentTalk} /></div>
              {activeStudy.stepIdx === activeStudy.totalSteps - 1 && activeStudy.node.next && (
                <p className="mm-board-bridge">다음 흐름: {activeStudy.node.next}</p>
              )}
              <div className="mm-board-nav">
                <button
                  type="button"
                  className="fb-ghost-btn"
                  disabled={activeStudy.stepIdx <= 0}
                  onClick={() => setStudyStep(activeStudy.stepIdx - 1)}
                >
                  ← 이전
                </button>
                <div className="mm-board-nav-right">
                  {activeStudy.stepIdx < activeStudy.totalSteps - 1 ? (
                    <button
                      type="button"
                      className="fb-ghost-btn"
                      onClick={() => setStudyStep(activeStudy.stepIdx + 1)}
                    >
                      다음 →
                    </button>
                  ) : !activeStudy.unlocked ? (
                    <button
                      type="button"
                      className="fb-ghost-btn"
                      onClick={() => onStudyNode(activeStudy.board.nodeId)}
                    >
                      <Check size={14} aria-hidden /> 공부 완료
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="fb-primary-btn"
                    onClick={() => {
                      const target = activeStudy.board;
                      setStudyBoard(null);
                      enterNodeBattle(target);
                    }}
                  >
                    <Sparkles size={15} aria-hidden /> OX 대결
                  </button>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      <section className="mm-vn-bar">
        <div className="mm-vn-top">
          <img src="/pets/chitak.webp" alt="치탁" width={40} height={40} className="mm-vn-avatar" />
          <p className="mm-vn-text">{vnMessage}</p>
        </div>
        <button type="button" className="mm-action-btn mm-pc-action" onClick={triggerInteract}>
          <Zap size={15} aria-hidden /> {onFinalPortal ? '종합 결전' : nearbyMob ? '몹 만나기' : nearbyBoard ? '개념 보기' : '확인'}
        </button>
      </section>

      {activeBattle && (
        <BossBattleView
          key={activeBattle.battleKey}
          config={activeBattle}
          onVictory={handleBattleVictoryWrapped}
          onClose={() => setActiveBattle(null)}
        />
      )}

      {showInventory && (
        <InventoryModal
          title={`${chapterNumber}장`}
          items={inventoryItems}
          collectedIds={lootSet}
          fieldPickups={world.pickups}
          collectedFieldIds={fieldSet}
          leaderboard={leaderboard.entries}
          onJumpNode={(nid) => jumpToNodeId(nid, false)}
          onClose={() => setShowInventory(false)}
        />
      )}

      {showBigPicture && (
        <ChapterOverviewModal
          world={world}
          studiedSet={studiedSet}
          clearedSet={clearedSet}
          onJumpNode={(nid) => jumpToNodeId(nid, true)}
          onClose={() => setShowBigPicture(false)}
        />
      )}
    </div>
  );
}
