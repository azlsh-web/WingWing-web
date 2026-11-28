/**
 * 폰 ⚔️ 다이얼 바퀴 계산 (사용자 2026-11-28) — 화면(Rail.tsx)과 떼어 테스트한다.
 * 바퀴는 끝이 있는 바퀴다: 칸 n개가 반원 위에 STEP도 간격으로 놓이고, rot(맨 위에 온 칸 번호, 소수 = 돌아가는 중)만큼 돈다.
 * 칸 i의 각도 = -90° + (i − rot) × STEP (−90° = 맨 위 가운데, 번호가 클수록 오른쪽). 넷이면 끝 칸도 ±66°라 늘 반원 위에 다 보인다.
 */
import { RAIL_FORMATS, type RailFormat } from './railFormat';

/** 칸 사이 각도(도) */
export const WHEEL_STEP = 22;
/** 바퀴 반지름(px) — 칸 지름 46px + 틈이 STEP 간격에 들어가고, 끝 칸(±66°)도 아래 막대 위에 뜨게 */
export const WHEEL_RADIUS = 130;
/** 한 칸 도는 데 손가락이 가는 거리(px) = 반지름 위 호의 길이 */
export const WHEEL_PX_PER_STEP = (WHEEL_RADIUS * WHEEL_STEP * Math.PI) / 180;
/** 손을 뗀 뒤 관성으로 더 가는 시간(초) — 짧게 */
const THROW_S = 0.12;
/** 양 끝을 넘겨 밀 때 따라오는 비율 (고무줄) */
const RUBBER = 0.3;

/** 칸 i의 각도(도) */
export function wheelAngle(i: number, rot: number, step = WHEEL_STEP): number {
  return -90 + (i - rot) * step;
}

/** 맨 위에서 멀수록 조금 작게 — 바퀴가 둥글게 보이도록 (1 → 끝 칸 0.85) */
export function wheelScale(i: number, rot: number): number {
  return 1 - Math.min(0.15, Math.abs(i - rot) * 0.05);
}

/** 끝(0 · n−1)을 넘긴 만큼은 덜 따라온다 */
export function rubberBand(raw: number, n: number): number {
  const max = n - 1;
  if (raw < 0) return raw * RUBBER;
  if (raw > max) return max + (raw - max) * RUBBER;
  return raw;
}

/** 끌기: 손가락을 왼쪽으로 밀면(dx < 0) 오른쪽 칸이 맨 위로 온다 */
export function dragRot(startRot: number, dx: number, n: number, pxPerStep = WHEEL_PX_PER_STEP): number {
  return rubberBand(startRot - dx / pxPerStep, n);
}

/**
 * 손을 뗐을 때 멈출 칸. velocity = 손가락 속도(px/초, 오른쪽 +).
 * 관성은 짧게 — 아무리 세게 튕겨도 가장 가까운 칸에서 한 칸까지만 더 간다.
 */
export function snapTop(rot: number, velocity: number, n: number, pxPerStep = WHEEL_PX_PER_STEP): number {
  const near = Math.round(rot);
  const thrown = Math.round(rot - (velocity * THROW_S) / pxPerStep);
  const target = Math.max(near - 1, Math.min(near + 1, thrown));
  return Math.max(0, Math.min(n - 1, target));
}

/** ← / → 로 한 칸 (끝에서 멈춘다). 다른 키는 null */
export function keyTop(top: number, key: string, n: number): number | null {
  if (key === 'ArrowLeft') return Math.max(0, top - 1);
  if (key === 'ArrowRight') return Math.min(n - 1, top + 1);
  return null;
}

/**
 * 📒 유형 거르기 토글: '모두' = 빈 목록. 유형은 누를 때마다 켜고 끈다.
 * 셋을 다 켜면 저절로 '모두'(빈 목록)로 합친다. 목록은 늘 OX · 3지 · 5지 순서.
 */
export function toggleFormat(list: readonly RailFormat[], item: RailFormat | 'all'): RailFormat[] {
  if (item === 'all') return [];
  const next = RAIL_FORMATS.filter((f) => (f === item ? !list.includes(f) : list.includes(f)));
  return next.length === RAIL_FORMATS.length ? [] : next;
}
