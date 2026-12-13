import { describe, expect, it } from 'vitest';
import { ZOOM_MAX_UP, ZOOM_MIN, zoomScale } from './zoomSize';

describe('zoomScale: 그림 크게 보기 배율', () => {
  it('작은 그림은 넉넉한 화면에 맞춰 키운다 (PC에서 Git 그림 600×160)', () => {
    expect(zoomScale(600, 160, 1000, 800)).toBeCloseTo(1000 / 600);
  });
  it('키우는 것은 최대 2배까지', () => {
    expect(zoomScale(300, 100, 1900, 1000)).toBe(ZOOM_MAX_UP);
  });
  it('작은 원본은 좁은 화면(폰)에서도 원본보다 작게 줄이지 않는다', () => {
    expect(zoomScale(600, 160, 340, 600)).toBe(1);
  });
  it('큰 원본은 화면에 맞춰 줄인다', () => {
    expect(zoomScale(1800, 1200, 1200, 900)).toBeCloseTo(0.666, 2);
  });
  it('큰 원본도 너무 작게는 줄이지 않는다', () => {
    expect(zoomScale(1800, 2400, 340, 600)).toBe(ZOOM_MIN);
  });
  it('크기를 모르면 원본 그대로', () => {
    expect(zoomScale(0, 0, 1000, 800)).toBe(1);
    expect(zoomScale(600, 160, 0, 0)).toBe(1);
  });
});
