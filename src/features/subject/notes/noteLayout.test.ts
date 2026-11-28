import { describe, expect, test } from 'vitest';
import { PIN, cardSpot, cascadeCards, pinnedCardLeft, spreadPins } from './noteLayout';

describe('포스트잇 아이콘 놓기', () => {
  test('같은 줄에서 겹치면 오른쪽으로 비켜 놓는다', () => {
    const at = spreadPins([
      { key: 'b', x: 100, y: 50 },
      { key: 'a', x: 100, y: 50 },
      { key: 'c', x: 105, y: 52 },
    ]);
    expect(at.get('a')).toBe(100);
    expect(at.get('b')).toBeGreaterThanOrEqual(100 + PIN - 4);
    expect(at.get('c')).toBeGreaterThanOrEqual(at.get('b')! + PIN - 4);
  });
  test('떨어진 글자·다른 줄은 제자리', () => {
    const at = spreadPins([
      { key: 'a', x: 100, y: 50 },
      { key: 'b', x: 300, y: 50 },
      { key: 'c', x: 100, y: 90 },
    ]);
    expect([at.get('a'), at.get('b'), at.get('c')]).toEqual([100, 300, 100]);
  });
});

describe('펼친 포스트잇 자리', () => {
  test('문구 첫 글자 쪽에서 시작하고, 끈 만큼 움직인다', () => {
    expect(cardSpot(120, 196, 280, 760)).toEqual({ left: 120, top: 196 });
    expect(cardSpot(120, 196, 280, 760, 100, 50)).toEqual({ left: 220, top: 246 });
  });
  test('본문 칸 밖으로는 나가지 않는다', () => {
    expect(cardSpot(700, 196, 280, 760)).toEqual({ left: 480, top: 196 });
    expect(cardSpot(120, 196, 280, 760, -500, -900)).toEqual({ left: 0, top: 0 });
  });
  test('남는 공간에 맞춰 펼치면서 누른 점을 종이 윗변에 둔다', () => {
    expect(pinnedCardLeft(75, 280, 0, 380)).toBe(75);
    expect(pinnedCardLeft(345, 280, 0, 380)).toBe(65);
    expect(pinnedCardLeft(190, 280, 0, 380)).toBe(50);
    expect(pinnedCardLeft(460, 280, -160, 800)).toBe(460);
  });
  test('가까운 줄의 포스트잇은 아래로 비켜 쌓이고, 다른 상자는 제자리', () => {
    const at = cascadeCards([
      { id: 'a', group: 'box1', top: 100, height: 80 },
      { id: 'b', group: 'box1', top: 130, height: 60 },
      { id: 'c', group: 'box2', top: 130, height: 60 },
      { id: 'd', group: 'box1', top: 400, height: 60 },
    ]);
    expect([at.get('a'), at.get('b'), at.get('c'), at.get('d')]).toEqual([100, 186, 130, 400]);
  });
});
