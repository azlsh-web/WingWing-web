import { describe, expect, it } from 'vitest';
import { FADE, HOLD, MAX_POINTS, POINT_LIFE, TOUCH_HOLD, addPoint, strokeAlpha, strokeGone, touchIntent, type PenStroke } from './lightStroke';

const stroke = (ts: number[], live = false, end?: number): PenStroke => ({ live, end, points: ts.map((t, i) => ({ x: i * 10, y: 0, t })) });

describe('빛 펜', () => {
  it('긋는 동안은 오래 그어도 선 전체가 그대로 빛난다 (꼬리부터 먹히지 않는다)', () => {
    expect(strokeAlpha(stroke([0, 5000], true), 99999)).toBe(1);
    expect(strokeGone(stroke([0], true), 99999)).toBe(false);
  });

  it('손을 떼면 HOLD 동안 그대로, 그다음 FADE 동안 선 전체가 함께 옅어져 1~2초 안에 사라진다', () => {
    const s = stroke([0, 300], false, 400);
    expect(strokeAlpha(s, 400)).toBe(1);
    expect(strokeAlpha(s, 400 + HOLD)).toBe(1);
    expect(strokeAlpha(s, 400 + HOLD + FADE / 2)).toBeCloseTo(0.5);
    expect(strokeGone(s, 400 + POINT_LIFE)).toBe(true);
    expect(POINT_LIFE).toBeGreaterThanOrEqual(1000);
    expect(POINT_LIFE).toBeLessThanOrEqual(2000);
    // 뗀 시각을 모르면 마지막 점 시각부터
    expect(strokeAlpha(stroke([0, 300]), 300 + HOLD + FADE / 2)).toBeCloseTo(0.5);
  });

  it('폰: 바로 끌면 스크롤, 잠깐 멈췄다 끌면 빛 펜, 떨림은 기다림', () => {
    expect(touchIntent(50, 30)).toBe('scroll');
    expect(touchIntent(50, 3)).toBe('wait');
    expect(touchIntent(TOUCH_HOLD, 0)).toBe('pen');
    expect(touchIntent(TOUCH_HOLD + 100, 40)).toBe('pen');
    expect(TOUCH_HOLD).toBe(180); // 테마 놀이 끌기와 같은 규칙
  });

  it('같은 자리 점은 쌓지 않고, 너무 길면 앞을 버린다', () => {
    const s: PenStroke = { live: true, points: [] };
    addPoint(s, { x: 0, y: 0, t: 0 });
    addPoint(s, { x: 0.5, y: 0, t: 50 });
    expect(s.points).toEqual([{ x: 0, y: 0, t: 50 }]);
    for (let i = 1; i <= MAX_POINTS + 10; i++) addPoint(s, { x: i * 2, y: 0, t: i });
    expect(s.points).toHaveLength(MAX_POINTS);
    expect(s.points[s.points.length - 1]!.x).toBe((MAX_POINTS + 10) * 2);
  });
});
