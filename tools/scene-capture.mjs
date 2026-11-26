// 장면 판 캡처: 헤드리스 Chrome(--remote-debugging-port=9334)에 붙어 장면마다 PC·폰 스크린샷을 남긴다.
// 쓰는 법: chrome --headless=new --remote-debugging-port=9334 --user-data-dir=<임시> 를 띄우고, npm run dev 뒤
//   node tools/scene-capture.mjs http://localhost:5173 <출력 폴더> [장면id,...]
// 결과는 설계 지도(claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b)의 장면 판 scenes/ 로 올린다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , base, outDir, only] = process.argv;
mkdirSync(outDir, { recursive: true });
const port = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 40; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch { /* 아직 */ }
    await sleep(250);
  }
  throw new Error('헤드리스 Chrome이 9334에 없어요');
}
const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const wait = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; wait.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id, method, params })); });
const js = async (code) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'js'); return r.result.value; };

const PC = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };

// 공통 손놀림
const H = `
const sl=(ms)=>new Promise(r=>setTimeout(r,ms));
const q=(s)=>document.querySelector(s);
const byText=(t,sel='button')=>[...document.querySelectorAll(sel)].find(b=>b.textContent.replace(/\\s+/g,' ').trim().includes(t));
const click=async(el,ms=700)=>{ if(!el) throw new Error('없음'); el.click(); await sl(ms); };
const skip=async()=>{ for(let i=0;i<3;i++){ const b=byText('건너뛰기'); if(!b) break; b.click(); await sl(300);} };
await skip();
const pickF=async()=>{ const f=[...document.querySelectorAll('.fp-btn:not([disabled])')]; await click(f[0],600); const st=[...document.querySelectorAll('.fp-sets button:not(.fp-make)')]; if(st[0]) await click(st[0],900); };
const openSubject=async()=>{ await click(q('button[aria-label="학습 시작"]')||q('.side-go'),1500); await sl(1400); await skip(); };
`;
const SEEN = `localStorage.clear(); ['wingwing:tour-v1','wingwing:home-tour-v1'].forEach(k=>localStorage.setItem(k,'1')); localStorage.setItem('wingwing:news-seen', JSON.stringify(['*']));`;

const scenes = [
  { id: 'home-viewer', q: '?viewer=1', steps: '' },
  { id: 'home-admin', q: '', steps: '' },
  { id: 'home-day', q: '', steps: `await click(q('.cal button:not([disabled])')||q('.cal-day'),900);`, pcOnly: true },
  { id: 'read', q: '?viewer=1', steps: `await openSubject();` },
  { id: 'read-notes', q: '?viewer=1', steps: `await openSubject(); await click(q('.pet-menu button'),900);` },
  { id: 'settings', q: '?viewer=1', steps: `await openSubject(); await click(q('.subject [data-tour="settings"]'),800);` },
  { id: 'listen', q: '?viewer=1', steps: `await openSubject(); await click(q('.listen-main')||byText('듣기'),1500); const li=q('.read-box li'); if(li&&!q('.tts-li')) li.classList.add('tts-li');` },
  { id: 'toc-drawer', q: '?viewer=1', steps: `await openSubject(); const b=q('.toc-open-btn'); if(b&&getComputedStyle(b).display!=='none') await click(b,700);` },
  { id: 'toc-pick', q: '?viewer=1', steps: `await openSubject(); const b=q('.toc-open-btn'); if(b&&getComputedStyle(b).display!=='none') await click(b,700); const t=[...document.querySelectorAll('[data-tour="toc"] .toc-label')]; await click(t[1]||t[0],1000);` },
  { id: 'solve-pick', q: '?viewer=1', steps: `await openSubject(); await click(q('[data-tour="challenge"]'),1000);` },
  { id: 'solve', q: '?viewer=1', steps: `await openSubject(); await click(q('[data-tour="challenge"]'),900); await pickF();` },
  { id: 'solve-graded', q: '?viewer=1', steps: `await openSubject(); await click(q('[data-tour="challenge"]'),900); await pickF(); const c=[...document.querySelectorAll('.quiz button, [class*="choice"] button, button[class*="choice"]')]; await click(c[0],500); const g=byText('채점'); if(g) await click(g,900);` },
  { id: 'wrongnote', q: '?viewer=1', steps: `await openSubject(); await click(q('[data-tour="notes"]'),1200);` },
  { id: 'myquiz', q: '?viewer=1', steps: `await openSubject(); await click(q('[data-tour="challenge"]'),900); const f=[...document.querySelectorAll('.fp-btn:not([disabled])')]; await click(f[0],600); await click(q('.fp-make')||byText('내 문제 만들기'),1000);` },
  { id: 'magic', q: '', steps: `await openSubject(); const m=[...document.querySelectorAll('.subject-top button')].find(b=>(b.getAttribute('aria-label')||b.title||'').includes('마술')); await click(m,1200);`, pcOnly: true },
  { id: 'subject-admin', q: '', steps: `await openSubject();`, pcOnly: true },
];

const log = [];
for (const s of scenes) {
  if (only && !only.split(',').includes(s.id)) continue;
  for (const [dev, vp] of [['pc', PC], ['phone', PHONE]]) {
    if (dev === 'phone' && s.pcOnly) continue;
    try {
      await cdp('Emulation.setDeviceMetricsOverride', vp);
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: vp.mobile });
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
      await cdp('Page.navigate', { url: base + '/' + s.q + '#/' });
      await sleep(900);
      await js(SEEN + ' location.reload();').catch(() => {});
      await sleep(1600);
      await js(H + s.steps);
      await sleep(400);
      const info = await js(`return { w: document.documentElement.scrollWidth, vw: innerWidth, h: document.documentElement.scrollHeight }`);
      const shot = await cdp('Page.captureScreenshot', { format: 'webp', quality: 82 });
      const file = `${s.id}-${dev}.webp`;
      writeFileSync(join(outDir, file), Buffer.from(shot.data, 'base64'));
      log.push({ id: s.id, dev, file, overflowX: info.w > info.vw, ...info });
      console.log('ok', file, info.w > info.vw ? `가로넘침 ${info.w}>${info.vw}` : '');
    } catch (e) {
      log.push({ id: s.id, dev, error: String(e.message ?? e) });
      console.log('FAIL', s.id, dev, e.message ?? e);
    }
  }
}
writeFileSync(join(outDir, 'log.json'), JSON.stringify(log, null, 2));
ws.close();
process.exit(0);
