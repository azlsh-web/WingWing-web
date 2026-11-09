import { describe, expect, it } from 'vitest';
import { MIN_SIDE, bboxFromPoints, dragBBox, isFullPage, nextUserKey, normalizeBBox, nudgeBBox, toPixelRect } from './geometry';

describe('normalizeBBox', () => {
  it('정상 bbox는 그대로', () => {
    expect(normalizeBBox({ x: 0.1, y: 0.3, w: 0.8, h: 0.5 })).toEqual({ x: 0.1, y: 0.3, w: 0.8, h: 0.5 });
  });
  it('없으면 null', () => {
    expect(normalizeBBox(undefined)).toBeNull();
    expect(normalizeBBox(null)).toBeNull();
  });
  it('NaN·음수 크기·너무 작은 것은 null', () => {
    expect(normalizeBBox({ x: Number.NaN, y: 0, w: 0.5, h: 0.5 })).toBeNull();
    expect(normalizeBBox({ x: 0.1, y: 0.1, w: -0.2, h: 0.5 })).toBeNull();
    expect(normalizeBBox({ x: 0.1, y: 0.1, w: 0.001, h: 0.5 })).toBeNull();
  });
  it('크게 벗어나면 null (픽셀 좌표를 잘못 준 경우 등)', () => {
    expect(normalizeBBox({ x: 120, y: 80, w: 300, h: 200 })).toBeNull();
    expect(normalizeBBox({ x: 0.5, y: 0.5, w: 0.8, h: 0.2 })).toBeNull();
  });
  it('살짝 벗어난 것은 페이지 안으로 자른다', () => {
    const b = normalizeBBox({ x: -0.02, y: 0.5, w: 0.5, h: 0.53 })!;
    expect(b.x).toBe(0);
    expect(b.w).toBeCloseTo(0.48);
    expect(b.y + b.h).toBeCloseTo(1);
  });
});

describe('isFullPage / toPixelRect', () => {
  it('전체 페이지 판별', () => {
    expect(isFullPage({ x: 0, y: 0, w: 1, h: 1 })).toBe(true);
    expect(isFullPage({ x: 0.1, y: 0, w: 0.9, h: 1 })).toBe(false);
  });
  it('픽셀로 바꾸면 이미지 안에 들어간다', () => {
    expect(toPixelRect({ x: 0.1, y: 0.3, w: 0.8, h: 0.5 }, 1000, 500)).toEqual({ sx: 100, sy: 150, sw: 800, sh: 250 });
    const r = toPixelRect({ x: 0.999, y: 0.999, w: 0.001, h: 0.001 }, 100, 100);
    expect(r.sx + r.sw).toBeLessThanOrEqual(100);
    expect(r.sw).toBeGreaterThanOrEqual(1);
  });
});

describe('dragBBox', () => {
  const start = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
  it('이동은 페이지 밖으로 나가지 않는다', () => {
    expect(dragBBox(start, 'move', 0.9, -0.9)).toEqual({ x: 0.6, y: 0, w: 0.4, h: 0.4 });
  });
  it('모서리로 크기 조절', () => {
    const b = dragBBox(start, 'se', 0.1, 0.2);
    expect(b.w).toBeCloseTo(0.5);
    expect(b.h).toBeCloseTo(0.6);
    const n = dragBBox(start, 'nw', -0.1, -0.1);
    expect(n.x).toBeCloseTo(0.1);
    expect(n.w).toBeCloseTo(0.5);
  });
  it('뒤집히거나 MIN_SIDE 밑으로 줄지 않는다', () => {
    const b = dragBBox(start, 'e', -1, 0);
    expect(b.w).toBeCloseTo(MIN_SIDE);
    expect(b.x).toBeCloseTo(0.2);
  });
  it('키보드 이동·크기', () => {
    expect(nudgeBBox(start, 'ArrowRight', false)?.x).toBeCloseTo(0.21);
    expect(nudgeBBox(start, 'ArrowDown', true)?.h).toBeCloseTo(0.41);
    expect(nudgeBBox(start, 'a', false)).toBeNull();
  });
});

describe('bboxFromPoints / nextUserKey', () => {
  it('거꾸로 끌어도 같은 영역', () => {
    expect(bboxFromPoints(0.8, 0.9, 0.2, 0.1)).toEqual(bboxFromPoints(0.2, 0.1, 0.8, 0.9));
    expect(bboxFromPoints(0.5, 0.5, 0.505, 0.9)).toBeNull();
  });
  it('user_N 다음 번호', () => {
    expect(nextUserKey([])).toBe('user_1');
    expect(nextUserKey(['fig_1', 'user_2', 'user_10', 'p7'])).toBe('user_11');
  });
});
