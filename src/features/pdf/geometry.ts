/**
 * 정규화 bbox(0~1) 계산. DOM·pdf.js 없이 테스트할 수 있게 순수 함수만 둔다.
 */
import type { BBox } from '../../types/schema';

/** 이보다 작은 변은 AI가 잘못 짚은 것으로 본다 (페이지의 2%) */
export const MIN_SIDE = 0.02;
/** AI 좌표가 살짝 밖으로 나가는 것은 흔하니 이만큼까지는 잘라서 받아 준다 */
const TOLERANCE = 0.05;

export const FULL_PAGE: BBox = { x: 0, y: 0, w: 1, h: 1 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * 쓸 수 있는 bbox로 고친다. 못 쓰면 null → 호출하는 쪽이 페이지 전체로 대체한다.
 * - 숫자가 아니거나, 페이지 밖으로 크게 벗어나거나, 너무 작으면 null
 * - 살짝 벗어난 것은 페이지 안으로 자른다
 */
export function normalizeBBox(bbox: BBox | undefined | null): BBox | null {
  if (!bbox) return null;
  const { x, y, w, h } = bbox;
  if (![x, y, w, h].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  if (w <= 0 || h <= 0) return null;
  if (x < -TOLERANCE || y < -TOLERANCE || x + w > 1 + TOLERANCE || y + h > 1 + TOLERANCE) return null;
  const x0 = clamp01(x);
  const y0 = clamp01(y);
  const x1 = clamp01(x + w);
  const y1 = clamp01(y + h);
  if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** 거의 페이지 전체면 true (자르는 의미가 없다) */
export function isFullPage(b: BBox): boolean {
  const e = 0.005;
  return b.x <= e && b.y <= e && b.x + b.w >= 1 - e && b.y + b.h >= 1 - e;
}

/** 픽셀 사각형. 최소 1px, 이미지 밖으로 나가지 않는다 */
export function toPixelRect(b: BBox, width: number, height: number) {
  const sx = Math.min(width - 1, Math.max(0, Math.floor(b.x * width)));
  const sy = Math.min(height - 1, Math.max(0, Math.floor(b.y * height)));
  const ex = Math.min(width, Math.max(sx + 1, Math.ceil((b.x + b.w) * width)));
  const ey = Math.min(height, Math.max(sy + 1, Math.ceil((b.y + b.h) * height)));
  return { sx, sy, sw: ex - sx, sh: ey - sy };
}

/** 드래그 손잡이. move = 영역 전체 이동, 나머지는 해당 모서리/변 */
export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/**
 * 드래그 한 번의 결과. start는 드래그 시작 때의 bbox, (dx, dy)는 정규화 이동량.
 * 이동은 페이지 안에 머물고, 크기 조절은 MIN_SIDE 밑으로 줄지 않는다.
 */
export function dragBBox(start: BBox, handle: Handle, dx: number, dy: number): BBox {
  if (handle === 'move') {
    return {
      x: Math.min(1 - start.w, Math.max(0, start.x + dx)),
      y: Math.min(1 - start.h, Math.max(0, start.y + dy)),
      w: start.w,
      h: start.h,
    };
  }
  let x0 = start.x;
  let y0 = start.y;
  let x1 = start.x + start.w;
  let y1 = start.y + start.h;
  if (handle.includes('w')) x0 = Math.min(x1 - MIN_SIDE, Math.max(0, x0 + dx));
  if (handle.includes('e')) x1 = Math.max(x0 + MIN_SIDE, Math.min(1, x1 + dx));
  if (handle.includes('n')) y0 = Math.min(y1 - MIN_SIDE, Math.max(0, y0 + dy));
  if (handle.includes('s')) y1 = Math.max(y0 + MIN_SIDE, Math.min(1, y1 + dy));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** 두 점으로 새 영역 (직접 자르기). 너무 작으면 null */
export function bboxFromPoints(ax: number, ay: number, bx: number, by: number): BBox | null {
  const x0 = clamp01(Math.min(ax, bx));
  const y0 = clamp01(Math.min(ay, by));
  const x1 = clamp01(Math.max(ax, bx));
  const y1 = clamp01(Math.max(ay, by));
  if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** 키보드 조작: 방향키로 이동, Shift+방향키로 크기. step은 정규화 값 */
export function nudgeBBox(b: BBox, key: string, resize: boolean, step = 0.01): BBox | null {
  const d: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const v = d[key];
  if (!v) return null;
  return resize ? dragBBox(b, 'se', v[0], v[1]) : dragBBox(b, 'move', v[0], v[1]);
}

/** 직접 추가한 그림의 키. 과목 안에서 겹치지 않는 "user_N" */
export function nextUserKey(existing: Iterable<string>): string {
  let max = 0;
  for (const k of existing) {
    const m = /^user_(\d+)$/.exec(k);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `user_${max + 1}`;
}
