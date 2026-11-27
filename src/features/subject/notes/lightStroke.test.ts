import { describe, expect, it } from 'vitest';
import { FADE, MAX_POINTS, POINT_LIFE, TOUCH_HOLD, addPoint, alivePoints, strokeAlpha, strokeGone, touchIntent, type PenStroke } from './lightStroke';

const stroke = (ts: number[], live = false): PenStroke => ({ live, points: ts.map((t, i) => ({ x: i * 10, y: 0, t })) });

describe('빛 펜', () => {
  it('오래된 꼬리부터 사라지고, 다 긋고 POINT_LIFE 뒤에는 모두 사라진다', () => {
    const s = stroke([0, 100, 200, 300]);
    expect(alivePoints(s.points, 0)).toHaveLength(4);
    expect(alivePoints(s.points, POINT_LIFE + 150).map((p) => p.t)).toEqual([200, 300]);
    expect(alivePoints(s.points, POINT_LIFE + 300)).toHaveLength(0);
    // 1~2초 안에 사라진다 (브리프)
    expect(POINT_LIFE).toBeGreaterThanOrEqual(1000);
    expect(POINT_LIFE).toBeLessThanOrEqual(2000);
  });

  it('누르고 있는 동안은 밝고, 떼면 마지막 FADE 동안 흐려진다', () => {
    expect(strokeAlpha(stroke([0], true), 99999)).toBe(1);
    const s = stroke([0, 300]);
    expect(strokeAlpha(s, 300)).toBe(1);
    expect(strokeAlpha(s, 300 + POINT_LIFE - FADE / 2)).toBeCloseTo(0.5);
    expect(strokeGone(s, 300 + POINT_LIFE)).toBe(true);
    expect(strokeGone({ ...s, live: true }, 300 + POINT_LIFE)).toBe(false);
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
