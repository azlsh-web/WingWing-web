import { describe, expect, test } from 'vitest';
import { PIN, PIN_SIZE, ROOM, MIN_H, MIN_W, cardWidth, cascadeCards, fitBox, fromPlace, nearestUnit, resizeBox, revealDelta, spreadPins, toPlace, type UnitBox } from './noteLayout';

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

describe('포스트잇 자리 하나 · 여유 16px', () => {
  // 개념 칸: 가로 -40~720 (본문 밖 여백 포함), 세로 -24~3000 (본문 전체)
  const b = { left: -40, top: -24, right: 720, bottom: 3000 };
  const W = 280;

  test('칸 안쪽이면 누른 점이 그대로 왼쪽 위', () => {
    expect(fitBox(100, 200, W, 150, b)).toEqual({ x: 100, y: 200 });
    expect(fitBox(100, 200, PIN_SIZE, PIN_SIZE, b)).toEqual({ x: 100, y: 200 });
  });
  test('네 가장자리 어디서도 16px 안쪽에 멈춘다 (아이콘·종이 모두)', () => {
    for (const [w, h] of [[W, 150], [PIN_SIZE, PIN_SIZE]] as const) {
      const far = fitBox(5000, 9000, w, h, b);
      expect(far).toEqual({ x: b.right - ROOM - w, y: b.bottom - ROOM - h });
      const near = fitBox(-5000, -9000, w, h, b);
      expect(near).toEqual({ x: b.left + ROOM, y: b.top + ROOM });
    }
  });
  test('오른쪽 끝 근처를 누르면 종이는 넘치는 만큼만 왼쪽으로, 아이콘은 누른 점', () => {
    const at = { x: 650, y: 300 };
    expect(fitBox(at.x, at.y, W, 150, b).x).toBe(720 - ROOM - W);
    expect(fitBox(at.x, at.y, PIN_SIZE, PIN_SIZE, b)).toEqual(at);
  });
  test('왼쪽·위 가장자리에서는 아이콘과 종이가 같은 자리에 멈춘다 (접어도 튀지 않는다)', () => {
    expect(fitBox(-100, -100, W, 150, b)).toEqual(fitBox(-100, -100, PIN_SIZE, PIN_SIZE, b));
  });
  test('크기 조절은 일반 창처럼 잡은 가장자리만 움직인다', () => {
    const box = { x: 100, y: 200, w: 280, h: 150 };
    expect(resizeBox(box, 'se', 50, 40, b)).toEqual({ x: 100, y: 200, w: 330, h: 190 });
    expect(resizeBox(box, 'nw', -50, -40, b)).toEqual({ x: 50, y: 160, w: 330, h: 190 });
    expect(resizeBox(box, 'e', 50, 40, b)).toEqual({ ...box, w: 330 });
    expect(resizeBox(box, 'n', 50, -40, b)).toEqual({ ...box, y: 160, h: 190 });
  });
  test('크기 조절: 최소 크기에서 멈추고(반대쪽 끝은 그대로), 칸 가장자리 16px 안쪽까지만', () => {
    const box = { x: 100, y: 200, w: 280, h: 150 };
    expect(resizeBox(box, 'se', -999, -999, b)).toEqual({ x: 100, y: 200, w: MIN_W, h: MIN_H });
    expect(resizeBox(box, 'nw', 999, 999, b)).toEqual({ x: 380 - MIN_W, y: 350 - MIN_H, w: MIN_W, h: MIN_H });
    const wide = resizeBox(box, 'se', 9999, 9999, b);
    expect([wide.x + wide.w, wide.y + wide.h]).toEqual([b.right - ROOM, b.bottom - ROOM]);
    const left = resizeBox(box, 'nw', -9999, -9999, b);
    expect([left.x, left.y]).toEqual([b.left + ROOM, b.top + ROOM]);
    expect(left.x + left.w).toBe(380);
  });
  test('종이 폭: 좁은 화면은 양쪽 여유를 뺀 만큼', () => {
    expect(cardWidth(W, b)).toBe(W);
    expect(cardWidth(W, { left: 0, top: 0, right: 300, bottom: 900 })).toBe(300 - 2 * ROOM);
  });
  test('단원 상자 밖(사이·위·아래)을 눌러도 가장 가까운 상자를 고른다', () => {
    const units = [{ id: 'a', top: 0, bottom: 400 }, { id: 'b', top: 420, bottom: 900 }];
    expect(nearestUnit(200, units)?.id).toBe('a');
    expect(nearestUnit(412, units)?.id).toBe('b');
    expect(nearestUnit(-30, units)?.id).toBe('a');
    expect(nearestUnit(5000, units)?.id).toBe('b');
    expect(nearestUnit(10, [])).toBeNull();
  });
  test('PC에 놓은 자리가 폰(좁아서 글줄이 더 접힘)에서도 같은 문단 옆이다', () => {
    // PC: 상자 폭 700, 문단 b2는 300~400 / 폰: 폭 340, 글줄이 접혀 b2가 600~800
    const pc: UnitBox[] = [{ id: 'u', left: 0, top: 0, width: 700, bottom: 1000, blocks: [{ id: 'b1', top: 20, bottom: 280 }, { id: 'b2', top: 300, bottom: 400 }] }];
    const phone: UnitBox[] = [{ id: 'u', left: 0, top: 0, width: 340, bottom: 1900, blocks: [{ id: 'b1', top: 20, bottom: 580 }, { id: 'b2', top: 600, bottom: 800 }] }];
    const place = toPlace({ x: 350, y: 350 }, pc)!;
    expect(place).toMatchObject({ node: 'u', block: 'b2', by: 0.5, x: 0.5 });
    expect(fromPlace(place, pc)).toEqual({ x: 350, y: 350 });
    expect(fromPlace(place, phone)).toEqual({ x: 170, y: 700 }); // b2 한가운데 그대로
  });
  test('상자 밖 여백에 놓아도 그대로 돌아오고, 블록이 없어지면 상자 비율로', () => {
    const units: UnitBox[] = [{ id: 'u', left: 100, top: 50, width: 500, bottom: 550, blocks: [{ id: 'b', top: 60, bottom: 160 }] }];
    const place = toPlace({ x: 40, y: 300 }, units)!;
    expect(place.x).toBeLessThan(0);
    const back = fromPlace(place, units)!;
    expect(back.x).toBeCloseTo(40, 0);
    expect(back.y).toBeCloseTo(300, 0);
    expect(fromPlace({ ...place, block: 'gone' }, units)!.y).toBeCloseTo(300, 0);
    expect(fromPlace({ ...place, node: 'gone' }, units)).toBeNull();
  });
  test('펼친 종이가 화면 아래로 잘리면 여유까지 내려 보여 준다', () => {
    expect(revealDelta(100, 300, 0, 800)).toBe(0);
    expect(revealDelta(700, 900, 0, 800)).toBe(900 - (800 - ROOM));
    expect(revealDelta(-50, 100, 0, 800)).toBe(-50 - ROOM);
    // 화면보다 크면 위를 맞춘다
    expect(revealDelta(300, 1400, 0, 800)).toBe(300 - ROOM);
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
