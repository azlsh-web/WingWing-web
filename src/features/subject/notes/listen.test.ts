import { describe, expect, it } from 'vitest';
import { relocateIndex, sideOf } from './Listen';

describe('sideOf: 읽는 곳이 화면 어디에 있나', () => {
  const view = { top: 60, bottom: 700 };
  it('화면 안이면 0', () => expect(sideOf({ top: 300, bottom: 320 }, view)).toBe(0));
  it('위로 벗어나면 -1', () => expect(sideOf({ top: 10, bottom: 40 }, view)).toBe(-1));
  it('아래로 벗어나면 1', () => expect(sideOf({ top: 900, bottom: 920 }, view)).toBe(1));
  it('경계에 걸쳐 조금이라도 보이면 0', () => expect(sideOf({ top: 690, bottom: 720 }, view)).toBe(0));
});

describe('relocateIndex: 듣는 중 목차로 옮긴 곳부터 이어 듣기', () => {
  // 장 c1 아래 단원 u1 · u2, 장 c2 아래 단원 u3 · u4 (u3은 읽을 글이 없다)
  const parent: Record<string, string> = { u1: 'c1', u2: 'c1', u3: 'c2', u4: 'c2' };
  const chainOf = (u: string) => (parent[u] ? [parent[u]] : []);
  const order = ['u1', 'u2', 'u3', 'u4'];
  const lines = [{ unitId: 'u1' }, { unitId: 'u1' }, { unitId: 'u2' }, { unitId: 'u4' }, { unitId: 'u4' }];
  it('단원을 고르면 그 단원의 첫 문장', () => expect(relocateIndex(lines, order, 'u2', chainOf)).toBe(2));
  it('장을 고르면 그 아래 첫 단원의 첫 문장', () => expect(relocateIndex(lines, order, 'c1', chainOf)).toBe(0));
  it('고른 단원에 읽을 글이 없으면 뒤로 가장 가까운 단원', () => expect(relocateIndex(lines, order, 'u3', chainOf)).toBe(3));
  it('장 아래 첫 단원에 글이 없어도 그 장에서 이어진다', () => expect(relocateIndex(lines, order, 'c2', chainOf)).toBe(3));
  it('맨 위로(null)면 첫 문장', () => expect(relocateIndex(lines, order, null, chainOf)).toBe(0));
  it('범위 밖 단원이면 -1 (따라가기만 멈춘다)', () => expect(relocateIndex(lines, order, 'zz', chainOf)).toBe(-1));
  it('뒤에 읽을 글이 하나도 없으면 -1', () => expect(relocateIndex([{ unitId: 'u1' }], order, 'u3', chainOf)).toBe(-1));
});
