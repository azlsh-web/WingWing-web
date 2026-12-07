/**
 * OX 문항 풀 순환·셔플 추출기.
 * - 모든 개념에 준비된 다수의 O/X 문항을 매 전투·재도전마다 돌려가며 출제해 정답 예측을 방지한다.
 * - 최근 출제한 문항 ID를 키별로 기억해 미출제 문항을 우선 소진한 뒤 새 사이클을 시작한다.
 * - O와 X가 풀에 모두 존재하면 한쪽으로 쏠리지 않도록 균형을 맞추되, 순서는 매번 무작위로 섞는다.
 */
import type { BattleQuestion } from './types';

const HISTORY_STORAGE_KEY = 'wingwing:focus-maple:q-history:v1';

/** 키별 최근 출제 문항 ID 메모리 캐시 (localStorage 미지원 환경에서도 동작) */
const memoryHistory = new Map<string, string[]>();

function loadHistoryMap(): Record<string, string[]> {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
    }
    return out;
  } catch {
    return {};
  }
}

function saveHistoryMap(map: Record<string, string[]>): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getRecentQuestionIds(battleKey: string): string[] {
  const mem = memoryHistory.get(battleKey);
  if (mem) return mem;
  const disk = loadHistoryMap()[battleKey] ?? [];
  memoryHistory.set(battleKey, disk);
  return disk;
}

export function recordAskedQuestionIds(battleKey: string, askedIds: readonly string[], poolSize: number): void {
  const prev = getRecentQuestionIds(battleKey);
  const merged = [...prev.filter((id) => !askedIds.includes(id)), ...askedIds];
  // 풀 전체를 한 바퀴 거의 다 돌았으면 오래된 기록을 비워 자연스럽게 다음 순환을 시작한다
  const keepLimit = Math.max(0, poolSize - 1);
  const trimmed = keepLimit === 0 ? [] : merged.slice(-keepLimit);
  memoryHistory.set(battleKey, trimmed);
  const disk = loadHistoryMap();
  disk[battleKey] = trimmed;
  saveHistoryMap(disk);
}

export function resetQuestionHistory(battleKey?: string): void {
  if (battleKey) {
    memoryHistory.delete(battleKey);
    const disk = loadHistoryMap();
    delete disk[battleKey];
    saveHistoryMap(disk);
    return;
  }
  memoryHistory.clear();
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function shuffleArray<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/** 같은 정답(O 또는 X)이 3번 이상 연속으로 몰리지 않도록 가볍게 완화한다 */
function softenAnswerRuns(items: BattleQuestion[]): BattleQuestion[] {
  const arr = [...items];
  for (let i = 2; i < arr.length; i++) {
    if (arr[i]!.answer === arr[i - 1]!.answer && arr[i]!.answer === arr[i - 2]!.answer) {
      const swapIdx = arr.findIndex((q, idx) => idx > i && q.answer !== arr[i]!.answer);
      if (swapIdx !== -1) {
        const tmp = arr[i]!;
        arr[i] = arr[swapIdx]!;
        arr[swapIdx] = tmp;
      }
    }
  }
  return arr;
}

function conceptKeyOf(question: BattleQuestion): string {
  return question.conceptKey ? `concept:${question.nodeId}:${question.conceptKey}` : `question:${question.id}`;
}

export function countDistinctConcepts(questions: readonly BattleQuestion[]): number {
  return new Set(questions.map(conceptKeyOf)).size;
}

export interface PickRoundOptions {
  battleKey?: string;
  roundSize?: number;
  recentIds?: readonly string[];
  record?: boolean;
  rng?: () => number;
}

/**
 * 후보 문항 풀에서 한 라운드 분량을 순환·균형 추출한다.
 * 1. 최근 안 나온 문항(unseen)을 우선 선택하고, 부족하면 이미 나온 문항에서 보충한다.
 * 2. 여러 세부 개념(conceptKey)이 있으면 개념별로 골고루 돌아가며 뽑는다.
 * 3. O와 X가 모두 존재할 때 한쪽만 나오는 뻔한 라운드를 방지한다.
 */
export function pickRotatedRound(
  pool: readonly BattleQuestion[],
  options: PickRoundOptions = {},
): BattleQuestion[] {
  if (pool.length <= 1) return [...pool];

  const rng = options.rng ?? Math.random;
  const targetSize = Math.max(1, Math.min(pool.length, options.roundSize ?? pool.length));
  const recentList = options.recentIds ?? (options.battleKey ? getRecentQuestionIds(options.battleKey) : []);
  const recentSet = new Set(recentList);

  const unseen = shuffleArray(pool.filter((q) => !recentSet.has(q.id)), rng);
  const seen = shuffleArray(pool.filter((q) => recentSet.has(q.id)), rng);
  const orderedCandidates = [...unseen, ...seen];

  // 세부 개념별로 버킷을 만들어 라운드로빈으로 다양한 개념을 우선 커버한다
  const buckets = new Map<string, BattleQuestion[]>();
  for (const q of orderedCandidates) {
    const key = conceptKeyOf(q);
    const list = buckets.get(key) ?? [];
    list.push(q);
    buckets.set(key, list);
  }
  const bucketKeys = shuffleArray([...buckets.keys()], rng);

  // 목표 O 개수: 풀에 O/X가 둘 다 있고 3문항 이상이면 최소 1/3씩 보장 (2문항 이하는 정답 예측 방지를 위해 자유 추출)
  const hasTrueInPool = pool.some((q) => q.answer === true);
  const hasFalseInPool = pool.some((q) => q.answer === false);
  const needBalance = hasTrueInPool && hasFalseInPool && targetSize >= 3;
  const minEach = needBalance ? Math.max(1, Math.floor(targetSize / 3)) : 0;
  const maxEach = needBalance ? targetSize - minEach : targetSize;

  const picked: BattleQuestion[] = [];
  const pickedIds = new Set<string>();
  let trueCount = 0;
  let falseCount = 0;

  const canTakePolarity = (ans: boolean): boolean => {
    if (!needBalance) return true;
    return ans ? trueCount < maxEach : falseCount < maxEach;
  };

  // 개념마다 한 문항을 먼저 골라 O/X 균형 때문에 빠지는 개념이 없게 한다.
  let progressed = true;
  while (picked.length < targetSize && progressed) {
    progressed = false;
    for (const bk of bucketKeys) {
      if (picked.length >= targetSize) break;
      const list = buckets.get(bk)!;
      const available = (q: BattleQuestion) => !pickedIds.has(q.id);
      const preferred = list.findIndex((q) => available(q) && canTakePolarity(q.answer));
      const idx = preferred >= 0 ? preferred : list.findIndex(available);
      if (idx !== -1) {
        const [chosen] = list.splice(idx, 1);
        if (chosen) {
          picked.push(chosen);
          pickedIds.add(chosen.id);
          if (chosen.answer) trueCount += 1;
          else falseCount += 1;
          progressed = true;
        }
      }
    }
  }

  // 한쪽으로 몰리면 이미 출제한 개념의 반대 정답으로만 교체한다.
  if (needBalance && (trueCount === 0 || falseCount === 0)) {
    const wanted = trueCount === 0;
    for (const candidate of orderedCandidates) {
      if (candidate.answer !== wanted || pickedIds.has(candidate.id)) continue;
      const index = picked.findIndex((q) => conceptKeyOf(q) === conceptKeyOf(candidate));
      if (index < 0) continue;
      picked[index] = candidate;
      break;
    }
  }

  const finalOrder = softenAnswerRuns(shuffleArray(picked, rng));

  if (options.record !== false && options.battleKey) {
    recordAskedQuestionIds(
      options.battleKey,
      finalOrder.map((q) => q.id),
      pool.length,
    );
  }

  return finalOrder;
}
