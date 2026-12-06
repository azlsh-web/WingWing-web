/**
 * 다같이 탐험하는 동접 학우 아바타 & 실시간 챕터 경쟁 랭킹 엔진.
 * - 실제 맵의 보행 통로(world.edges)를 따라 학우들이 돌아다니며 개념 수집·보스 콤보 말풍선을 띄운다.
 * - 내 점수(XP)는 실제 개념 학습·개념 요소 수집·소보스/최상위 보스 격파·최고 콤보로 계산되어 순위가 즉시 갱신된다.
 */
import type { TopDownWorld } from './mapLayout';
import type { BattleProgress } from './storage';

const NICK_STORAGE_KEY = 'wingwing:focus-maple:nickname:v1';

export interface PeerExplorer {
  id: string;
  name: string;
  avatar: string;
  color: string;
  baseXp: number;
  maxCombo: number;
  collectedRatio: number;
  routeNodeIds: string[];
  x: number;
  y: number;
  statusText: string;
  stepIdx: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  avatar: string;
  xp: number;
  maxCombo: number;
  collectedCount: number;
  totalCollectibles: number;
  isMe: boolean;
}

const PEER_SEEDS = [
  { id: 'peer-1', name: '지민', avatar: '🦊', color: '#fb923c', xpFactor: 0.72, combo: 9 },
  { id: 'peer-2', name: '현우', avatar: '🐱', color: '#38bdf8', xpFactor: 0.56, combo: 7 },
  { id: 'peer-3', name: '서연', avatar: '🐰', color: '#f472b6', xpFactor: 0.41, combo: 6 },
  { id: 'peer-4', name: '민재', avatar: '🐻', color: '#4ade80', xpFactor: 0.28, combo: 4 },
  { id: 'peer-5', name: '유진', avatar: '🦉', color: '#c084fc', xpFactor: 0.16, combo: 3 },
];

export function loadExplorerNickname(): string {
  try {
    return window.localStorage.getItem(NICK_STORAGE_KEY)?.trim() || '나 (치탁)';
  } catch {
    return '나 (치탁)';
  }
}

export function saveExplorerNickname(name: string): string {
  const clean = name.trim().slice(0, 12) || '나 (치탁)';
  try {
    window.localStorage.setItem(NICK_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

function cleanTitle(t: string): string {
  return t.replace(/\\([\\`*_~|<>[\]$=#])/g, '$1').replace(/[*=`]/g, '').trim();
}

/** 챕터 내 내 실제 XP · 최고 콤보 · 수집 수 계산 */
export function computeMyChapterStats(
  world: TopDownWorld,
  progress: BattleProgress,
): { xp: number; maxCombo: number; collectedCount: number; clearedBosses: number } {
  const nodeIds = new Set(world.boards.map((b) => b.nodeId));
  const pickupIds = new Set(world.pickups.map((p) => p.id));

  let studied = 0;
  for (const id of progress.studiedNodeIds) if (nodeIds.has(id)) studied++;

  let collectedCount = 0;
  for (const id of progress.collectedFieldIds) if (pickupIds.has(id)) collectedCount++;

  let clearedBosses = 0;
  let maxCombo = 0;
  let bossXp = 0;

  for (const b of world.boards) {
    const key = `node:${b.nodeId}`;
    if (progress.clearedKeys.includes(key)) {
      clearedBosses++;
      const c = progress.bestComboByKey[key] ?? 0;
      maxCombo = Math.max(maxCombo, c);
      bossXp += 120 + c * 15;
    }
  }
  const finalKey = `chapter:${world.chapterNumber}`;
  if (progress.clearedKeys.includes(finalKey)) {
    clearedBosses++;
    const c = progress.bestComboByKey[finalKey] ?? 0;
    maxCombo = Math.max(maxCombo, c);
    bossXp += 400 + c * 25;
  }

  const xp = studied * 30 + collectedCount * 40 + bossXp;
  return { xp, maxCombo, collectedCount, clearedBosses };
}

/** 챕터 맵 위를 실제로 함께 돌아다닐 동접 학우 초기 생성 */
export function createPeerExplorers(world: TopDownWorld): PeerExplorer[] {
  const boards = world.boards;
  if (!boards.length) return [];

  // 챕터 전체 잠재 XP에 비례해 학우별 목표 XP를 산정 (플레이하며 순위 추월하는 재미!)
  const maxPossibleXp = boards.length * (30 + 120 + 120) + 400;

  return PEER_SEEDS.map((seed, idx) => {
    const stride = Math.max(1, Math.floor(boards.length / PEER_SEEDS.length));
    const startIdx = (idx * stride) % boards.length;
    const routeNodeIds: string[] = [];
    for (let k = 0; k < Math.min(6, boards.length); k++) {
      routeNodeIds.push(boards[(startIdx + k) % boards.length]!.nodeId);
    }
    const startBoard = boards[startIdx]!;
    const shortTitle = cleanTitle(startBoard.node.title).slice(0, 10);
    return {
      id: seed.id,
      name: seed.name,
      avatar: seed.avatar,
      color: seed.color,
      baseXp: Math.round((maxPossibleXp * seed.xpFactor) / 10) * 10,
      maxCombo: seed.combo,
      collectedRatio: seed.xpFactor,
      routeNodeIds,
      x: startBoard.x + (idx % 2 === 0 ? -36 : 36),
      y: startBoard.y + 34,
      statusText: `${shortTitle} 탐험 중`,
      stepIdx: 0,
    };
  });
}

const BUBBLE_ACTIONS = [
  (t: string) => `${t} 수집 +40 XP`,
  (t: string) => `${t} 보스 도전 ⚡`,
  (t: string) => `${t} 함정 체크!`,
  (t: string) => `${t} OX 클리어!`,
];

/** 주기적으로 학우들을 다음 개념 노드로 이동시키고 생동감 있는 활동 말풍선 갱신 */
export function stepPeerExplorers(
  peers: PeerExplorer[],
  world: TopDownWorld,
  tickCount: number,
): PeerExplorer[] {
  const byId = new Map(world.boards.map((b) => [b.nodeId, b]));
  return peers.map((peer, idx) => {
    // 학우마다 엇박자로 이동해 자연스럽게 보이게 함
    if ((tickCount + idx) % 2 !== 0) return peer;
    const nextStep = (peer.stepIdx + 1) % Math.max(1, peer.routeNodeIds.length);
    const targetId = peer.routeNodeIds[nextStep];
    const target = targetId ? byId.get(targetId) : world.boards[0];
    if (!target) return peer;
    const offsetX = ((tickCount + idx * 3) % 3 - 1) * 32;
    const offsetY = ((tickCount + idx) % 2 === 0 ? 34 : -28);
    const shortTitle = cleanTitle(target.node.title).slice(0, 9);
    const msgFn = BUBBLE_ACTIONS[(tickCount + idx) % BUBBLE_ACTIONS.length]!;
    return {
      ...peer,
      stepIdx: nextStep,
      x: target.x + offsetX,
      y: target.y + offsetY,
      statusText: msgFn(shortTitle),
    };
  });
}

/** 실시간 챕터 경쟁 리더보드 정렬 */
export function buildLeaderboard(
  world: TopDownWorld,
  progress: BattleProgress,
  peers: PeerExplorer[],
  myNickname: string,
): { entries: LeaderboardEntry[]; myRank: number; myXp: number; myMaxCombo: number; myCollected: number } {
  const mine = computeMyChapterStats(world, progress);
  const totalCollectibles = world.pickups.length;

  const entries: LeaderboardEntry[] = [
    ...peers.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      xp: p.baseXp,
      maxCombo: p.maxCombo,
      collectedCount: Math.round(totalCollectibles * p.collectedRatio),
      totalCollectibles,
      isMe: false,
    })),
    {
      id: 'me',
      name: myNickname,
      avatar: '⚡',
      xp: mine.xp,
      maxCombo: mine.maxCombo,
      collectedCount: mine.collectedCount,
      totalCollectibles,
      isMe: true,
    },
  ].sort((a, b) => b.xp - a.xp || b.maxCombo - a.maxCombo || (a.isMe ? -1 : 1));

  const myRank = entries.findIndex((e) => e.isMe) + 1;
  return {
    entries,
    myRank,
    myXp: mine.xp,
    myMaxCombo: mine.maxCombo,
    myCollected: mine.collectedCount,
  };
}
