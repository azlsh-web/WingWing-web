/** 모의고사 기록 — 본 날짜와 점수만 이 브라우저에 남긴다 (최근 MOCK_LOG_LIMIT번). 문제와 고른 답은 남기지 않는다. */
import { isRecord, storedObject } from '../../../../core';

export const MOCK_STORAGE_KEY = 'wingwing:focus-maple:mock:v1';
/** 남겨 두는 기록 수 */
export const MOCK_LOG_LIMIT = 10;

export interface MockRecord {
  at: number;
  total: number;
  right: number;
  scope: 'met' | 'all';
  /** 그때의 어림 점수 0~1 (없을 수 있다) */
  estimate?: number;
  byChapter: { chapterNumber: number; total: number; right: number }[];
}

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

/** 칸을 하나씩 따져 살릴 것만 살린다 (손으로 고친 값 · 옛 값이 화면을 죽이지 않게). 못 살리면 null */
function readRecord(value: unknown): MockRecord | null {
  if (!isRecord(value)) return null;
  const { at, scope, estimate } = value;
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return null;
  if (scope !== 'met' && scope !== 'all') return null;
  const total = count(value.total);
  if (total < 1) return null;
  const byChapter: MockRecord['byChapter'] = [];
  if (Array.isArray(value.byChapter)) {
    for (const row of value.byChapter) {
      if (!isRecord(row) || typeof row.chapterNumber !== 'number' || !Number.isFinite(row.chapterNumber)) continue;
      const rowTotal = count(row.total);
      if (rowTotal < 1) continue;
      byChapter.push({ chapterNumber: row.chapterNumber, total: rowTotal, right: Math.min(rowTotal, count(row.right)) });
    }
  }
  return {
    at,
    total,
    right: Math.min(total, count(value.right)),
    scope,
    ...(typeof estimate === 'number' && Number.isFinite(estimate) ? { estimate: Math.max(0, Math.min(1, estimate)) } : {}),
    byChapter,
  };
}

/** 오래된 것부터 (적은 순서 그대로). 잘못된 값은 버린다 */
export function loadMockLog(): MockRecord[] {
  try {
    const parsed = storedObject(window.localStorage.getItem(MOCK_STORAGE_KEY));
    if (!parsed || !Array.isArray(parsed.records)) return [];
    const records: MockRecord[] = [];
    for (const value of parsed.records) {
      const record = readRecord(value);
      if (record) records.push(record);
    }
    return records.slice(-MOCK_LOG_LIMIT);
  } catch {
    return [];
  }
}

/** 기록 하나를 맨 뒤에 적고 최근 것만 남긴다. 저장을 못 해도 이번 결과는 그대로 돌려준다. 값이 잘못된 기록은 적지 않는다 */
export function saveMockRecord(record: MockRecord): MockRecord[] {
  const clean = readRecord(record);
  const prev = loadMockLog();
  if (!clean) return prev;
  const next = [...prev, clean].slice(-MOCK_LOG_LIMIT);
  try {
    window.localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify({ records: next }));
  } catch {
    // 저장 못 하면 다음에 처음부터 다시 쌓는다
  }
  return next;
}

export function resetMockLog(): void {
  try {
    window.localStorage.removeItem(MOCK_STORAGE_KEY);
  } catch {
    // 저장소를 못 쓰는 브라우저에서는 지울 것도 없다
  }
}
