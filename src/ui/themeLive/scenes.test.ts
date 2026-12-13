/**
 * 테마 장식이 글자 · 버튼을 덮지 않게 (2026-12-13):
 * - 늘 날아다니는 것(꽃잎 · 낙엽 · 눈송이 · 별똥별)은 본문 뒤 공중 캔버스(air)에, 본문 위(front)엔 누르기 반응만.
 * - 봄 가지는 왼쪽 줄 · 목차 · 설정 판 자리(왼쪽)를 비우고 오른쪽 위에, 언덕은 화면 맨 아래 띠에만.
 * - 겨울 고드름은 맨 위 버튼 · 제목을 덮지 않게 짧게.
 * 캔버스 없이 그리기 호출만 모아 본다.
 */
import { describe, expect, it, vi } from 'vitest';
import type { SceneMaker, World } from './engine';
import { autumn } from './autumn';
import { dark } from './calm';
import { night } from './night';
import { spring } from './spring';
import { winter } from './winter';

type Call = { name: string; args: number[] };

/** 그리기 호출을 모으는 가짜 2D 펜 — 값을 넣는 칸(globalAlpha 등)은 그대로 받아 둔다 */
function recorder() {
  const calls: Call[] = [];
  const gradient = { addColorStop: () => {} };
  const store: Record<string, unknown> = {};
  const ctx = new Proxy(store, {
    get(target, key) {
      if (typeof key !== 'string') return undefined;
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push({ name: key, args: args.filter((a): a is number => typeof a === 'number') });
        return key.startsWith('create') ? gradient : undefined;
      };
    },
    set(target, key, value) { if (typeof key === 'string') target[key] = value; return true; },
  });
  return { g: ctx as unknown as CanvasRenderingContext2D, calls };
}

const IMG = { complete: true, naturalWidth: 20, naturalHeight: 20 } as unknown as HTMLImageElement;
const world = (W: number, H: number): World => ({
  W, H, t: 1, dense: 1, narrow: W < 720,
  mouse: { x: -9999, y: -9999, vx: 0, vy: 0, on: false },
  img: () => IMG,
});
const drawn = (calls: Call[]) => calls.filter((c) => c.name === 'drawImage').length;

describe('늘 날아다니는 것은 본문 뒤', () => {
  const cases: [string, SceneMaker][] = [['봄 꽃잎', spring], ['가을 낙엽', autumn], ['겨울 눈송이', winter]];
  for (const [name, make] of cases) {
    it(`${name}: air에 그리고, 누르기 전 front는 비어 있다`, () => {
      const w = world(1440, 810);
      const scene = make(w);
      scene.step(w, 0.016);
      expect(scene.air, `${name}은 air 층이 있어야 한다`).toBeTypeOf('function');
      const air = recorder();
      scene.air!(air.g, w);
      expect(drawn(air.calls)).toBeGreaterThan(0);
      const front = recorder();
      scene.front(front.g, w);
      expect(drawn(front.calls)).toBe(0);
    });
  }

  it('밤 별똥별: 저절로 지나가는 것과 꼬리 가루는 air, 누르기 전 front는 비어 있다', () => {
    // 무작위를 작게 고정해 별똥별이 바로 하나 지나가게 한다
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.001);
    const w = world(1440, 810);
    const scene = night(w);
    for (let i = 0; i < 5; i++) scene.step(w, 0.05);
    const air = recorder();
    scene.air!(air.g, w);
    expect(drawn(air.calls)).toBeGreaterThan(0);
    expect(air.calls.filter((c) => c.name === 'arc').length).toBeGreaterThan(0);
    const front = recorder();
    scene.front(front.g, w);
    expect(drawn(front.calls) + front.calls.filter((c) => c.name === 'arc').length).toBe(0);
    random.mockRestore();
  });

  it('다크 반딧불: 평소엔 air, 눌러 부르면 모여든 것만 front', () => {
    // 반딧불 자리 · 오는지는 무작위라 고정한다 (모두 누른 자리 가까이, 모두 온다)
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.3);
    const w = world(1440, 810);
    const scene = dark(w);
    scene.step(w, 0.016);
    const before = recorder();
    scene.front(before.g, w);
    expect(before.calls.filter((c) => c.name === 'arc').length).toBe(0);
    scene.tap?.(w, 720, 400);
    scene.step(w, 0.016);
    const after = recorder();
    scene.front(after.g, w);
    expect(after.calls.filter((c) => c.name === 'arc').length).toBeGreaterThan(0);
    random.mockRestore();
  });
});

describe('봄 장식 자리', () => {
  for (const [W, H] of [[1440, 810], [390, 844]] as const) {
    it(`${W}×${H}: 가지는 오른쪽 절반, 언덕은 맨 아래 띠에만`, () => {
      const w = world(W, H);
      const scene = spring(w);
      const back = recorder();
      scene.back(back.g, w);
      const branch = back.calls.filter((c) => c.name === 'bezierCurveTo');
      expect(branch.length).toBe(2);
      for (const c of branch) for (let i = 0; i < c.args.length; i += 2) expect(c.args[i]!).toBeGreaterThan(W / 2);
      // 언덕 윤곽(lineTo) 중 화면 바닥이 아닌 점은 모두 아래 70px 안
      const hill = back.calls.filter((c) => c.name === 'lineTo' && c.args[1]! < H);
      expect(hill.length).toBeGreaterThan(0);
      for (const c of hill) expect(c.args[1]!).toBeGreaterThan(H - 70);
    });
  }
});

describe('겨울 고드름', () => {
  it('다 자라도 맨 위 60px 안 — 맨 위 버튼 · 제목을 덮지 않는다', () => {
    const w = world(1440, 810);
    const scene = winter(w);
    for (let i = 0; i < 600; i++) scene.step(w, 0.05); // 30초: 모두 다 자란다
    const back = recorder();
    scene.back(back.g, w);
    // 고드름 끝(0, len)은 quadraticCurveTo의 끝점
    const tips = back.calls.filter((c) => c.name === 'quadraticCurveTo' && c.args[2] === 0).map((c) => c.args[3]!);
    expect(tips.length).toBeGreaterThan(10);
    expect(Math.max(...tips)).toBeLessThanOrEqual(60);
  });
});
