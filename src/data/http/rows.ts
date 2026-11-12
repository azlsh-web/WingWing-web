/**
 * DB 행(snake_case) ↔ 앱 타입(camelCase). 맨 바깥 키만 바꾼다 — jsonb 안(schedule, bbox, choices, payload…)은
 * 앱 모양 그대로 저장하므로 건드리지 않는다. DB의 null은 앱에서 "없음"(undefined)으로 본다.
 */
type Row = Record<string, unknown>;

const toCamelKey = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const toSnakeKey = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export function fromRow<T>(row: Row | null | undefined): T {
  if (!row) throw new Error('서버 응답이 비어 있습니다.');
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) if (v !== null) out[toCamelKey(k)] = v;
  return out as T;
}

export function fromRows<T>(rows: Row[] | null | undefined): T[] {
  return (rows ?? []).map((r) => fromRow<T>(r));
}

export function toRow(obj: object): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[toSnakeKey(k)] = v;
  return out;
}
