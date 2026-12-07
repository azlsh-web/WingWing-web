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

