import { describe, expect, test } from 'vitest';
import { FLAG_H, cardSpot, cascadeCards, stackFlags } from './noteLayout';

describe('포스트잇 깃발 쌓기', () => {
  test('같은 상자에서 겹치면 아래로 비켜 쌓는다', () => {
    const at = stackFlags([
      { id: 'b', group: 'box1', y: 100 },
      { id: 'a', group: 'box1', y: 100 },
      { id: 'c', group: 'box1', y: 110 },
    ]);
    expect(at.get('a')).toBe(100);
    expect(at.get('b')).toBeGreaterThanOrEqual(100 + FLAG_H);
    expect(at.get('c')).toBeGreaterThanOrEqual(at.get('b')! + FLAG_H);
  });
  test('떨어진 줄·다른 상자는 제자리', () => {
    const at = stackFlags([
      { id: 'a', group: 'box1', y: 100 },
      { id: 'b', group: 'box1', y: 300 },
      { id: 'c', group: 'box2', y: 100 },
    ]);
    expect([at.get('a'), at.get('b'), at.get('c')]).toEqual([100, 300, 100]);
  });
});

describe('펼친 포스트잇 자리', () => {
  test('깃발 바로 왼쪽에 붙고, 끈 만큼 움직인다', () => {
    expect(cardSpot(700, 196, 280, 760)).toEqual({ left: 416, top: 196 });
    expect(cardSpot(700, 196, 280, 760, -100, 50)).toEqual({ left: 316, top: 246 });
  });
  test('본문 칸 밖으로는 나가지 않는다', () => {
    expect(cardSpot(700, 196, 280, 760, 500, -900)).toEqual({ left: 480, top: 0 });
    expect(cardSpot(200, 6, 280, 760)).toEqual({ left: 0, top: 6 });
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
