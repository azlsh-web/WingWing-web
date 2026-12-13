/**
 * 탐험 대결 합성 효과음은 ⚙️ 🔊 소리 스위치 · 효과음 크기를 따른다 (2026-12-13, 전엔 소리를 꺼도 났다).
 * 브라우저 없이 가짜 AudioContext로 몇 번 만들고 얼마나 크게 내는지만 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sound = vi.hoisted(() => ({ level: 0 }));
vi.mock('../../sound/prefs', () => ({ liveLevel: () => sound.level }));

/** 램프로 정한 크기를 모아 둔다 */
const peaks: number[] = [];
let made = 0;
class FakeParam {
  setValueAtTime() { return this; }
  linearRampToValueAtTime(v: number) { peaks.push(v); return this; }
  exponentialRampToValueAtTime() { return this; }
}
class FakeCtx {
  state = 'running';
  currentTime = 0;
  destination = {};
  constructor() { made++; }
  createOscillator() { return { type: '', frequency: new FakeParam(), connect() {}, start() {}, stop() {} }; }
  createGain() { return { gain: new FakeParam(), connect() {} }; }
  resume() { return Promise.resolve(); }
}

beforeEach(() => {
  vi.resetModules();
  peaks.length = 0;
  made = 0;
  vi.stubGlobal('window', { AudioContext: FakeCtx });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('대결 효과음과 소리 설정', () => {
  it('소리를 꺼 두면(크기 0) 아무 소리도 내지 않고 AudioContext도 만들지 않는다', async () => {
    sound.level = 0;
    const sfx = await import('./battleSfx');
    sfx.playHitSfx(3, true);
    sfx.playWrongSfx();
    sfx.playHintSfx();
    sfx.playVictorySfx();
    sfx.playReturnChimeSfx('final');
    expect(made).toBe(0);
    expect(peaks).toEqual([]);
  });

  it('켜 두면 효과음 크기만큼 줄여서 낸다', async () => {
    sound.level = 1;
    const full = await import('./battleSfx');
    full.playWrongSfx();
    const loud = [...peaks];
    expect(loud.length).toBeGreaterThan(0);

    vi.resetModules();
    peaks.length = 0;
    sound.level = 0.5;
    const half = await import('./battleSfx');
    half.playWrongSfx();
    expect(peaks.length).toBe(loud.length);
    peaks.forEach((v, i) => expect(v).toBeCloseTo(loud[i]! * 0.5, 5));
  });
});
