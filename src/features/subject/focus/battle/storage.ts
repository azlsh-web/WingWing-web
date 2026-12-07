/** 탑뷰 탐험 맵 학습 완료 게시판 · 보스 격파 · 보스 전리품 · 필드 보물 · 마지막 캐릭터 위치 로컬 저장소 */
import { localDate } from '../../../../core';

const STORAGE_KEY = 'wingwing:focus-maple:progress:v2';
const MAP_POS_STORAGE_KEY = 'wingwing:focus-maple:pos:v1';

export interface BattleProgress {
  studiedNodeIds: string[];
  clearedKeys: string[];
  collectedLootIds: string[];
  collectedFieldIds: string[];
  bestComboByKey: Record<string, number>;
  lastLootReview?: Record<string, string>;
}

export interface PlayerMapPosition {
  x: number;
  y: number;
  facing: 'left' | 'right';
}

interface StoredMapState {
  positionsByChapter: Record<string, PlayerMapPosition>;
  lastChapterNumber?: number;
  lastSourceUnitId?: string | null;
}

const EMPTY: BattleProgress = {
  studiedNodeIds: [],
  clearedKeys: [],
  collectedLootIds: [],
  collectedFieldIds: [],
  bestComboByKey: {},
};

const EMPTY_MAP_STATE: StoredMapState = {
  positionsByChapter: {},
};

export function loadBattleProgress(): BattleProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<BattleProgress>;
    return {
      studiedNodeIds: Array.isArray(parsed.studiedNodeIds) ? parsed.studiedNodeIds.filter((x): x is string => typeof x === 'string') : [],
      clearedKeys: Array.isArray(parsed.clearedKeys) ? parsed.clearedKeys.filter((x): x is string => typeof x === 'string') : [],
      collectedLootIds: Array.isArray(parsed.collectedLootIds) ? parsed.collectedLootIds.filter((x): x is string => typeof x === 'string') : [],
      collectedFieldIds: Array.isArray(parsed.collectedFieldIds) ? parsed.collectedFieldIds.filter((x): x is string => typeof x === 'string') : [],
      bestComboByKey: parsed.bestComboByKey && typeof parsed.bestComboByKey === 'object' ? parsed.bestComboByKey : {},
      lastLootReview: parsed.lastLootReview && typeof parsed.lastLootReview === 'object' && !Array.isArray(parsed.lastLootReview)
        ? Object.fromEntries(Object.entries(parsed.lastLootReview).filter(([, day]) => /^\d{4}-\d{2}-\d{2}$/.test(day)))
        : {},
    };
  } catch {
    return EMPTY;
  }
}

function persist(next: BattleProgress): BattleProgress {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function saveNodeStudied(nodeId: string): BattleProgress {
  const prev = loadBattleProgress();
  if (prev.studiedNodeIds.includes(nodeId)) return prev;
  return persist({ ...prev, studiedNodeIds: [...prev.studiedNodeIds, nodeId] });
}

export function saveFieldPickup(pickupId: string): BattleProgress {
  const prev = loadBattleProgress();
  if (prev.collectedFieldIds.includes(pickupId)) return prev;
  return persist({ ...prev, collectedFieldIds: [...prev.collectedFieldIds, pickupId] });
}

export function saveLootReview(lootId: string, day = localDate(new Date())): BattleProgress {
  const prev = loadBattleProgress();
  if (!prev.collectedLootIds.includes(lootId)) return prev;
  return persist({ ...prev, lastLootReview: { ...prev.lastLootReview, [lootId]: day } });
}

export function saveBattleClear(
  battleKey: string,
  maxCombo: number,
  lootId?: string,
  extraClearedKey?: string,
): BattleProgress {
  const prev = loadBattleProgress();
  const clearedSet = new Set(prev.clearedKeys);
  clearedSet.add(battleKey);
  if (extraClearedKey) clearedSet.add(extraClearedKey);
  const lootSet = new Set(prev.collectedLootIds);
  const newlyCollected = lootId !== undefined && !lootSet.has(lootId);
  if (lootId) lootSet.add(lootId);
  return persist({
    ...prev,
    clearedKeys: [...clearedSet],
    collectedLootIds: [...lootSet],
    lastLootReview: newlyCollected ? { ...prev.lastLootReview, [lootId]: localDate(new Date()) } : prev.lastLootReview,
    bestComboByKey: {
      ...prev.bestComboByKey,
      [battleKey]: Math.max(prev.bestComboByKey[battleKey] ?? 0, maxCombo),
    },
  });
}

function loadMapState(): StoredMapState {
  try {
    const raw = window.localStorage.getItem(MAP_POS_STORAGE_KEY);
    if (!raw) return EMPTY_MAP_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredMapState>;
    const positionsByChapter: Record<string, PlayerMapPosition> = {};
    if (parsed.positionsByChapter && typeof parsed.positionsByChapter === 'object') {
      for (const [k, v] of Object.entries(parsed.positionsByChapter)) {
        if (
          v &&
          typeof v === 'object' &&
          typeof v.x === 'number' &&
          Number.isFinite(v.x) &&
          typeof v.y === 'number' &&
          Number.isFinite(v.y)
        ) {
          positionsByChapter[k] = {
            x: v.x,
            y: v.y,
            facing: v.facing === 'left' ? 'left' : 'right',
          };
        }
      }
    }
    return {
      positionsByChapter,
      lastChapterNumber:
        typeof parsed.lastChapterNumber === 'number' && Number.isFinite(parsed.lastChapterNumber)
          ? parsed.lastChapterNumber
          : undefined,
      lastSourceUnitId:
        typeof parsed.lastSourceUnitId === 'string' || parsed.lastSourceUnitId === null
          ? parsed.lastSourceUnitId
          : undefined,
    };
  } catch {
    return EMPTY_MAP_STATE;
  }
}

function saveMapState(next: StoredMapState): void {
  try {
    window.localStorage.setItem(MAP_POS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

/** 챕터별 마지막 캐릭터 위치 조회 */
export function loadPlayerPosition(chapterNumber: number): PlayerMapPosition | null {
  return loadMapState().positionsByChapter[String(chapterNumber)] ?? null;
}

/** 챕터별 마지막 캐릭터 위치 저장 */
export function savePlayerPosition(chapterNumber: number, pos: PlayerMapPosition): void {
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
  const prev = loadMapState();
  saveMapState({
    ...prev,
    positionsByChapter: {
      ...prev.positionsByChapter,
      [String(chapterNumber)]: {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        facing: pos.facing === 'left' ? 'left' : 'right',
      },
    },
  });
}

/** 같은 단원에서 탐험 맵을 다시 열 때 마지막으로 머물던 챕터 번호를 복원한다 */
export function loadLastPlayedChapter(sourceUnitId: string | null): number | null {
  const state = loadMapState();
  if (state.lastChapterNumber === undefined) return null;
  if ((state.lastSourceUnitId ?? null) !== sourceUnitId) return null;
  return state.lastChapterNumber;
}

export function saveLastPlayedChapter(chapterNumber: number, sourceUnitId: string | null): void {
  const prev = loadMapState();
  saveMapState({
    ...prev,
    lastChapterNumber: chapterNumber,
    lastSourceUnitId: sourceUnitId,
  });
}

export function clearPlayerPositions(): void {
  try {
    window.localStorage.removeItem(MAP_POS_STORAGE_KEY);
  } catch {
    // ignore
  }
}
