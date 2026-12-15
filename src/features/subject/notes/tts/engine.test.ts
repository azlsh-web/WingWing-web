import { describe, expect, it } from 'vitest';
import { soundOk } from './engine';
import { gpuWorth } from './modelVoice';

describe('WebGPU 소리 점검', () => {
  it('보통 소리는 통과', () => expect(soundOk(Float32Array.from([0, 0.2, -0.5, 0.1]))).toBe(true));
  it('숫자가 아니면 실패 — GPU가 계산을 어긋냈다', () => expect(soundOk(Float32Array.from([0.1, Number.NaN]))).toBe(false));
  it('완전 무음 · 빈 소리는 실패', () => {
    expect(soundOk(new Float32Array(100))).toBe(false);
    expect(soundOk(new Float32Array(0))).toBe(false);
  });
});

describe('이 기기에서 WebGPU를 써 볼지', () => {
  it('처음 · 첫 문장 전에 끊긴 게 두 번까지는 써 본다', () => {
    expect(gpuWorth(null)).toBe(true);
    expect(gpuWorth('2')).toBe(true);
  });
  it('안 된 적이 있거나 세 번 끊겼으면 wasm', () => {
    expect(gpuWorth('off')).toBe(false);
    expect(gpuWorth('3')).toBe(false);
  });
});
