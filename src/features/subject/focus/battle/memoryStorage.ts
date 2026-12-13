/** 개념별 기억 단계 기록 — 이 브라우저에만 남긴다 (탐험 진행 기록과 같은 자리, 초기화도 함께). */
import { isRecord, storedObject } from '../../../../core';
import { MAX_BOX, MISSED_LIMIT, type ConceptMemory, type MemoryBook } from './memory';

const MEMORY_STORAGE_KEY = 'wingwing:focus-maple:memory:v1';

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
const time = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

/** 칸을 하나씩 따져 살릴 것만 살린다 (손으로 고친 값·옛 값이 화면을 죽이지 않게) */
function readEntry(value: unknown): ConceptMemory | null {
  if (!isRecord(value)) return null;
  const dueAt = time(value.dueAt);
  const lastAt = time(value.lastAt);
  if (dueAt === null || lastAt === null) return null;
  const seen = count(value.seen);
  const sure = Math.min(seen, count(value.sure));
  const right = Math.min(seen, count(value.right));
  const missed = Array.isArray(value.missed) ? value.missed.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(-MISSED_LIMIT) : [];
  const missedAt: Record<string, number> = {};
  if (isRecord(value.missedAt)) {
    for (const id of missed) {
      const at = time(value.missedAt[id]);
      if (at !== null) missedAt[id] = at;
    }
  }
  return {
    box: Math.max(1, Math.min(MAX_BOX, count(value.box) || 1)),
    dueAt,
    lastAt,
    misconception: value.misconception === true,
    seen,
    right,
    sure,
    sureRight: Math.min(sure, right, count(value.sureRight)),
    hints: Math.min(seen, count(value.hints)),
    missed,
    ...(Object.keys(missedAt).length ? { missedAt } : {}),
  };
}

export function loadMemoryBook(): MemoryBook {
  try {
    const parsed = storedObject(window.localStorage.getItem(MEMORY_STORAGE_KEY));
    if (!parsed) return {};
    const book: Record<string, ConceptMemory> = {};
    for (const [nodeId, value] of Object.entries(parsed)) {
      const entry = readEntry(value);
      if (entry) book[nodeId] = entry;
    }
    return book;
  } catch {
    return {};
  }
}

/** 개념 하나의 기억을 고쳐 적는다. 저장을 못 해도 이번 판은 그대로 논다 */
export function saveConceptMemory(nodeId: string, memory: ConceptMemory): MemoryBook {
  const next = { ...loadMemoryBook(), [nodeId]: memory };
  try {
    window.localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 못 하면 다음에 처음부터 다시 쌓는다
  }
  return next;
}

export function resetMemoryBook(): void {
  window.localStorage.removeItem(MEMORY_STORAGE_KEY);
}
