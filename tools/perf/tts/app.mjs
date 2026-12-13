/**
 * 🎧 빌드한 앱 그대로(모의 데이터 · vercel.json의 헤더 · 앱의 worker)를 실제 Chromium에서 눌러 본다.
 * node tools/perf/tts/app.mjs <정식 모델 폴더> [gpu|nogpu|nowasmgpu|gpufail|same]
 *   gpu = WebGPU를 켠 브라우저 · nogpu = WebGPU를 끈 브라우저 · nowasmgpu = WebGPU용 wasm 파일만 못 받게(자동 대체 확인)
 *   gpufail = WebGPU로 세 번째 문장을 만들 때 고장을 낸다(듣는 도중 대체 — 기기 목소리가 섞이지 않아야 한다)
 *   same = 빌드한 두 worker에 같은 난수로 같은 문장을 맡겨 속도 · 소리 차이(dB)를 잰다 (화면은 누르지 않는다)
 * 모델 폴더는 onnx/ · voice_styles/(F1~F5 · M1~M5 중 앱이 찾는 것)를 가진 폴더. 없는 목소리는 F3로 대신 준다.
 * 하는 일: ⚙️ 받기 → 🎧(첫 소리까지) → 미리 만들기 몇 문장 → 새로고침 → 🎧(남긴 소리가 모델보다 먼저 나오는지).
 */
import { execSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const [models, mode = 'gpu'] = process.argv.slice(2);
const MODEL_PORT = 8791;
const APP_PORT = 8792;
const out = join(tmpdir(), 'ww-tts-app');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

function send(res, file, headers) {
  res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': statSync(file).size });
  createReadStream(file).pipe(res);
}
const listen = (port, handler) => new Promise((ok) => { const s = createServer(handler); s.listen(port, '127.0.0.1', () => ok(s)); });

if (!process.env.WW_NO_BUILD || !existsSync(join(out, 'index.html'))) {
  execSync(`npx vite build --outDir "${out}" --emptyOutDir`, { cwd: repo, stdio: 'ignore', env: { ...process.env, VITE_DATA_SOURCE: 'mock', VITE_TTS_MODEL_URL: `http://127.0.0.1:${MODEL_PORT}` } });
}
const modelServer = await listen(MODEL_PORT, (req, res) => {
  const rel = normalize(new URL(req.url, 'http://x').pathname.slice(1));
  let file = join(models, rel);
  if (!rel.startsWith('..') && !existsSync(file) && rel.startsWith('voice_styles')) file = join(models, 'voice_styles', 'F3.json');
  if (rel.startsWith('..') || !existsSync(file)) { res.writeHead(404, { 'Access-Control-Allow-Origin': '*' }); res.end(); return; }
  send(res, file, { 'Access-Control-Allow-Origin': '*' });
});
// 배포와 같은 헤더(CSP 포함) — 엔진 파일이 CSP에 걸리면 여기서 드러난다
const siteHeaders = Object.fromEntries(JSON.parse(readFileSync(join(repo, 'vercel.json'), 'utf8')).headers[0].headers.map((h) => [h.key, h.value]));
const served = [];
const appServer = await listen(APP_PORT, (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  served.push(path);
  if (mode === 'nowasmgpu' && /ort-wasm.*(asyncify|jsep|jspi).*\.wasm$/.test(path)) { res.writeHead(404); res.end(); return; }
  const rel = normalize(path.slice(1));
  let file = join(out, rel);
  if (rel.startsWith('..') || !existsSync(file) || statSync(file).isDirectory()) file = join(out, 'index.html');
  if (mode === 'same' && /tts(Gpu)?\.worker.*\.js$/.test(file)) {
    // 문장마다 같은 잡음에서 시작하게 worker 안의 난수를 글자에서 정한다
    const seed = 'let __s=1;Math.random=()=>{__s^=__s<<13;__s>>>=0;__s^=__s>>>17;__s^=__s<<5;__s>>>=0;return __s/4294967296};self.addEventListener("message",(e)=>{if(e.data.type==="speak"){let h=7;for(const c of e.data.text)h=(h*31+c.charCodeAt(0))>>>0;__s=h||1}});\n';
    res.writeHead(200, { ...siteHeaders, 'Content-Type': 'text/javascript' });
    res.end(seed + readFileSync(file, 'utf8'));
    return;
  }
  if (mode === 'gpufail' && /ttsGpu\.worker.*\.js$/.test(file)) {
    const break3 = 'let __n=0;self.addEventListener("message",(e)=>{if(e.data.type==="speak"&&++__n===3)self.postMessage({type:"gpu-failed",reason:"시험용 고장",remember:true})});\n';
    res.writeHead(200, { ...siteHeaders, 'Content-Type': 'text/javascript' });
    res.end(break3 + readFileSync(file, 'utf8'));
    return;
  }
  send(res, file, siteHeaders);
});

const gpuArgs = mode === 'nogpu' ? ['--disable-gpu', '--disable-features=WebGPU'] : ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', ...gpuArgs] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addInitScript(() => {
  localStorage.setItem('wingwing:home-tour-v1', '1');
  localStorage.setItem('wingwing:tour-v1', '1');
  localStorage.setItem('wingwing:show-notes', '1');
  // worker와 주고받는 말 · 실제로 튼 소리의 때를 적어 둔다
  window.__log = [];
  const note = (what, extra) => window.__log.push({ t: performance.now(), what, ...extra });
  const Real = window.Worker;
  window.Worker = class extends Real {
    constructor(...a) {
      super(...a);
      this.addEventListener('message', (e) => note(`w:${e.data.type}`, { id: e.data.id, bytes: e.data.wav?.byteLength, backend: e.data.backend, reason: e.data.reason, remember: e.data.remember }));
    }
    postMessage(m, ...rest) { note(`p:${m.type}`, { id: m.id, text: m.text }); super.postMessage(m, ...rest); }
  };
  if ('speechSynthesis' in window) window.speechSynthesis.speak = () => note('browser-voice');
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    this.addEventListener('playing', () => { if (this.duration > 0.1) note('sound', { sec: +this.duration.toFixed(2), src: this.src }); }, { once: true });
    return play.apply(this, a);
  };
});
const errors = [];
let page;
/** 새 탭을 연다 — 같은 브라우저 저장소(받은 모델 · 남긴 소리)는 그대로 */
async function fresh() {
  await page?.close();
  page = await context.newPage();
  page.setDefaultTimeout(600_000);
  page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy|webgpu|wasm/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('crash', () => errors.push('탭이 죽음'));
}
await fresh();

const log = () => page.evaluate(() => window.__log);
const now = () => page.evaluate(() => performance.now());
async function openSubject() {
  await page.goto(`http://127.0.0.1:${APP_PORT}/`);
  await page.getByRole('button', { name: '학습 시작' }).first().click({ timeout: 60_000 });
  await page.locator('.read-box').first().waitFor();
  const tour = page.getByRole('dialog', { name: '사용법 안내' });
  if (await tour.waitFor({ timeout: 4000 }).then(() => true, () => false)) await tour.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click();
}
const listenButton = () => page.getByRole('button', { name: '듣기', exact: true });
async function firstSound(since) {
  await page.waitForFunction((t) => window.__log.some((e) => e.what === 'sound' && e.t > t), since);
  return (await log()).find((e) => e.what === 'sound' && e.t > since);
}
/** speak를 보낸 때 ~ done을 받은 때 */
const sentences = (entries) => entries.filter((e) => e.what === 'w:done').map((d) => {
  const p = entries.find((e) => e.what === 'p:speak' && e.id === d.id);
  const audio = d.bytes ? (d.bytes - 44) / 2 / 44100 : 0;
  return { make_ms: Math.round(d.t - p.t), audio_s: +audio.toFixed(2) };
});

if (mode === 'same') {
  const TEXTS = [
    '자, 여기서 잠깐 멈춰 볼까요?',
    '세포막은 인지질 이중층으로 되어 있어서 물에 잘 녹는 물질은 그냥 지나가기 어려워요.',
    '그래서 세포는 막에 박힌 운반 단백질을 써서 필요한 물질을 골라 들이는데, 이때 농도가 낮은 쪽에서 높은 쪽으로 옮기려면 에이티피의 에너지가 꼭 필요해요.',
  ];
  await page.goto(`http://127.0.0.1:${APP_PORT}/`);
  const assets = readdirSync(join(out, 'assets'));
  const run = async (name) => {
    const url = `/assets/${assets.find((f) => f.startsWith(`${name}.worker`))}`;
    return page.evaluate(async ([src, texts, base]) => {
      const w = new Worker(src, { type: 'module' });
      const next = (types) => new Promise((ok, no) => {
        const on = (e) => {
          if (e.data.type === 'gpu-failed' || e.data.type === 'failed') { w.removeEventListener('message', on); no(new Error(`${e.data.type} ${e.data.reason ?? ''}`)); }
          else if (types.includes(e.data.type)) { w.removeEventListener('message', on); ok(e.data); }
        };
        w.addEventListener('message', on);
      });
      let t = performance.now();
      w.postMessage({ type: 'load', base, download: true });
      const ready = await next(['ready']);
      const loadMs = Math.round(performance.now() - t);
      const rows = [];
      // 첫 바퀴는 데우기(WebGPU는 문장 길이마다 셰이더를 처음 만든다), 둘째 바퀴를 잰다
      for (let round = 0; round < 2; round++) {
        for (const [i, text] of texts.entries()) {
          t = performance.now();
          w.postMessage({ type: 'speak', id: round * 10 + i, text, voice: 'F3' });
          const { wav } = await next(['done']);
          rows.push({ round, ms: Math.round(performance.now() - t), pcm: Array.from(new Int16Array(wav, 44)) });
        }
      }
      w.terminate();
      return { backend: ready.backend, loadMs, rows };
    }, [url, TEXTS, `http://127.0.0.1:${MODEL_PORT}`]);
  };
  const cpu = await run('tts');
  const gpu = await run('ttsGpu');
  for (const r of [cpu, gpu]) {
    const warm = r.rows.filter((x) => x.round === 1);
    const sec = warm.reduce((n, x) => n + x.pcm.length / 44100, 0);
    console.log(JSON.stringify({ 실행기: r.backend, 받고_꺼내기_ms: r.loadMs, 첫_문장_ms: r.rows[0].ms, 처음_바퀴_ms: r.rows.slice(0, 3).map((x) => x.ms), 둘째_바퀴_ms: warm.map((x) => x.ms), 실시간_대비: +(warm.reduce((n, x) => n + x.ms, 0) / 1000 / sec).toFixed(3) }));
  }
  console.log(JSON.stringify({ 'wasm과 WebGPU 소리 차이_dB(클수록 같다)': cpu.rows.slice(0, 3).map((a, i) => {
    const b = gpu.rows[i];
    let err = 0, sig = 0;
    for (let k = 0; k < Math.min(a.pcm.length, b.pcm.length); k++) { err += (a.pcm[k] - b.pcm[k]) ** 2; sig += a.pcm[k] ** 2; }
    return { 길이: [a.pcm.length, b.pcm.length], dB: +(10 * Math.log10(sig / (err || 1))).toFixed(1) };
  }), 콘솔: [...new Set(errors)].slice(0, 8) }));
  await browser.close();
  modelServer.close();
  appServer.close();
  process.exit(0);
}

await openSubject();
await listenButton().click(); // 받아 둔 모델이 없으면 ⚙️로 안내한다
const download = page.getByRole('button', { name: '받기' });
let t0 = await now();
await download.click();
await page.getByRole('button', { name: '지우기' }).waitFor();
const loadMs = Math.round((await now()) - t0);
const backend = (await log()).find((e) => e.what === 'w:ready')?.backend ?? '(알림 없음)';
await page.keyboard.press('Escape');
t0 = await now();
await listenButton().click();
const s1 = await firstSound(t0);
// 문장 30개까지(글이 모자라면 40초 동안 더 안 늘 때까지) — 이어 만들어도 탭이 죽지 않는지
for (let seen = -1, at = Date.now(); ;) {
  const n = (await log()).filter((e) => e.what === 'w:done').length;
  if (n > seen) { seen = n; at = Date.now(); }
  if (n >= 30 || Date.now() - at > 40_000) break;
  await page.waitForTimeout(1000);
}
// 글이 짧으면 다 읽고 이미 멈췄을 수 있다
const stopButton = page.getByRole('button', { name: '듣기 중지' });
if (await stopButton.count()) await stopButton.click();
const made = sentences(await log());
const total = made.reduce((s, m) => ({ make: s.make + m.make_ms, audio: s.audio + m.audio_s }), { make: 0, audio: 0 });
const first = await log();
console.log(JSON.stringify({ 첫_탭_대체: first.filter((e) => e.what === 'w:gpu-failed').map((e) => e.reason), 첫_탭_준비: first.filter((e) => e.what === 'w:ready').map((e) => e.backend), 첫_탭_기기_목소리: first.filter((e) => e.what === 'browser-voice').length, 첫_탭_튼_문장: first.filter((e) => e.what === 'sound').length }));
console.log(JSON.stringify({ 모드: mode, 실행기: backend, 받고_꺼내기_ms: loadMs, 첫_소리_ms: Math.round(s1.t - t0), 만든_문장: made.length, 실시간_대비: +(total.make / 1000 / total.audio).toFixed(3), 문장_ms: made.slice(0, 8).map((m) => m.make_ms) }));

// 다시 열기: 모델은 꺼내야 하지만 남긴 소리는 바로 나와야 한다
await fresh();
await openSubject();
t0 = await now();
await listenButton().click();
const s2 = await firstSound(t0);
await page.waitForFunction(() => window.__log.some((e) => e.what === 'w:ready' || e.what === 'w:failed'), undefined, { timeout: 120_000 });
const after = await log();
const ready = after.find((e) => e.what === 'w:ready');
console.log(JSON.stringify({ 다시_열고_첫_소리_ms: Math.round(s2.t - t0), 모델_준비_ms: ready ? Math.round(ready.t - t0) : null, 소리가_모델보다_먼저: ready ? s2.t < ready.t : true, 실행기: ready?.backend ?? '(알림 없음)' }));
console.log(JSON.stringify({ 대체: (await log()).filter((e) => e.what === 'w:gpu-failed').map((e) => ({ 까닭: e.reason, 기억: e.remember })), 기기_기억: await page.evaluate(() => localStorage.getItem('wingwing:tts-gpu')), 기기_목소리로_읽음: (await log()).filter((e) => e.what === 'browser-voice').length }));
console.log(JSON.stringify({ 받은_엔진: [...new Set(served.filter((p) => p.endsWith('.wasm') && p.includes('ort')))], 콘솔: [...new Set(errors)].slice(0, 8) }));
await browser.close();
modelServer.close();
appServer.close();
