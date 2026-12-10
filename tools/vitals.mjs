/**
 * 화면 속도 세 수치(LCP · CLS · INP)를 폰 조건으로 잰다 — Pixel 7 · CPU 4배 느리게 · Lighthouse 모바일 회선(150ms · 1.6Mbps).
 * 생명과학 NEW 모의 데이터로 만든 배포판을 띄워 놓고 잰다 (DECISIONS 2026-12-10):
 *   VITE_DATA_SOURCE=mock npx vite build --mode bio --outDir dist-bio
 *   npx vite preview --outDir dist-bio --port 4330 --strictPort
 *   node tools/vitals.mjs http://localhost:4330/ 3
 * 좋음 기준: LCP < 2500ms · CLS < 0.1 · INP < 200ms. 회차마다 흔들리니 3회 이상의 가운데 값으로 본다.
 */
import { chromium, devices } from '@playwright/test';
const [, , base, runsArg] = process.argv;
const RUNS = Number(runsArg ?? 3);

const observe = () => {
  const v = { lcp: 0, lcpEl: '', cls: 0, inp: 0, inpName: '' };
  window.__v = v;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { v.lcp = e.renderTime || e.startTime; const el = e.element; v.lcpEl = el ? el.tagName + '.' + (el.className?.baseVal ?? el.className ?? '').toString().split(' ')[0] : ''; } }).observe({ type: 'largest-contentful-paint', buffered: true });
  let win = 0, first = 0, last = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput) continue; if (win && e.startTime - last < 1000 && e.startTime - first < 5000) win += e.value; else { win = e.value; first = e.startTime; } last = e.startTime; v.cls = Math.max(v.cls, win); } }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (!e.interactionId) continue; if (e.duration > v.inp) { v.inp = e.duration; v.inpName = e.name + '@' + (e.target?.textContent ?? '').trim().slice(0, 20); } } }).observe({ type: 'event', durationThreshold: 16, buffered: true });
};

async function open(browser) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => { localStorage.setItem('wingwing:home-tour-v1', '1'); localStorage.setItem('wingwing:tour-v1', '1'); });
  await ctx.addInitScript(observe);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
  await page.addLocatorHandler(page.getByRole('dialog', { name: '사용법 안내' }), async (t) => { await t.getByRole('button', { name: /건너뛰기|시작하기/ }).first().click(); });
  return { ctx, page };
}
const read = (page) => page.evaluate(() => ({ ...window.__v }));
const settle = (page) => page.waitForTimeout(2500);

const START = 'button[aria-label^="생명과학 NEW 학습 시작"]';
const MAP = 'button.rail-focus';
const scenes = {
  // 홈을 처음 열기(LCP·CLS) → "학습 시작" 누르기(INP)
  async 홈(page) {
    await page.goto(base);
    await page.locator(START).waitFor(); await settle(page);
    const load = await read(page);
    await page.locator(START).click({ noWaitAfter: true }); await page.locator('.read-box').first().waitFor({ timeout: 120000 }); await settle(page);
    const r = await read(page);
    return { ...load, inp: r.inp, inpName: r.inpName };
  },
  // 과목 화면(새로고침 직후 과목으로 들어가 본문이 그려질 때까지: CLS) → 탐험 맵 열기(INP)
  async 과목(page) {
    await page.goto(base);
    await page.locator(START).click(); await page.locator('.read-box').first().waitFor({ timeout: 120000 }); await settle(page);
    await page.evaluate(() => { window.__v.inp = 0; window.__v.inpName = ''; });
    await page.locator(MAP).click({ noWaitAfter: true }); await page.locator('.fb-primary-btn').waitFor({ timeout: 120000 }); await settle(page);
    const r = await read(page);
    return { lcp: NaN, cls: r.cls, inp: r.inp, inpName: r.inpName };
  },
  // 탐험 맵: 탐험 시작 → 갈림길 → 개념 열기(INP)
  async 탐험맵(page) {
    await page.goto(base);
    await page.locator(START).click(); await page.locator('.read-box').first().waitFor({ timeout: 120000 });
    await page.locator(MAP).click(); await page.locator('.fb-primary-btn').waitFor({ timeout: 120000 }); await settle(page);
    await page.evaluate(() => { window.__v.inp = 0; window.__v.inpName = ''; window.__v.cls = 0; });
    await page.locator('.fb-primary-btn').click({ noWaitAfter: true });
    const ov = page.getByRole('dialog', { name: '장 전체 지도' });
    await ov.getByRole('button', { name: '자연관에서 자연선택으로' }).click();
    await ov.getByRole('button', { name: /^아리스토텔레스/ }).click();
    await page.getByRole('region', { name: '개념 본문' }).waitFor({ timeout: 120000 }); await settle(page);
    const r = await read(page);
    return { lcp: NaN, cls: r.cls, inp: r.inp, inpName: r.inpName };
  },
};

const browser = await chromium.launch();

const out = {};
for (const [name, fn] of Object.entries(scenes)) {
  const rows = [];
  for (let i = 0; i < RUNS; i++) { const { ctx, page } = await open(browser); try { rows.push(await fn(page)); } catch (e) { rows.push({ err: String(e).slice(0, 120) }); } await ctx.close(); }
  const ok = rows.filter((r) => !r.err);
  const med = (k) => { const a = ok.map((r) => r[k]).filter((x) => !Number.isNaN(x)).sort((a, b) => a - b); return a.length ? a[Math.floor(a.length / 2)] : NaN; };
  out[name] = { LCP: Math.round(med('lcp')), CLS: +med('cls').toFixed(3), INP: Math.round(med('inp')), lcpEl: ok.at(-1)?.lcpEl, inpOn: ok.at(-1)?.inpName, errors: rows.filter((r) => r.err).map((r) => r.err) };
}
console.table(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { LCP: v.LCP, CLS: v.CLS, INP: v.INP, 'LCP 요소': v.lcpEl, 'INP 동작': v.inpOn }])));
for (const [k, v] of Object.entries(out)) if (v.errors.length) console.log(k, v.errors);
await browser.close();
