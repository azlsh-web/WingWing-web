import { describe, expect, it } from 'vitest';
import { layoutMap, refLine } from './scrollMapLayout';

describe('layoutMap', () => {
  const view = 500; // 기준선 96
  it('스크롤할 게 없거나 상자가 하나면 그리지 않는다', () => {
    expect(layoutMap([0, 400], 0, 0, view)).toBeNull();
    expect(layoutMap([0], 0, 900, view)).toBeNull();
  });

  it('맨 위에서는 첫 상자가 지금 것, 채운 선은 0', () => {
    const m = layoutMap([0, 600, 1200], 0, 1000, view)!;
    expect(m.here).toBe(0);
    expect(m.cur).toBe(0);
    expect(m.at[0]).toBe(0);
  });

  it('상자 머리가 기준선에 닿으면 그 상자가 지금 것이 된다', () => {
    const tops = [0, 600, 1200];
    expect(layoutMap(tops, 600 - refLine(view) - 10, 1000, view)!.cur).toBe(0);
    expect(layoutMap(tops, 600 - refLine(view), 1000, view)!.cur).toBe(1);
  });

  it('끝까지 내리면 마지막 화면에 몰린 상자까지 모두 지난다', () => {
    const m = layoutMap([0, 600, 1300, 1400], 1000, 1000, view)!;
    expect(m.here).toBe(1);
    expect(m.cur).toBe(3);
    expect(m.at[2]).toBe(1);
    expect(m.at[3]).toBe(1);
  });
});
