/**
 * 탐험 맵 진행 기록 — 이 브라우저에만: 읽은 게시판 · 깬 몹/개념/장 · 최고 콤보 · 장마다 마지막 위치.
 * 개념별 기억 단계는 memoryStorage.ts에 따로 두고, 초기화는 여기서 함께 한다.
 * 개념 지도가 바뀌면 이전 위치를 새 배치의 장 입구로 옮긴다.
 */
import { isRecord, storedObject } from '../../../../core';
import { chapterRoutes } from './chapterRoutes';
import { resetDailyLog } from './dailyLog';
import { resetMockLog } from './mockExamLog';
import { resetMemoryBook } from './memoryStorage';
import { resetQuestionHistory } from './questionPicker';

const STORAGE_KEY = 'wingwing:focus-maple:progress:v3';
const MAP_POS_STORAGE_KEY = 'wingwing:focus-maple:pos:v4';
const PREVIOUS_POS_STORAGE_KEYS = ['wingwing:focus-maple:pos:v3', 'wingwing:focus-maple:pos:v2'];

export interface BattleProgress {
  guidedUnitIds: string[];
  studiedNodeIds: string[];
  /** node:<개념 id> · mob:<몹 id> · unit:<단원 id> · chapter:<장 번호> */
  clearedKeys: string[];
  bestComboByKey: Record<string, number>;
}

export interface PlayerMapPosition {
  x: number;
  y: number;
  facing: 'left' | 'right';
}

interface StoredMapState {
  positionsByChapter: Record<string, PlayerMapPosition>;
  lastChapterNumber?: number;
}

const EMPTY: BattleProgress = { guidedUnitIds: [], studiedNodeIds: [], clearedKeys: [], bestComboByKey: {} };
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function loadBattleProgress(): BattleProgress {
  try {
    // 객체인지부터 확인하고, 칸은 하나씩 따져 살릴 것만 살린다 (as로 믿지 않는다)
    const parsed = storedObject(window.localStorage.getItem(STORAGE_KEY));
    if (!parsed) return EMPTY;
    const combo = isRecord(parsed.bestComboByKey) ? parsed.bestComboByKey : {};
    return {
      guidedUnitIds: strings(parsed.guidedUnitIds),
      studiedNodeIds: strings(parsed.studiedNodeIds),
      clearedKeys: strings(parsed.clearedKeys),
      bestComboByKey: Object.fromEntries(Object.entries(combo).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]))),
    };
  } catch {
    return EMPTY;
  }
}

export function resetAdventureProgress(): boolean {
  try {
    const storage = window.localStorage;
    for (const key of [STORAGE_KEY, MAP_POS_STORAGE_KEY, ...PREVIOUS_POS_STORAGE_KEYS, 'wingwing:focus-maple:progress:v2', 'wingwing:focus-maple:pos:v1']) {
      storage.removeItem(key);
    }
    resetMemoryBook();
    resetDailyLog();
    resetMockLog();
    resetQuestionHistory();
    return true;
  } catch {
    return false;
  }
}

function persist(next: BattleProgress): BattleProgress {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 못 해도 이번 판은 그대로 논다
  }
  return next;
}

export function saveNodeStudied(nodeId: string): BattleProgress {
  const prev = loadBattleProgress();
  if (prev.studiedNodeIds.includes(nodeId)) return prev;
  return persist({ ...prev, studiedNodeIds: [...prev.studiedNodeIds, nodeId] });
}

export function saveGuideCompleted(unitId: string): BattleProgress {
  const prev = loadBattleProgress();
  if (prev.guidedUnitIds.includes(unitId)) return prev;
  return persist({ ...prev, guidedUnitIds: [...prev.guidedUnitIds, unitId] });
}

/** 이긴 전투를 남긴다. 몹이면 맡은 개념 키(node:<id>)도 함께 */
export function saveBattleClear(battleKey: string, maxCombo: number, extraClearedKey?: string): BattleProgress {
  const prev = loadBattleProgress();
  const cleared = new Set(prev.clearedKeys);
  cleared.add(battleKey);
  if (extraClearedKey) cleared.add(extraClearedKey);
  return persist({
    ...prev,
    clearedKeys: [...cleared],
    bestComboByKey: { ...prev.bestComboByKey, [battleKey]: Math.max(prev.bestComboByKey[battleKey] ?? 0, maxCombo) },
  });
}

function loadMapState(): StoredMapState {
  try {
    const storage = window.localStorage;
    const current = storage.getItem(MAP_POS_STORAGE_KEY);
    const raw = current ?? PREVIOUS_POS_STORAGE_KEYS.map((key) => storage.getItem(key)).find(Boolean);
    const parsed = storedObject(raw);
    if (!parsed) return { positionsByChapter: {} };
    const positionsByChapter: Record<string, PlayerMapPosition> = {};
    if (isRecord(parsed.positionsByChapter)) {
      for (const [k, v] of Object.entries(parsed.positionsByChapter)) {
        if (!current && chapterRoutes[Number(k)]) continue;
        if (isRecord(v) && typeof v.x === 'number' && Number.isFinite(v.x) && typeof v.y === 'number' && Number.isFinite(v.y)) {
          positionsByChapter[k] = { x: v.x, y: v.y, facing: v.facing === 'left' ? 'left' : 'right' };
        }
      }
    }
    const last = parsed.lastChapterNumber;
    return { positionsByChapter, lastChapterNumber: typeof last === 'number' && Number.isFinite(last) ? last : undefined };
  } catch {
    return { positionsByChapter: {} };
  }
}

function saveMapState(next: StoredMapState): void {
  try {
    window.localStorage.setItem(MAP_POS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 못 하면 다음에 첫 게시판에서 시작한다
  }
}

/** 장마다 마지막 캐릭터 위치 */
export function loadPlayerPosition(chapterNumber: number): PlayerMapPosition | null {
  return loadMapState().positionsByChapter[String(chapterNumber)] ?? null;
}

export function savePlayerPosition(chapterNumber: number, pos: PlayerMapPosition): void {
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
  const prev = loadMapState();
  saveMapState({
    ...prev,
    positionsByChapter: { ...prev.positionsByChapter, [String(chapterNumber)]: { x: Math.round(pos.x), y: Math.round(pos.y), facing: pos.facing === 'left' ? 'left' : 'right' } },
  });
}

/** 마지막으로 놀던 장 번호 — 🎮를 다시 누르면 그 장부터 */
export function loadLastPlayedChapter(): number | null {
  return loadMapState().lastChapterNumber ?? null;
}

export function saveLastPlayedChapter(chapterNumber: number): void {
  saveMapState({ ...loadMapState(), lastChapterNumber: chapterNumber });
}
