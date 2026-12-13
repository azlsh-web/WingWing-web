import { describe, expect, test } from 'vitest';
import { muxOggOpus, oggCrc, opusSamples, wavSamples } from './ogg';
import { toWav } from './supertonic';
import { toEvict } from './audioStore';

/** Ogg 페이지들을 읽는다 (검사값 확인 포함) */
function pages(bytes: Uint8Array) {
  const out: { flags: number; granule: number; packets: number[]; crcOk: boolean }[] = [];
  let at = 0;
  while (at < bytes.length) {
    expect(String.fromCharCode(...bytes.slice(at, at + 4))).toBe('OggS');
    const v = new DataView(bytes.buffer, bytes.byteOffset + at);
    const n = bytes[at + 26]!;
    const lacing = [...bytes.slice(at + 27, at + 27 + n)];
    const len = 27 + n + lacing.reduce((s, x) => s + x, 0);
    const page = bytes.slice(at, at + len);
    const crc = new DataView(page.buffer).getUint32(22, true);
    page.fill(0, 22, 26);
    const packets: number[] = [];
    let cur = 0;
    for (const l of lacing) { cur += l; if (l < 255) { packets.push(cur); cur = 0; } }
    out.push({ flags: bytes[at + 5]!, granule: v.getUint32(6, true), packets, crcOk: oggCrc(page) === crc });
    at += len;
  }
  return out;
}

describe('🎧 미리 만든 소리 작게 담기 (Ogg Opus)', () => {
  test('Opus 묶음의 표본 수를 첫 바이트로 센다 — CELT 20ms 한 프레임 = 960, 두 프레임 = 1920', () => {
    expect(opusSamples(Uint8Array.of(0b11111_0_00))).toBe(960); // config 31 = CELT 20ms, c=0
    expect(opusSamples(Uint8Array.of(0b11111_0_01))).toBe(1920);
    expect(opusSamples(Uint8Array.of(0b00001_0_00))).toBe(960); // SILK 20ms
    expect(opusSamples(Uint8Array.of(0b11111_0_11, 3))).toBe(2880);
  });
  test('머리(OpusHead) · 태그 · 소리 페이지, 검사값이 맞고 마지막 표본 위치 = 지연 + 원래 길이', () => {
    const pk = Array.from({ length: 300 }, (_, i) => new Uint8Array(160 + (i % 3) * 200).fill(0b11111_0_00)); // 300 × 20ms, 255바이트 넘는 묶음 포함
    const total = 300 * 960 - 500;
    const ps = pages(muxOggOpus(pk, 44100, total, 312));
    expect(ps.every((p) => p.crcOk)).toBe(true);
    expect(ps[0]!.flags).toBe(2);
    expect(ps.at(-1)!.flags & 4).toBe(4);
    expect(ps.at(-1)!.granule).toBe(312 + total);
    expect(ps.slice(2).flatMap((p) => p.packets)).toEqual(pk.map((p) => p.length)); // 묶음이 쪼개지거나 빠지지 않는다
    for (let i = 3; i < ps.length; i++) expect(ps[i]!.granule).toBeGreaterThanOrEqual(ps[i - 1]!.granule);
  });
  test('우리 WAV를 다시 표본으로 — 줄이기 전 단계', () => {
    const s = Float32Array.from({ length: 100 }, (_, i) => Math.sin(i / 5) * 0.5);
    const back = wavSamples(toWav(s, 44100))!;
    expect(back.rate).toBe(44100);
    expect(back.samples.length).toBe(100);
    for (let i = 0; i < 100; i++) expect(back.samples[i]).toBeCloseTo(s[i]!, 3);
    expect(wavSamples(new ArrayBuffer(10))).toBeNull();
  });
});

test('🎧 기기 저장 한도: 넘으면 오래 안 쓴 것부터 90% 아래로, 방금 넣은 것은 남긴다', () => {
  const idx = { a: [40, 1], b: [40, 3], c: [40, 2], d: [40, 0] } as Record<string, [number, number]>;
  expect(toEvict(idx, 200)).toEqual([]);
  expect(toEvict(idx, 150)).toEqual(['d']); // 160 → 120
  expect(toEvict(idx, 150, 'd')).toEqual(['a']);
  expect(toEvict(idx, 100)).toEqual(['d', 'a']); // 160 → 80 (90 이하)
});
