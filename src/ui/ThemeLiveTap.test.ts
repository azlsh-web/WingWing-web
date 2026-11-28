import { describe, expect, it } from 'vitest';
import { isPlayTap, pressOpenedPen, PLAY_MOVE } from './ThemeLiveTap';

describe('테마 놀이 누르기', () => {
  it('거의 움직이지 않고 떼면 누르기, 끌면 아니다', () => {
    expect(isPlayTap({ x: 10, y: 10 }, { x: 12, y: 13 })).toBe(true);
    expect(isPlayTap({ x: 10, y: 10 }, { x: 10 + PLAY_MOVE + 1, y: 10 })).toBe(false);
  });
  it('남아 있던 글자 고르기 · 펜툴은 놀이를 막지 않는다', () => {
    expect(pressOpenedPen({ sel: '미토콘드리아', bar: true }, { sel: '미토콘드리아', bar: true })).toBe(false);
    // 빈 곳을 눌러 고르기가 풀려도
    expect(pressOpenedPen({ sel: '미토콘드리아', bar: true }, { sel: '', bar: false })).toBe(false);
  });
  it('이 누르기가 새로 고른 글자 · 새로 띄운 펜툴은 비켜 간다', () => {
    expect(pressOpenedPen({ sel: '', bar: false }, { sel: '세포', bar: false })).toBe(true);
    expect(pressOpenedPen({ sel: '', bar: false }, { sel: '', bar: true })).toBe(true);
    expect(pressOpenedPen({ sel: '세포', bar: true }, { sel: '핵', bar: true })).toBe(true);
  });
});
