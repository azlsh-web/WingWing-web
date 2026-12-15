/**
 * 🎧 쌤 목소리 미리 만들기 — lines.mjs가 뽑은 문장을 이 PC의 GPU(WebGPU)로 만들어 <열쇠>.ogg로 저장한다.
 * 열쇠 · 모델 · 다듬기 횟수 · Opus 줄이기는 앱 코드(audioKey · modelVoice · wavToOpus)를 그대로 불러 쓴다 — 앱이 찾는 열쇠와 같게.
 * node tools/tts-pregen/make.mjs <origin> <lines.json> <outDir> [kbps=24] [forward|reverse] [프로필 이름]
 *   reverse = 목록 끝에서부터 — 하나 더 띄워 GPU를 같이 쓰게(서로 만난 곳에서 멈춘다, 프로필 이름은 달리)
 *   origin: npx vite --mode bio (VITE_TTS_MODEL_URL로 모델 주소를 줄 수 있다). 이미 있는 파일은 건너뛴다 — 멈췄다 다시 돌려도 이어서.
 * Playwright 프로필은 짧은 경로(%TEMP%/wwp-tts)에 둔다 — 긴 경로면 Cache Storage가 깨진다. 모델(약 400MB)을 한 번만 받는다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [origin, linesFile, outDir, kbps = '24', order = 'forward', profile = 'wwp-tts'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const lines = JSON.parse(readFileSync(linesFile, 'utf8'));
const log = (s) => { console.log(s); appendFileSync(`${outDir}.log`, s + '\n'); };

const ctx = await chromium.launchPersistentContext(join(tmpdir(), profile), { channel: 'chromium', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = ctx.pages()[0] ?? await ctx.newPage();
page.setDefaultTimeout(0);
page.on('worker', (w) => w.on('console', (m) => { if (m.text().includes('[🎧]')) log('[worker] ' + m.text()); }));
await page.goto(origin);
const ep = await page.evaluate(async () => {
  const mv = await import('/src/features/subject/notes/tts/modelVoice.ts');
  localStorage.removeItem(mv.GPU_KEY);
  mv.downloadModel();
  if (!(await mv.modelSettled())) throw new Error('모델을 못 꺼냄');
  return 'ok';
});
log(`모델 준비 ${ep}, 문장 ${lines.length}개`);

// 열쇠 먼저 — 이미 만든 것은 건너뛴다
const keys = await page.evaluate(async (ls) => {
  const { audioKey } = await import('/src/features/subject/notes/tts/audioStore.ts');
  return Promise.all(ls.map((l) => audioKey(l.speaker, l.text)));
}, lines);
let todo = lines.map((l, i) => ({ ...l, key: keys[i] })).filter((l) => !existsSync(join(outDir, `${l.key}.ogg`)));
if (order === 'reverse') todo = todo.reverse();
log(`남은 문장 ${todo.length}개`);

const t0 = Date.now();
let done = 0, audioSec = 0, bytes = 0;
const BATCH = 20;
for (let i = 0; i < todo.length; i += BATCH) {
  // 다른 프로세스가 이미 만든 것은 건너뛴다 — 묶음을 통째로 다른 쪽이 만들었으면 만난 것이니 멈춘다
  const part = todo.slice(i, i + BATCH).filter((l) => !existsSync(join(outDir, `${l.key}.ogg`)));
  if (!part.length) { log('다른 쪽과 만남 — 멈춤'); break; }
  const made = await page.evaluate(async ({ part, bitrate }) => {
    const mv = await import('/src/features/subject/notes/tts/modelVoice.ts');
    const ogg = await import('/src/features/subject/notes/tts/ogg.ts');
    const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
    const out = [];
    for (const l of part) {
      try {
        const wav = await (await mv.speakWithModel(l.text, l.speaker)).arrayBuffer();
        const o = await ogg.wavToOpus(wav, bitrate);
        if (!o) throw new Error('Opus로 못 줄임');
        out.push({ key: l.key, data: b64(new Uint8Array(await o.arrayBuffer())), sec: (wav.byteLength - 44) / 2 / 44100 });
      } catch (e) {
        out.push({ key: l.key, error: String(e) });
      }
    }
    return out;
  }, { part, bitrate: Number(kbps) * 1000 });
  for (const m of made) {
    if (m.error) { log(`실패 ${m.key.slice(0, 12)} ${m.error}`); continue; }
    const buf = Buffer.from(m.data, 'base64');
    writeFileSync(join(outDir, `${m.key}.ogg`), buf);
    done++; audioSec += m.sec; bytes += buf.length;
  }
  const el = (Date.now() - t0) / 1000;
  log(`${done}/${todo.length} · 소리 ${(audioSec / 3600).toFixed(2)}시간 · ${(bytes / 1048576).toFixed(1)}MB · ${Math.round(el)}초 · 만들기/소리 ${(el / Math.max(1, audioSec)).toFixed(3)}`);
}
log('끝');
await ctx.close();
