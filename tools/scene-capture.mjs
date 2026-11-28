// 장면 판 캡처: 헤드리스 Chrome(--remote-debugging-port=9334)에 붙어 장면마다 PC·폰 스크린샷을 남긴다.
// 쓰는 법: chrome --headless=new --remote-debugging-port=9334 --user-data-dir=<임시> 를 띄우고, npm run dev 뒤
//   node tools/scene-capture.mjs http://localhost:5173 <출력 폴더> [장면id,...]
// 결과는 설계 지도(claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b)의 장면 판 scenes/ 로 올린다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , base, outDir, only] = process.argv;
mkdirSync(outDir, { recursive: true });
// 다른 세션 Chrome과 부딪히면 CDP_PORT로 바꾼다 (기본 9334)
const port = Number(process.env.CDP_PORT) || 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 40; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch { /* 아직 */ }
    await sleep(250);
  }
  throw new Error(`헤드리스 Chrome이 ${port}에 없어요`);
}
const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const wait = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; wait.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id, method, params })); });
const js = async (code) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'js'); return r.result.value; };

const PC = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };

// 공통 손놀림 — 2026-11-28 재설계 화면 기준(왼쪽 줄 · 폰 아래 막대 = nav "학습 도구", 홈 = 학기 ‹ › + 과목 카드)
const H = `
const sl=(ms)=>new Promise(r=>setTimeout(r,ms));
const q=(s)=>document.querySelector(s);
const qa=(s)=>[...document.querySelectorAll(s)];
const vis=(el)=>!!el&&el.getBoundingClientRect().width>0;
const byText=(t,sel='button',root=document)=>[...(root||document).querySelectorAll(sel)].find(b=>vis(b)&&b.textContent.replace(/\\s+/g,' ').trim().startsWith(t));
const byLabel=(re,root=document)=>[...(root||document).querySelectorAll('button')].find(b=>vis(b)&&re.test(b.getAttribute('aria-label')||''));
const click=async(el,ms=700)=>{ if(!el) throw new Error('없음'); el.click(); await sl(ms); };
const skip=async()=>{ for(let i=0;i<3;i++){ const b=byText('건너뛰기'); if(!b) break; b.click(); await sl(300);} };
await skip();
// 홈에서 과목 열기: 카드 본문(.hs-open). 지난번 보던 단원부터 열린다
const openSubject=async()=>{ await click(q('.hs-open')||byLabel(/학습 시작/),1500); await sl(1200); await skip(); };
const rail=(re)=>byLabel(re,q('nav[aria-label="학습 도구"]'));
// 빈칸 · OX · 3지 · 5지: PC는 줄에 바로, 폰은 가운데 ⚔️ 다이얼을 먼저 연다 (2026-11-28)
const railPick=async(re,ms=900)=>{ let b=rail(re); if(!b){ await click(rail(/^도전$/),500); b=rail(re); } await click(b,ms); };
// 📒 다이얼은 고른 뒤에도 열려 있으니, 열려 있으면 누르지 않는다(누르면 닫힘)
const openDial=async()=>{ const h=qa('.rail-dial-hub').find(vis); if(h&&h.getAttribute('aria-expanded')!=='true') await click(h,600); };
const region=()=>qa('section.qp').find(vis);
// OX → ① 범위(전체) → ② 첫 문제집 → ③ 도전 줄
const toRange=async()=>{ await railPick(/^OX/,900); const all=byText('모두 선택','button',region()); if(all&&!all.disabled) await click(all,400); };
const toBuckets=async()=>{ await toRange(); await click(q('.fp-next'),700); await click(q('.fp-book-btn'),800); }; // 첫 문제집(이름은 과목마다 — 'WingWing I' 등)
const pickBucket=async(t)=>{ const bs=qa('[aria-label="도전"] button').filter(x=>!x.disabled); await click(bs.find(x=>x.textContent.trim().startsWith(t))||bs[0],900); };
const dlg=()=>qa('[role="dialog"]').find(vis);
const startPop=async()=>{ await click(byText('시작','button',dlg()),1500); };
const solveNow=async(t='모두')=>{ await toBuckets(); await pickBucket(t); await startPop(); };
const answer=async(t='O')=>{ const bs=qa('.solve-choices button').filter(x=>!x.disabled); await click(bs.find(x=>x.textContent.trim().startsWith(t))||bs[0],900); };
const next=async()=>{ const n=byText('다음 ›')||byText('다음'); if(n) await click(n,700); };
const leave=async()=>{ await click(byLabel(/^나가기$/),1200); };
const openSettings=async()=>{ let s=qa('[data-tour="settings"]').find(vis); if(!s){ await click(rail(/^목차/),700); s=qa('[data-tour="settings"]').find(vis); } await click(s,800); };
`;
const SEEN = `localStorage.clear(); ['wingwing:tour-v1','wingwing:home-tour-v1'].forEach(k=>localStorage.setItem(k,'1')); localStorage.setItem('wingwing:news-seen', JSON.stringify(['*']));`;
// pre = 새로고침 전에 localStorage에 넣을 것 — 펫쌤 켜기(설명 · 🎧 · 컨닝 펫쌤)
const PET = `localStorage.setItem('wingwing:show-notes','1');`;

// 장면 id = 설계 지도 장면 판의 흐름(F0~F11 · H0~H3) + 단계. 지도는 scenes/<id>-pc.webp · -phone.webp 를 쓴다
const scenes = [
  { id: 'h0-home', q: '?viewer=1', steps: '' },
  { id: 'h0-in', q: '?viewer=1', steps: `await openSubject(); if(!qa('[data-tour="settings"]').find(vis)) await click(rail(/^목차/),900);` },
  { id: 'h1-open', q: '?viewer=1', steps: `await openSubject();` },
  { id: 'h2-term', q: '', steps: `const p=byLabel(/^앞 학기/); if(p&&!p.disabled) await click(p,900);` }, // 넘기는 학기 = 오늘 학기 + 과목이 있는 학기(샘플은 한 학기라 그대로)
  { id: 'h3-edit', q: '', steps: `await click(byLabel(/고치기(, 할 일 있음)?$/),1000);` },
  { id: 'h3-day', q: '', steps: `await click(byLabel(/고치기(, 할 일 있음)?$/),1000); const d=qa('.cal-grid button:not([disabled])').filter(vis); await click(d[Math.min(12,d.length-1)],900);` },
  { id: 'f0-read', q: '?viewer=1', pre: PET, steps: `await openSubject();` },
  // 폰 ⚔️ 다이얼 펼침 (PC는 다이얼이 없어 개념 화면 그대로)
  { id: 'f0-dial', q: '?viewer=1', steps: `await openSubject(); await openDial();` },
  { id: 'f1-listen', q: '?viewer=1', pre: PET, steps: `await openSubject(); await click(q('.listen-main'),2200);` },
  { id: 'f2-toc', q: '?viewer=1', steps: `await openSubject(); await click(rail(/^목차/),900);` },
  { id: 'f3-range', q: '?viewer=1', steps: `await openSubject(); await toRange();` },
  { id: 'f3-books', q: '?viewer=1', steps: `await openSubject(); await toRange(); await click(q('.fp-next'),900);` },
  { id: 'f3-buckets', q: '?viewer=1', steps: `await openSubject(); await toBuckets();` },
  { id: 'f3-ask', q: '?viewer=1', pre: PET, steps: `await openSubject(); await toBuckets(); await pickBucket('모두');` },
  { id: 'f4-again', q: '?viewer=1', steps: `await openSubject(); await solveNow(); await answer(); await leave(); await railPick(/^OX/,1000);` },
  { id: 'f5-solve', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow();` },
  { id: 'f5-graded', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); await answer('X');` },
  { id: 'f5-peek', q: '?viewer=1', pre: PET, draw: true, steps: `await openSubject(); await solveNow(); await next(); await click(byLabel(/: 컨닝 \\(남은/),900);` },
  { id: 'f5-end', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); for(let i=0;i<14&&!q('.solve.is-end');i++){ await answer().catch(()=>{}); await sl(300); await next(); await sl(500); }` },
  { id: 'f6-open', q: '?viewer=1', pre: PET, steps: `await openSubject(); await toBuckets(); await pickBucket('모두'); const sw=qa('[role="switch"]').find((x)=>vis(x)&&/풀이 방식/.test(x.getAttribute('aria-label')||'')); if(sw&&sw.getAttribute('aria-checked')!=='true') await click(sw,400); await startPop(); await next();` },
  { id: 'f7-exit', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); await answer(); await next(); await leave();` },
  { id: 'f8-pick', q: '?viewer=1', steps: `await openSubject(); await railPick(/^빈칸/,1000);` },
  { id: 'f8-cello', q: '?viewer=1', steps: `await openSubject(); await railPick(/^빈칸/,900); await click(q('.cp-start'),1600);` },
  { id: 'f9-pick', q: '?viewer=1', steps: `await openSubject(); await click(rail(/오답노트/),1000);` },
  { id: 'f9-list', q: '?viewer=1', steps: `await openSubject(); await solveNow(); await answer('X'); await leave(); await click(rail(/오답노트/),900); await click(q('.np-start'),1500);` },
  // 📒 목록에서 유형 거르기: 폰은 ⚔️ 다이얼(모두 · OX · 3지 · 5지), PC는 줄의 같은 네 칸 — OX만
  { id: 'f9-type', q: '?viewer=1', steps: `await openSubject(); await solveNow(); await answer('X'); await leave(); await click(rail(/오답노트/),900); await click(q('.np-start'),1500); await railPick(/^OX/,900); await openDial();` },
  { id: 'f10-go', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); await answer(); await next(); await leave(); await click(q('.resume-float-go'),1500);` },
  { id: 'f11-settings', q: '?viewer=1', steps: `await openSubject(); await openSettings();` },
];

// 컨닝 10초 동안 개념 칸에 빛 펜 한 획 (PC = 누른 채 끌기, 폰 = 0.18초 멈췄다 끌기). 떼기 전에 찍는다 — 떼면 0.5초 뒤 옅어진다
async function lightPen(touch) {
  const r = await js(`const m=document.querySelector('main.col-2'); const b=m.getBoundingClientRect(); return {x:b.left+b.width*0.25,y:b.top+b.height*0.3,w:b.width*0.45}`);
  const pts = Array.from({ length: 14 }, (_, i) => ({ x: r.x + (r.w * i) / 13, y: r.y + Math.sin(i / 2.2) * 18 }));
  if (touch) {
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] }); await sleep(280);
    for (const p of pts.slice(1)) { await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await sleep(16); }
  } else {
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: pts[0].x, y: pts[0].y, button: 'left', clickCount: 1 });
    for (const p of pts.slice(1)) { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1 }); await sleep(16); }
  }
  await sleep(120);
}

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
      await js(SEEN + (s.pre ?? '') + ' location.reload();').catch(() => {});
      await sleep(1600);
      await js(H + s.steps);
      if (s.draw) await lightPen(vp.mobile);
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
