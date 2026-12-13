import { afterEach, describe, expect, test, vi } from 'vitest';
import { gpuAllowed, isBadSound, watchdog } from './gpuPolicy';

describe('🎧 WebGPU를 쓸지', () => {
  test('스위치 · 지원 · 지난 결과', () => {
    expect(gpuAllowed({ hasGpu: true, mark: null })).toBe(true);
    expect(gpuAllowed({ hasGpu: true, mark: 'ok' })).toBe(true);
    expect(gpuAllowed({ hasGpu: true, mark: 'bad' })).toBe(false);
    expect(gpuAllowed({ hasGpu: true, mark: 'trying' })).toBe(false); // 지난번에 해 보다가 탭이 죽었다
    expect(gpuAllowed({ hasGpu: false, mark: null })).toBe(false);
    expect(gpuAllowed({ use: false, hasGpu: true, mark: 'ok' })).toBe(false); // 되돌림 스위치
  });
  test('고장 난 소리: NaN · 무한대 · 글자가 있는데 무음', () => {
    expect(isBadSound(new Float32Array([0.2, -0.4]), '안녕')).toBe(false);
    expect(isBadSound(new Float32Array([0.2, NaN]), '안녕')).toBe(true);
    expect(isBadSound(new Float32Array([Infinity]), '안녕')).toBe(true);
    expect(isBadSound(new Float32Array(100), '안녕하세요')).toBe(true);
    expect(isBadSound(new Float32Array(0), '안녕하세요')).toBe(true);
    expect(isBadSound(new Float32Array(100), '…')).toBe(false); // 읽을 글자가 없으면 조용할 수 있다
  });
});

describe('🎧 멈춤 감시', () => {
  afterEach(() => { vi.useRealTimers(); });
  test('시간이 지나면 알리고, 끄면 알리지 않는다', () => {
    vi.useFakeTimers();
    const stalled = vi.fn();
    const w = watchdog(stalled);
    w.start(1000);
    w.stop();
    vi.advanceTimersByTime(5000);
    expect(stalled).not.toHaveBeenCalled();
    w.start(1000);
    vi.advanceTimersByTime(1000);
    expect(stalled).toHaveBeenCalledTimes(1);
  });
  test('컴퓨터가 잠들었다 깨어 시간이 훌쩍 지난 것은 판단하지 않고 다시 잰다', () => {
    vi.useFakeTimers();
    const stalled = vi.fn();
    watchdog(stalled).start(1000);
    vi.setSystemTime(Date.now() + 60_000);
    vi.advanceTimersByTime(1000);
    expect(stalled).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(stalled).toHaveBeenCalledTimes(1);
  });
});
