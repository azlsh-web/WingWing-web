/**
 * 빛 펜 계산 (그리기 · 이벤트는 LightPen.tsx). 저장은 없다 — 그은 선은 잠깐 빛나다 사라진다.
 * 점은 개념 칸 안 좌표(스크롤 포함)라 스크롤하면 선이 그 글자와 같이 움직인다.
 */

export type PenPoint = { x: number; y: number; t: number };
/** live = 아직 누르고 있는 중 (머리 점이 빛난다). end = 손을 뗀 시각 */
export type PenStroke = { points: PenPoint[]; live: boolean; end?: number };

/** 긋는 동안은 획 전체가 그대로 빛나고, 손을 떼면 HOLD 동안 그대로 있다가 FADE 동안 선 전체가 함께 옅어진다 (사용자 2026-11-28: 꼬리부터 먹히는 게 어색) */
export const HOLD = 500;
export const FADE = 900;
/** 손을 뗀 뒤 다 사라지기까지(ms) */
export const POINT_LIFE = HOLD + FADE;
/** 폰: 이만큼(ms) 멈췄다 끌어야 빛 펜, 그 전에 끌면 스크롤 (테마 놀이 끌기와 같은 0.18초, DECISIONS 11-26) */
export const TOUCH_HOLD = 180;
/** 이만큼(px) 안에서 떨리는 건 움직인 것으로 치지 않는다 (테마 놀이와 같다) */
export const MOVE_SLOP = 6;
/** 한 획에 둘 점 수 — 오래 그어도 무거워지지 않게 */
export const MAX_POINTS = 600;

/** 선의 밝기 0~1: 누르고 있는 동안 1, 뗀 뒤 HOLD까지 1, 그다음 FADE 동안 0으로 (선 전체가 함께) */
export function strokeAlpha(stroke: PenStroke, now: number): number {
  if (stroke.live) return 1;
  const end = stroke.end ?? stroke.points[stroke.points.length - 1]?.t;
  if (end == null) return 0;
  const t = (now - end - HOLD) / FADE;
  return t <= 0 ? 1 : Math.max(0, 1 - t);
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
