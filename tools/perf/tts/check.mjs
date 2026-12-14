/**
 * 두 가지 확인. node tools/perf/tts/check.mjs <정식 모델 폴더> [int8 폴더] [run.mjs가 소리를 저장한 폴더]
 *  1) WebGPU 소리가 wasm과 같은가 — 난수를 고정해 같은 문장을 만들어 맞대 본다
 *  2) 모델 소리가 최대치(±1)를 넘는 일이 얼마나 잦은가, 그리고 담은 WAV(toWav)에는 잘린 표본이 남지 않는가
 *  그리고 저장한 배속 소리에 끊김(가운데 무음 구멍)이 있는지 센다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

const [official, int8, wavDir] = process.argv.slice(2);
const TEXTS = [
  '자, 여기서 잠깐 멈춰 볼까요?',
  '세포막은 인지질 이중층으로 되어 있어서 물에 잘 녹는 물질은 그냥 지나가기 어려워요.',
  '미토콘드리아는 세포가 쓸 에너지를 만드는 곳이에요!',
  '그럼 광합성의 명반응은 어디에서 일어날까요?',
  '정답은 틸라코이드 막이에요, 꼭 기억해 두세요.',
  '시험에 정말 자주 나오니까 별표 세 개!',
];
const { server, origin } = await serve({ official, int8 });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(ep) {
  const context = await browser.newContext();
  // 고정 난수 — 같은 문장이면 두 실행기가 같은 잡음에서 시작한다
  await context.addInitScript(() => {
    let s = 1;
    window.seed = (n) => { s = n >>> 0 || 1; };
    Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(600_000);
  await page.goto(origin);
  await page.waitForFunction(() => window.ready);
  await page.evaluate((c) => window.load(c), { ep });
  return page;
}
const pcm = (b64) => { const b = Buffer.from(b64, 'base64'); const out = new Float32Array((b.length - 44) / 2); for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(44 + i * 2) / 32768; return out; };
async function make(page, text, seed) {
  await page.evaluate((n) => window.seed(n), seed);
  const info = await page.evaluate((t) => window.say(t, { keep: 'x' }), text);
  return { info, wav: pcm(await page.evaluate(() => window.wav('x'))) };
}

const gpu = await open('webgpu');
const cpu = await open('wasm');
const same = [];
for (const [i, t] of TEXTS.slice(0, 3).entries()) {
  const a = await make(cpu, t, i + 7);
  const b = await make(gpu, t, i + 7);
  let err = 0, sig = 0;
  for (let k = 0; k < Math.min(a.wav.length, b.wav.length); k++) { err += (a.wav[k] - b.wav[k]) ** 2; sig += a.wav[k] ** 2; }
  same.push({ 길이_wasm: a.wav.length, 길이_gpu: b.wav.length, 차이_dB: +(10 * Math.log10(sig / (err || 1e-12))).toFixed(1) });
}
console.log(JSON.stringify({ 'WebGPU와 wasm 비교(dB, 클수록 같다)': same }));

const rows = [];
let wavClipped = 0, wavPeak = 0;
for (let n = 0; n < 60; n++) {
  const { info, wav } = await make(gpu, TEXTS[n % TEXTS.length], 1000 + n * 37);
  rows.push(info);
  // 담은 16비트 값이 끝(±32767)에 닿았으면 잘린 것
  for (const x of wav) { const a = Math.abs(x); if (a > wavPeak) wavPeak = a; if (a >= 32767 / 32768) wavClipped++; }
}
console.log(JSON.stringify({ 만든_문장: rows.length, 잘린_문장: rows.filter((r) => r.clipped > 0).length, 최대값_1_초과: rows.filter((r) => r.peak > 1).length, 최대값: Math.max(...rows.map((r) => r.peak)), 잘린_표본_합: rows.reduce((s, r) => s + r.clipped, 0), '0.95 넘는 문장': rows.filter((r) => r.peak > 0.95).length, '담은 WAV 최대값': +wavPeak.toFixed(4), '담은 WAV에서 잘린 표본': wavClipped }));
await browser.close();
server.close();

for (const f of (wavDir ? readdirSync(wavDir) : []).filter((x) => x.endsWith('.wav')).sort()) {
  const x = pcm(readFileSync(join(wavDir, f)).toString('base64'));
  let first = 0, last = x.length - 1;
  while (first < x.length && Math.abs(x[first]) < 1e-3) first++;
  while (last > first && Math.abs(x[last]) < 1e-3) last--;
  // 정확히 0이 3ms 넘게 이어지는 구멍 (말 사이 쉼은 정확히 0이 아니다)
  let holes = 0, run = 0, peak = 0;
  for (let i = first; i <= last; i++) {
    if (x[i] === 0) run++;
    else { if (run > 72) holes++; run = 0; }
    peak = Math.max(peak, Math.abs(x[i]));
  }
  console.log(JSON.stringify({ 파일: f, 초: +((last - first) / 24000).toFixed(2), 구멍: holes, 최대값: +peak.toFixed(3) }));
}
