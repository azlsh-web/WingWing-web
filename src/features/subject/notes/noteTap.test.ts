import { describe, expect, test } from 'vitest';
import { PIN_W, TAP_MOVE, TAP_MS, clampPin, hitUnderline, isTap, onUnderline } from './noteTap';

describe('짧게 누름 판정', () => {
  const down = { x: 100, y: 100, t: 1000 };
  test('거의 움직이지 않고 600ms 안에 떼면 누름', () => {
    expect(isTap(down, { x: 100, y: 100, t: 1050 })).toBe(true);
    expect(isTap(down, { x: 103, y: 102, t: 1000 + TAP_MS - 1 })).toBe(true);
  });
  test('5px 넘게 끌면 누름이 아니다 (펜툴 · 글자 고르기 차례)', () => {
    expect(isTap(down, { x: 100 + TAP_MOVE, y: 100, t: 1050 })).toBe(false);
    expect(isTap(down, { x: 104, y: 104, t: 1050 })).toBe(false);
  });
  test('600ms 넘게 누르고 있으면 누름이 아니다 (길게 누르기)', () => {
    expect(isTap(down, { x: 100, y: 100, t: 1000 + TAP_MS })).toBe(false);
  });
  test('시각이 거꾸로면(다른 누르기의 떼기) 누름이 아니다', () => {
    expect(isTap(down, { x: 100, y: 100, t: 900 })).toBe(false);
  });
});

describe('점선 밑줄 맞히기', () => {
  // 두 줄에 걸친 문구
  const rects = [
    { left: 200, top: 100, right: 400, bottom: 120 },
    { left: 40, top: 130, right: 120, bottom: 150 },
  ];
  test('글자 줄 안이나 바로 아래 점선 자리면 맞힘', () => {
    expect(onUnderline(rects, 300, 110)).toBe(true);
    expect(onUnderline(rects, 300, 123)).toBe(true); // 점선 (아래 4px)
    expect(onUnderline(rects, 60, 140)).toBe(true); // 둘째 줄
  });
  test('줄 밖 · 줄 사이 멀리 · 문구 옆은 못 맞힘', () => {
    expect(onUnderline(rects, 300, 126)).toBe(false);
    expect(onUnderline(rects, 150, 140)).toBe(false);
    expect(onUnderline(rects, 199, 110)).toBe(false);
    expect(onUnderline(rects, 300, 97)).toBe(false);
  });
  test('여럿 중 누른 자리의 포스트잇, 없으면 null', () => {
    const list = [
      { id: 'a', rects: [{ left: 0, top: 0, right: 50, bottom: 20 }] },
      { id: 'b', rects },
    ];
    expect(hitUnderline(list, 10, 10)).toBe('a');
    expect(hitUnderline(list, 80, 140)).toBe('b');
    expect(hitUnderline(list, 500, 500)).toBeNull();
    expect(hitUnderline([], 10, 10)).toBeNull();
  });
});

describe('아이콘은 본문 칸 안에', () => {
  test('칸 안이면 그대로', () => expect(clampPin(100, 600)).toBe(100));
  test('문구가 칸 왼쪽 끝에 붙어 있어도 종이(9px~)가 칸 안에 남는다', () => {
    expect(clampPin(-20, 600)).toBe(-8);
    expect(clampPin(-20, 600) + 9).toBeGreaterThanOrEqual(0);
  });
  test('오른쪽 끝을 넘지 않는다', () => expect(clampPin(700, 600)).toBe(600 - PIN_W));
});
