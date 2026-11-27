/**
 * 빛 펜 계산 (그리기 · 이벤트는 LightPen.tsx). 저장은 없다 — 그은 선은 잠깐 빛나다 사라진다.
 * 점은 개념 칸 안 좌표(스크롤 포함)라 스크롤하면 선이 그 글자와 같이 움직인다.
 */

export type PenPoint = { x: number; y: number; t: number };
/** live = 아직 누르고 있는 중 (머리 점이 빛난다) */
export type PenStroke = { points: PenPoint[]; live: boolean };

/** 점 하나가 빛나는 시간(ms) — 오래된 꼬리부터 사라져, 다 긋고 나면 이만큼 뒤에 모두 사라진다 */
export const POINT_LIFE = 1400;
/** 끝 무렵 남은 선이 흐려지는 시간(ms) */
export const FADE = 450;
/** 폰: 이만큼(ms) 멈췄다 끌어야 빛 펜, 그 전에 끌면 스크롤 (테마 놀이 끌기와 같은 0.18초, DECISIONS 11-26) */
export const TOUCH_HOLD = 180;
/** 이만큼(px) 안에서 떨리는 건 움직인 것으로 치지 않는다 (테마 놀이와 같다) */
export const MOVE_SLOP = 6;
/** 한 획에 둘 점 수 — 오래 그어도 무거워지지 않게 */
export const MAX_POINTS = 600;

/** 아직 빛나는 점 (점은 그은 순서라 앞에서부터 사라진다) */
export function alivePoints(points: PenPoint[], now: number): PenPoint[] {
  const first = points.findIndex((p) => now - p.t < POINT_LIFE);
  return first < 0 ? [] : first === 0 ? points : points.slice(first);
}

/** 남은 선의 밝기 0~1: 가장 새 점이 사라질 때가 다가오면 흐려진다. 누르고 있는 동안은 1 */
export function strokeAlpha(stroke: PenStroke, now: number): number {
  if (stroke.live) return 1;
  const last = stroke.points[stroke.points.length - 1];
  if (!last) return 0;
  const left = POINT_LIFE - (now - last.t);
  return Math.max(0, Math.min(1, left / FADE));
}

/** 다 사라진 획인가 (누르고 있으면 아직) */
export const strokeGone = (stroke: PenStroke, now: number) => !stroke.live && strokeAlpha(stroke, now) <= 0;

/**
 * 손가락: 누른 뒤 걸린 시간 · 움직인 거리로 무엇인지 정한다.
 * 잠깐 멈췄으면(TOUCH_HOLD) 빛 펜, 그 전에 끌면 스크롤, 아직 모르면 기다린다.
 */
export function touchIntent(elapsedMs: number, movedPx: number): 'wait' | 'scroll' | 'pen' {
  if (elapsedMs >= TOUCH_HOLD) return 'pen';
  return movedPx > MOVE_SLOP ? 'scroll' : 'wait';
}

/** 점 하나 더하기 — 거의 같은 자리는 시각만 새로, 너무 많으면 앞을 버린다 */
export function addPoint(stroke: PenStroke, p: PenPoint) {
  const last = stroke.points[stroke.points.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < 1) { last.t = p.t; return; }
  stroke.points.push(p);
  if (stroke.points.length > MAX_POINTS) stroke.points.splice(0, stroke.points.length - MAX_POINTS);
}
