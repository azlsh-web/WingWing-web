import { describe, expect, it } from 'vitest';
import { sideOf } from './Listen';

describe('sideOf: 읽는 곳이 화면 어디에 있나', () => {
  const view = { top: 60, bottom: 700 };
  it('화면 안이면 0', () => expect(sideOf({ top: 300, bottom: 320 }, view)).toBe(0));
  it('위로 벗어나면 -1', () => expect(sideOf({ top: 10, bottom: 40 }, view)).toBe(-1));
  it('아래로 벗어나면 1', () => expect(sideOf({ top: 900, bottom: 920 }, view)).toBe(1));
  it('경계에 걸쳐 조금이라도 보이면 0', () => expect(sideOf({ top: 690, bottom: 720 }, view)).toBe(0));
});
