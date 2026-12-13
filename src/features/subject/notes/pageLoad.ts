/**
 * 출처 쪽 그리기를 끝없이 기다리지 않게 (2026-12-13: 원본 받기가 실패해도 빛만 계속 돌았다).
 * 일이 끝나거나, 원본 받기가 깨졌다는 신호(broken)가 오거나, 시간이 다 되면 끝낸다.
 */

/** 이 자료에는 원본 파일이 없다 — 다시 해 봐도 소용없다 */
export class MissingFile extends Error {
  constructor() { super('원본 파일이 없어요'); this.name = 'MissingFile'; }
}
/** 너무 오래 기다렸다 — 다시 해 볼 수 있다 */
export class PageTimeout extends Error {
  constructor() { super('출처 쪽을 너무 오래 기다렸어요'); this.name = 'PageTimeout'; }
}

/** 한 쪽을 그리는 데 이만큼(ms) 넘게 걸리면 실패로 보고 다시 시도를 보인다 */
export const PAGE_WAIT_MS = 30_000;

/** work가 ms 안에 끝나지 않거나 broken이 먼저 깨지면 실패 */
export function within<T>(work: Promise<T>, ms: number, broken?: Promise<never>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new PageTimeout()), ms); });
  return Promise.race([work, late, ...(broken ? [broken] : [])]).finally(() => clearTimeout(timer));
}

/** 실패를 화면에 어떻게 보일까: 원본이 없으면 다시 시도 없이 안내, 나머지는 다시 시도 */
export const failureKind = (e: unknown): 'missing' | 'error' => (e instanceof MissingFile ? 'missing' : 'error');
