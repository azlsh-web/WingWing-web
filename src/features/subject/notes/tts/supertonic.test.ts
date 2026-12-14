import { describe, expect, test } from 'vitest';
import * as ort from 'onnxruntime-web/wasm';
import { PEAK, prepareText, synthesize, textIds, toWav, type Cfgs, type Sessions } from './supertonic';

describe('Supertonic 글 준비 (원본 helper.js와 같은 규칙)', () => {
  test('한글은 자모로 풀고(NFKD), 끝에 마침표, <ko>로 감싼다', () => {
    const t = prepareText('세포  호흡');
    expect(t.startsWith('<ko>') && t.endsWith('.</ko>')).toBe(true);
    expect(t).toBe(`<ko>${'세포 호흡'.normalize('NFKD')}.</ko>`);
  });
  test('기호 정리: 따옴표 · 대시 · 슬래시 · 앞 공백', () => {
    expect(prepareText('A—B / “C” , 끝!')).toBe(`<ko>${'A-B "C", 끝!'.normalize('NFKD')}</ko>`);
  });
  test('모르는 글자는 -1', () => {
    expect(textIds('ab', [0, 0, 0, 0])).toEqual([-1, -1]);
    const idx = Array.from({ length: 200 }, (_, i) => i * 2);
    expect(textIds('a', idx)).toEqual([194]);
  });
});

describe('추론 순서와 텐서 모양 (가짜 세션)', () => {
  test('길이 예측 → 인코딩 → steps번 걷어내기 → 소리, 예측 길이로 자른다', async () => {
    const cfgs: Cfgs = { ae: { sample_rate: 1000, base_chunk_size: 10 }, ttl: { chunk_compress_factor: 2, latent_dim: 3 } };
    const calls: string[] = [];
    const fake = (name: string, out: (feeds: Record<string, ort.Tensor>) => Record<string, ort.Tensor>) =>
      ({ run: async (feeds: Record<string, ort.Tensor>) => { calls.push(name); return out(feeds); } }) as unknown as ort.InferenceSession;
    const s: Sessions = {
      dp: fake('dp', () => ({ duration: new ort.Tensor('float32', new Float32Array([1]), [1]) })), // 1초
      textEnc: fake('enc', () => ({ text_emb: new ort.Tensor('float32', new Float32Array(4), [1, 4]) })),
      vectorEst: fake('vec', (f) => {
        expect(f.noisy_latent!.dims).toEqual([1, 6, 50]); // 1000샘플 / (10×2) = 50칸, 3×2 = 6
        return { denoised_latent: new ort.Tensor('float32', new Float32Array(300).fill(0.1), [1, 6, 50]) };
      }),
      vocoder: fake('voc', () => ({ wav_tts: new ort.Tensor('float32', new Float32Array(1200).fill(0.5), [1, 1200]) })),
    };
    const style = { ttl: new ort.Tensor('float32', new Float32Array(2), [1, 1, 2]), dp: new ort.Tensor('float32', new Float32Array(2), [1, 1, 2]) };
    const wav = await synthesize(ort, s, cfgs, Array.from({ length: 70000 }, (_, i) => i % 100), style, '안녕', 3, 1);
    expect(calls).toEqual(['dp', 'enc', 'vec', 'vec', 'vec', 'voc']);
    expect(wav.length).toBe(1000);
  });
  test('WAV 머리: RIFF · 16bit 모노', () => {
    const buf = toWav(new Float32Array([0, 1, -1]), 44100);
    const v = new DataView(buf);
    expect(String.fromCharCode(...new Uint8Array(buf, 0, 4))).toBe('RIFF');
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getInt16(46, true)).toBe(32111); // 0.98 × 32767
    expect(v.getInt16(48, true)).toBe(-32112);
  });
  test('최대치를 넘는 문장은 잘라 내지 않고 전체를 줄여 담는다', () => {
    const v = new DataView(toWav(new Float32Array([0.5535, 1.107, -1.05]), 44100));
    const s = [0, 1, 2].map((i) => v.getInt16(44 + i * 2, true) / 32767);
    expect(s[1]).toBeCloseTo(PEAK, 3);
    expect(s[0]! / s[1]!).toBeCloseTo(0.5, 3); // 비율 그대로 = 모양이 안 바뀐다
    expect(s[2]! / s[1]!).toBeCloseTo(-1.05 / 1.107, 3);
  });
  test('최대치 안쪽 소리는 그대로 담는다', () => {
    const v = new DataView(toWav(new Float32Array([0.5, -0.98]), 44100));
    expect(v.getInt16(44, true)).toBe(16383);
    expect(v.getInt16(46, true)).toBe(-32112);
  });
});
