/**
 * 전투 바닥 5레인 배치. 왼쪽부터 O⚡ · O · 💡 · X · X⚡ (O가 왼쪽, X가 오른쪽).
 * 레인 폭은 모두 20%라서, 아메바 위치(0~100%)를 5로 나누면 바로 레인 번호가 된다.
 */
import type { ConfidenceZone } from './types';

export const LANE_ZONES: readonly ConfidenceZone[] = [2, 1, 0, -1, -2];
export const LANE_WIDTH = 100 / LANE_ZONES.length;
/** 양끝 레인 한가운데까지 갈 수 있게 */
export const MIN_POS_X = LANE_WIDTH / 2;
export const MAX_POS_X = 100 - LANE_WIDTH / 2;

export function laneIndexAt(posX: number): number {
  return Math.max(0, Math.min(LANE_ZONES.length - 1, Math.floor(posX / LANE_WIDTH)));
}

/** 바닥 위치를 5단계 판정으로 바꾼다 (양끝 = ±2 크리티컬, 안쪽 = ±1, 가운데 = 0 힌트) */
export function posToZone(posX: number): ConfidenceZone {
  return LANE_ZONES[laneIndexAt(posX)] ?? 0;
}

export function laneCenter(index: number): number {
  return index * LANE_WIDTH + LANE_WIDTH / 2;
}

/**
 * 원근 바닥 좌표 (SVG viewBox 0~100). 소실점은 맨 위 가운데(50, 0) = 보스 발밑.
 * 바닥 가장자리(y=100)에서 xBase였던 점이 높이 y에서는 소실점 쪽으로 모인다.
 */
export function perspectiveX(xBase: number, y: number): number {
  return 50 + (xBase - 50) * (y / 100);
}

/** 레인 i의 바닥 가장자리 왼쪽·오른쪽 x (안쪽으로 inset만큼 띄움) */
export function laneEdges(index: number, inset = 0): [number, number] {
  return [index * LANE_WIDTH + inset, (index + 1) * LANE_WIDTH - inset];
}

/** 레인 i 안에서 yTop~yBottom 높이를 차지하는 사다리꼴(타일) 꼭짓점 문자열 */
export function trapezoidPoints(index: number, yTop: number, yBottom: number, inset = 0): string {
  const [l, r] = laneEdges(index, inset);
  const pts: [number, number][] = [
    [perspectiveX(l, yBottom), yBottom],
    [perspectiveX(r, yBottom), yBottom],
    [perspectiveX(r, yTop), yTop],
    [perspectiveX(l, yTop), yTop],
  ];
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}
