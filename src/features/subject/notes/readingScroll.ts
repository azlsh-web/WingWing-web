/**
 * 개념 창 스크롤 계산 순수 함수 (DOM 없이 테스트 가능).
 * - 지금 보고 있는 개념 Box 판별: IntersectionObserver처럼 경계 통과만 보지 않고 전체 박스 위치로 계산한다.
 * - 순간이동 목표 위치 계산: 중첩 스크롤 창을 건드리지 않고 대상 스크롤 상자 안에서만 이동한다.
 */
import type { Id } from '../../../types/schema';

export type UnitBoxRect = { id: Id; top: number; bottom: number };

/**
 * 화면(viewTop..viewTop+viewHeight) 안에서 지금 읽고 있는 개념 Box id를 고른다.
 * - 스크롤이 맨 위(atTop)면 첫 번째 박스
 * - 화면 상단 기준선(refY)을 걸친 박스, 없으면 기준선 위로 지나간 마지막 박스
 * - 첫 박스가 기준선 아래에 있으면 화면에 걸린 첫 박스
 */
export function pickActiveUnit(boxes: readonly UnitBoxRect[], viewTop: number, viewHeight: number, atTop: boolean): Id | null {
  if (!boxes.length) return null;
  if (atTop) return boxes[0]!.id;
  const refY = viewTop + Math.min(96, Math.max(24, viewHeight * 0.2));
  let passed: Id | null = null;
  for (const b of boxes) {
    if (b.top <= refY && b.bottom > refY) return b.id;
    if (b.top <= refY) passed = b.id;
  }
  if (passed) return passed;
  const visible = boxes.find((b) => b.bottom > viewTop + 4);
  return (visible ?? boxes[0])!.id;
}

/**
 * 대상 요소(targetRect)를 스크롤 상자(boxTop, boxHeight) 안의 원하는 위치('start' | 'center')로
 * 순간이동시키기 위한 새 scrollTop 값을 계산한다.
 */
export function computeScrollTop(
  currentScrollTop: number,
  targetTop: number,
  targetHeight: number,
  boxTop: number,
  boxHeight: number,
  marginTop: number,
  align: 'start' | 'center',
): number {
  const delta = align === 'center'
    ? (targetTop + targetHeight / 2) - (boxTop + boxHeight / 2)
    : (targetTop - boxTop) - marginTop;
  return Math.max(0, currentScrollTop + delta);
}
