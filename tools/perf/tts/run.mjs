/**
 * 🎧 쌤 목소리를 실제 Chromium에서 잰다: 모델 꺼내기 · 문장 만들기(실시간의 몇 배) · CPU 느리게 · 스레드 · WebGPU · INT8 · 배속.
 * node tools/perf/tts/run.mjs <정식 모델 폴더> <INT8 모델 폴더> <소리 저장 폴더> [묶음: base,speed,threads,gpu,int8,opt,wav]
 * 모델 폴더는 onnx/ · voice_styles/를 가진 폴더(Hugging Face 파일 그대로). 저장소 밖에 둔다.
 *   정식: https://huggingface.co/supertone-oss-archive/supertonic-3 (onnx/*, voice_styles/F3·F5)
 *   INT8(비공식): https://huggingface.co/soniqo/Supertonic-3-ONNX-INT8 (onnx/*.onnx 네 개)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

const [official, int8, outDir, which = 'base,speed,threads,gpu,int8,opt,wav'] = process.argv.slice(2);
const want = new Set(which.split(','));
mkdirSync(outDir, { recursive: true });
// 펫쌤 설명과 비슷한 길이의 문장 (짧은 · 보통 · 긴)
const TEXTS = [
  '자, 여기서 잠깐 멈춰 볼까요?',
  '세포막은 인지질 이중층으로 되어 있어서 물에 잘 녹는 물질은 그냥 지나가기 어려워요.',
  '그래서 세포는 막에 박힌 운반 단백질을 써서 필요한 물질을 골라 들이는데, 이때 농도가 낮은 쪽에서 높은 쪽으로 옮기려면 에이티피의 에너지가 꼭 필요해요.',
];
const { server, origin } = await serve({ official, int8 });
const browser = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
console.log(JSON.stringify({ PC: cpus()[0].model.trim(), 코어: cpus().length, 메모리_GB: Math.round(totalmem() / 1e9), chromium: browser.version() }));

async function open({ isolated = false, throttle = 1, ...load }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(600_000);
  await page.goto(`${origin}/${isolated ? '?isolated=1' : ''}`);
  await page.waitForFunction(() => window.ready);
  const cdp = await context.newCDPSession(page);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const info = await page.evaluate((c) => window.load(c), load);
  return { context, page, info };
}

async function run(label, config, speeds = [1.05]) {
  try {
    const { context, page, info } = await open(config);
    await page.evaluate((t) => window.say(t), TEXTS[1]); // 첫 번은 데우기
    const rows = [];
    for (const speed of speeds) for (const t of TEXTS) rows.push({ speed, ...(await page.evaluate(([x, s]) => window.say(x, { speed: s }), [t, speed])) });
    const sum = (speed) => {
      const r = rows.filter((x) => x.speed === speed);
      return { speed, 만든_s: +(r.reduce((n, x) => n + x.gen_ms, 0) / 1000).toFixed(2), 소리_s: +r.reduce((n, x) => n + x.audio_s, 0).toFixed(2), 실시간_대비: +(r.reduce((n, x) => n + x.gen_ms, 0) / 1000 / r.reduce((n, x) => n + x.audio_s, 0)).toFixed(2), 문장_ms: r.map((x) => x.gen_ms), 최대값: Math.max(...r.map((x) => x.peak)), 잘린_표본: r.reduce((n, x) => n + x.clipped, 0) };
    };
    console.log(JSON.stringify({ 안: label, 꺼내기_ms: info.load_ms, 부분: info.parts, 격리: info.isolated, 결과: speeds.map(sum) }));
    await context.close();
  } catch (e) {
    console.log(JSON.stringify({ 안: label, 실패: String(e.message ?? e).split('\n')[0].slice(0, 300) }));
  }
}

if (want.has('base')) for (const throttle of [1, 4, 6]) await run(`지금(wasm 1줄) CPU÷${throttle}`, { throttle });
if (want.has('speed')) await run('지금 · 모델 속도 1.05/1.58/2.1/2.63', {}, [1.05, 1.575, 2.1, 2.625]);
if (want.has('opt')) for (const opt of ['disabled', 'basic']) for (const throttle of [1, 4]) await run(`그래프 손질 ${opt} CPU÷${throttle}`, { opt, throttle });
if (want.has('threads')) for (const threads of [2, 4]) await run(`wasm ${threads}줄(격리)`, { threads, isolated: true });
if (want.has('gpu')) await run('WebGPU', { ep: 'webgpu' });
if (want.has('int8')) for (const throttle of [1, 4]) await run(`INT8(비공식) CPU÷${throttle}`, { model: 'int8', throttle });
if (want.has('wav')) {
  // 귀로 비교할 소리: 배속마다 ① 앱 방식(<audio> 늘이기) ② 모델 속도 · INT8 1배속
  const { context, page } = await open({});
  const text = TEXTS[2];
  await page.evaluate((t) => window.say(t, { keep: 'base' }), text);
  const save = (name, b64) => writeFileSync(join(outDir, name), Buffer.from(b64, 'base64'));
  save('1x_official.wav', await page.evaluate(() => window.wav('base')));
  for (const rate of [1.5, 2, 2.5]) {
    save(`${rate}x_A_playbackRate.wav`, await page.evaluate((r) => window.stretched('base', r), rate));
    await page.evaluate(([t, s]) => window.say(t, { speed: s, keep: 'fast' }), [text, 1.05 * rate]);
    save(`${rate}x_B_model_speed.wav`, await page.evaluate(() => window.wav('fast')));
  }
  await context.close();
  const q = await open({ model: 'int8' });
  await q.page.evaluate((t) => window.say(t, { keep: 'q' }), text);
  save('1x_int8.wav', await q.page.evaluate(() => window.wav('q')));
  await q.context.close();
  console.log(JSON.stringify({ 소리_저장: outDir }));
}
await browser.close();
server.close();
