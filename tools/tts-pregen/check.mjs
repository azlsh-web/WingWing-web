/**
 * 🎧 미리 만든 소리로 실제 듣기 흐름을 잰다 — 모델을 안 받은 학생 폰 흉내(Pixel 7 · CPU 4배 느리게 · 왕복 지연).
 * 로컬 서버가 Storage 흉내(/storage/v1/object/public/sounds/tts/…)를 하고, 앱은 bio 모드 + VITE_SUPABASE_URL=그 서버(키가 없어 데이터는 목 그대로).
 * node tools/tts-pregen/check.mjs <origin> <storagePort> <oggDir> <manifest.json> <nodes.json> <blocks.json> <assets.json> [초=60] [지연ms=120]
 * 재는 것: 🎧 누른 뒤 첫 소리까지, 문장 사이 빈 시간(2배속), 기기 목소리로 빠진 문장 수.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { chromium, devices } from 'playwright';
import { NEW_ID, seed } from './seed.mjs';

const [origin, port, oggDir, manifest, nodesFile, blocksFile, assetsFile, secs = '60', lag = '120'] = process.argv.slice(2);
const served = { list: 0, ogg: 0, miss: 0 };
const server = createServer((req, res) => {
  const name = basename(new URL(req.url, 'http://x').pathname);
  const h = { 'Access-Control-Allow-Origin': '*' };
  setTimeout(() => {
    if (name === `${NEW_ID}.json`) { served.list++; res.writeHead(200, { ...h, 'Content-Type': 'application/json' }); res.end(readFileSync(manifest)); return; }
    const f = join(oggDir, name);
    if (/^[0-9a-f]{64}\.ogg$/.test(name) && existsSync(f)) { served.ogg++; res.writeHead(200, { ...h, 'Content-Type': 'audio/ogg' }); res.end(readFileSync(f)); return; }
    served.miss++; res.writeHead(404, h); res.end();
  }, Number(lag));
}).listen(Number(port), '127.0.0.1');

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
page.setDefaultTimeout(120_000);
await seed(page, origin, nodesFile, blocksFile, assetsFile);
await page.evaluate(() => localStorage.setItem('wingwing:pet-voice', 'ttak'));
await ctx.addInitScript(() => {
  window.__ev = [];
  const t = () => performance.now();
  // 듣기의 <audio>는 문서에 붙어 있지 않아 이벤트가 문서로 올라오지 않는다 — play()를 부를 때 그 요소에 직접 단다
  // 🎧를 누른 순간 트는 0.01초 무음(unlock)은 빼고 쌤 목소리만
  const hooked = new WeakSet();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (!hooked.has(this)) {
      hooked.add(this);
      for (const type of ['playing', 'ended', 'error']) this.addEventListener(type, () => { if (!(this.duration < 0.1)) window.__ev.push({ type, t: t(), dur: this.duration, rate: this.playbackRate }); });
    }
    return play.call(this);
  };
  const speak = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = (u) => { window.__ev.push({ type: 'device-voice', t: t(), text: u.text.slice(0, 30) }); speak(u); };
});
await page.goto(`${origin}/#/?subject=${NEW_ID}`);
await page.reload();
const btn = page.getByRole('button', { name: '듣기', exact: true });
try {
  await btn.waitFor({ timeout: 60_000 });
} catch (e) {
  await page.screenshot({ path: 'check-fail.png' });
  console.log('🎧를 못 찾음', await page.evaluate(() => ({ hash: location.hash, units: document.querySelectorAll('[data-unit]').length, buttons: [...document.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label')).slice(0, 30) })));
  throw e;
}
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.waitForTimeout(4000); // 장을 막 연 학생: 잠깐 보고 누른다
const t0 = await page.evaluate(() => performance.now());
await btn.evaluate((b) => b.click()); // 4배 느린 CPU에서 Playwright 클릭 대기가 넘쳐서 직접 누른다
// 2배속: 1 → 1.25 → 1.5 → 2
const rate = page.locator('.listen-rate');
await rate.waitFor();
for (let i = 0; i < 3; i++) await rate.evaluate((b) => b.click());
await page.waitForTimeout(Number(secs) * 1000);
const ev = await page.evaluate(() => window.__ev);
const plays = ev.filter((e) => e.type === 'playing');
const gaps = [];
for (const e of ev.filter((x) => x.type === 'ended')) {
  const next = plays.find((p) => p.t > e.t);
  if (next) gaps.push(Math.round(next.t - e.t));
}
const sorted = [...gaps].sort((a, b) => a - b);
console.log(JSON.stringify({
  첫소리_ms: plays[0] ? Math.round(plays[0].t - t0) : null,
  문장수: ev.filter((e) => e.type === 'ended').length,
  사이_중간값_ms: sorted[Math.floor(sorted.length / 2)] ?? null,
  사이_최대_ms: sorted.at(-1) ?? null,
  배속: plays.at(-1)?.rate ?? null,
  사이_300ms넘음: gaps.filter((g) => g > 300).length,
  기기목소리: ev.filter((e) => e.type === 'device-voice').length,
  재생오류: ev.filter((e) => e.type === 'error').length,
  서버: served,
}));
await browser.close();
server.close();
