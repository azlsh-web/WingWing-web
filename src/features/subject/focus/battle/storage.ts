/** 탑뷰 탐험 맵 학습 완료 게시판 · 보스 격파 · 보스 전리품 · 필드 보물 로컬 저장소 */

const STORAGE_KEY = 'wingwing:focus-maple:progress:v2';

export interface BattleProgress {
  studiedNodeIds: string[];
  clearedKeys: string[];
  collectedLootIds: string[];
  collectedFieldIds: string[];
  bestComboByKey: Record<string, number>;
}

const EMPTY: BattleProgress = {
  studiedNodeIds: [],
  clearedKeys: [],
  collectedLootIds: [],
  collectedFieldIds: [],
  bestComboByKey: {},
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
  if (lootId) lootSet.add(lootId);
  return persist({
    ...prev,
    clearedKeys: [...clearedSet],
    collectedLootIds: [...lootSet],
    bestComboByKey: {
      ...prev.bestComboByKey,
      [battleKey]: Math.max(prev.bestComboByKey[battleKey] ?? 0, maxCombo),
    },
  });
}
