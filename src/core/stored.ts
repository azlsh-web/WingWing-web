/**
 * 브라우저 저장소(localStorage · sessionStorage)에서 읽은 글자를 그대로 믿지 않는다.
 * `JSON.parse(글자) as 타입`은 확인이 아니라 약속일 뿐이다 — 옛 버전이 적어 둔 값, 손으로 고친 값, 깨진 값이면
 * 타입은 맞다고 하는데 실제 값은 달라 화면이 죽는다. 그래서 읽는 자리에서 "객체인가 → 칸이 있는가 → 타입이 맞는가"를 따지고, 다르면 기본값을 쓴다.
 * 여기 함수는 아직 모르는 값(unknown)까지만 돌려준다 — 칸은 쓰는 쪽이 따져야 타입이 좁혀진다.
 * zod를 쓰지 않고 손으로 따진다: 읽는 값이 모두 작고, zod/mini를 한 곳에만 써도 JS가 gzip 6kB 늘었다(2026-12-11에 잼).
 */

/** 배열이 아닌 객체인가 (null도 아님) */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 저장된 글자 → 값(아직 모르는 모양). 없거나 깨졌으면 undefined */
export function storedJson(raw: string | null | undefined): unknown {
  if (raw == null || raw === '') return undefined;
  try { return JSON.parse(raw) as unknown; } catch { return undefined; }
}

/** 저장된 글자 → 객체면 그 객체(칸은 아직 모르는 값), 아니면 null */
export function storedObject(raw: string | null | undefined): Record<string, unknown> | null {
  const value = storedJson(raw);
  return isRecord(value) ? value : null;
}
