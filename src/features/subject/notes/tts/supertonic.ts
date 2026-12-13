/**
 * Supertonic 3 (Supertone, 한국어 포함 31개 언어 · 99M 매개변수 ONNX) 추론 — 브라우저 안에서만 돈다. API 토큰이 들지 않는다.
 * 원본: https://github.com/supertone-inc/supertonic/blob/main/web/helper.js (MIT). 모델: OpenRAIL-M (huggingface.co/supertone-oss-archive/supertonic-3).
 * 원본과 같은 순서(글 → 길이 예측 → 글 인코딩 → 잡음에서 여러 번 걷어내기 → 소리)이고, 다른 점만:
 * - 문장 하나씩만 읽는다(듣기가 이미 문장으로 나눠 보낸다) — 묶음 · 문단 나누기는 뺐다.
 * - 중첩 배열 대신 Float32Array 한 줄로 다룬다(문장마다 수십만 칸이라 느려서).
 * 이 파일은 ort를 받아 쓰기만 한다 — 실제 ort는 worker가 넘긴다(테스트에서 가짜 세션을 끼우게).
 */
import type * as Ort from 'onnxruntime-web';

export type Cfgs = { ae: { sample_rate: number; base_chunk_size: number }; ttl: { chunk_compress_factor: number; latent_dim: number } };
export type StyleJson = { style_ttl: { dims: number[]; data: unknown }; style_dp: { dims: number[]; data: unknown } };
export type Sessions = { dp: Ort.InferenceSession; textEnc: Ort.InferenceSession; vectorEst: Ort.InferenceSession; vocoder: Ort.InferenceSession };
export type Style = { ttl: Ort.Tensor; dp: Ort.Tensor };

const REPLACE: [string, string][] = [
  ['–', '-'], ['‑', '-'], ['—', '-'], ['_', ' '], ['“', '"'], ['”', '"'], ['‘', "'"], ['’', "'"], ['´', "'"], ['`', "'"],
  ['[', ' '], [']', ' '], ['|', ' '], ['/', ' '], ['#', ' '], ['→', ' '], ['←', ' '], ['@', ' at '],
];
const EMOJI = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu;

/** 모델이 받는 글 모양: NFKD로 풀고(한글은 자모로), 기호를 고르고, 끝에 마침표, <ko>…</ko>로 감싼다 */
export function prepareText(text: string, lang = 'ko'): string {
  let t = text.normalize('NFKD').replace(EMOJI, '');
  for (const [k, v] of REPLACE) t = t.replaceAll(k, v);
  t = t.replace(/[♥☆♡©\\]/g, '');
  t = t.replace(/ ([,.!?;:'])/g, '$1');
  t = t.replace(/"{2,}/g, '"').replace(/'{2,}/g, "'");
  t = t.replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]}…。」』】〉》›»]$/.test(t)) t += '.';
  return `<${lang}>${t}</${lang}>`;
}

/** 글자(코드 포인트) → 모델의 글자 번호. 모르는 글자는 -1 (원본과 같다) */
export function textIds(prepared: string, indexer: number[]): number[] {
  const out: number[] = [];
  for (let j = 0; j < prepared.length; j++) {
    const cp = prepared.codePointAt(j)!;
    out.push(cp < indexer.length ? indexer[cp]! : -1);
  }
  return out;
}

/** 목소리 JSON(중첩 배열) → 텐서 둘 */
export function styleFrom(ort: typeof Ort, json: StyleJson): Style {
  const flat = (v: unknown) => new Float32Array((v as unknown[]).flat(Infinity) as number[]);
  return {
    ttl: new ort.Tensor('float32', flat(json.style_ttl.data), json.style_ttl.dims),
    dp: new ort.Tensor('float32', flat(json.style_dp.data), json.style_dp.dims),
  };
}

/** 표준 정규분포 (Box-Muller) */
function gauss(): number {
  const u1 = Math.max(0.0001, Math.random());
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * Math.random());
}

/**
 * 한 문장 → 소리(−1~1, cfgs.ae.sample_rate Hz). steps = 잡음 걷어내기 횟수(많을수록 깨끗하고 느리다), speed = 말 빠르기.
 */
export async function synthesize(ort: typeof Ort, s: Sessions, cfgs: Cfgs, indexer: number[], style: Style, text: string, steps: number, speed = 1.05): Promise<Float32Array> {
  const ids = textIds(prepareText(text), indexer);
  const n = ids.length;
  const idsTensor = new ort.Tensor('int64', BigInt64Array.from(ids, (x) => BigInt(x)), [1, n]);
  const textMask = new ort.Tensor('float32', new Float32Array(n).fill(1), [1, 1, n]);

  const dpOut = await s.dp.run({ text_ids: idsTensor, style_dp: style.dp, text_mask: textMask });
  const duration = Number((dpOut.duration!.data as Float32Array)[0]) / speed;
  const encOut = await s.textEnc.run({ text_ids: idsTensor, style_ttl: style.ttl, text_mask: textMask });
  const textEmb = encOut.text_emb!;

  // 잡음 소리 자리: 길이는 예측한 시간만큼
  const sr = cfgs.ae.sample_rate;
  const chunk = cfgs.ae.base_chunk_size * cfgs.ttl.chunk_compress_factor;
  const wavLen = Math.floor(duration * sr);
  const latentLen = Math.max(1, Math.floor((wavLen + chunk - 1) / chunk));
  const dim = cfgs.ttl.latent_dim * cfgs.ttl.chunk_compress_factor;
  let xt = new Float32Array(dim * latentLen);
  for (let i = 0; i < xt.length; i++) xt[i] = gauss();
  const latentMask = new ort.Tensor('float32', new Float32Array(latentLen).fill(1), [1, 1, latentLen]);
  const total = new ort.Tensor('float32', new Float32Array([steps]), [1]);

  for (let step = 0; step < steps; step++) {
    const out = await s.vectorEst.run({
      noisy_latent: new ort.Tensor('float32', xt, [1, dim, latentLen]),
      text_emb: textEmb,
      style_ttl: style.ttl,
      latent_mask: latentMask,
      text_mask: textMask,
      current_step: new ort.Tensor('float32', new Float32Array([step]), [1]),
      total_step: total,
    });
    xt = Float32Array.from(out.denoised_latent!.data as Float32Array);
  }
  const voc = await s.vocoder.run({ latent: new ort.Tensor('float32', xt, [1, dim, latentLen]) });
  const wav = voc.wav_tts!.data as Float32Array;
  // 모델은 덩어리 단위로 소리를 내므로 끝에 남는 꼬리를 예측한 길이로 자른다
  return wav.slice(0, Math.min(wav.length, wavLen > 0 ? wavLen : wav.length));
}

/** 담는 최대값. 모델이 가끔 ±1을 넘기는데(문장의 7%, 최대 1.11) 그대로 자르면 지직거린다 */
export const PEAK = 0.98;

/** 모델 소리 → 16bit 모노 WAV. PEAK를 넘는 문장은 그 문장 전체를 그만큼 줄여 담는다(잘림 없음) */
export function toWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  let peak = 0;
  for (const x of samples) if (Math.abs(x) > peak) peak = Math.abs(x);
  const gain = peak > PEAK ? PEAK / peak : 1;
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.floor(Math.max(-1, Math.min(1, samples[i]! * gain)) * 32767), true);
  return buf;
}
