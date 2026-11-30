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

// 공통 손놀림 — 2026-11-30 화면 기준(왼쪽 줄 ⌂ · ☰ · 펜툴 · ⚙ / 폰 아래 막대 ☰ · 보기 전환 = nav "학습 도구", 문제는 📒 → 풀기 → 범위 판 → 문제집 선택)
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
const until=async(f,ms=8000)=>{ for(let t=0;t<ms;t+=200){ const v=f(); if(v) return v; await sl(200);} return null; };
const openSubject=async()=>{ await click(await until(()=>q('.hs-open')||byLabel(/학습 시작/)),1500); await until(()=>q('main.col-2 .read-box')); await sl(600); await skip(); };
const pen=(label)=>byLabel(new RegExp('^'+label+'$'),q('[role="toolbar"][aria-label="펜툴"]'));
const firstBox=()=>qa('main.col-2 .read-box').find((b)=>{ const r=b.getBoundingClientRect(); return r.top>40&&r.bottom<innerHeight-40; })||q('main.col-2 .read-box');
const fill=async(el,text)=>{ const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; set.call(el,text); el.dispatchEvent(new Event('input',{bubbles:true})); await sl(300); };
const paperPick=async(n,i)=>{ const li=qa('.quiz-paper-question')[n]; const bs=li?[...li.querySelectorAll('.quiz-paper-choice')]:[]; if(bs[i]) await click(bs[i],700); };
const rail=(re)=>byLabel(re,q('nav[aria-label="학습 도구"]'));
const openNotes=async()=>{ await click(q('.study-view-toggle[aria-pressed=false]'),900); };
const openScope=async()=>{ await click(q('.wb-all'),900); };
const onlyOx=async()=>{ for(const b of qa('.workbook-formats button[aria-pressed="true"]')) if(b.textContent.trim()!=='OX') await click(b,300); };
// OX만 선택 → 범위 → 문제집 선택
const toRange=async()=>{ await openNotes(); await onlyOx(); await openScope(); const panel=q('.np'); const all=byText('모두 선택','button',panel); if(all&&!all.disabled) await click(all,400); await click(byText('문제집 선택','button',panel),700); };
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
const SEEN = `localStorage.clear(); ['wingwing:tour-v1','wingwing:home-tour-v1'].forEach(k=>localStorage.setItem(k,'1')); localStorage.setItem('wingwing:news-seen', JSON.stringify(['*'])); localStorage.setItem('wingwing.quizPaper','cards');`;
// pre = 새로고침 전에 localStorage에 넣을 것 — 펫쌤 켜기(설명 · 🎧 · 컨닝 펫쌤)
const PET = `localStorage.setItem('wingwing:show-notes','1');`;
// 시험지(설정 → 문제 보기, 처음 값) — SEEN은 다른 장면을 위해 카드로 둔다
const PAPER = `localStorage.setItem('wingwing.quizPaper','paper');`;

// 장면 id = 설계 지도 장면 판의 흐름(F0~F11 · H0~H3) + 단계. 지도는 scenes/<id>-pc.webp · -phone.webp 를 쓴다
const scenes = [
  { id: 'h0-home', q: '?viewer=1', steps: '' },
  { id: 'h0-in', q: '?viewer=1', steps: `await openSubject(); if(!qa('[data-tour="settings"]').find(vis)) await click(rail(/^목차/),900);` },
  { id: 'h1-open', q: '?viewer=1', steps: `await openSubject();` },
  { id: 'h2-term', q: '', steps: `const p=byLabel(/^앞 학기/); if(p&&!p.disabled) await click(p,900);` }, // 넘기는 학기 = 오늘 학기 + 과목이 있는 학기(샘플은 한 학기라 그대로)
  { id: 'h3-edit', q: '', steps: `await click(byLabel(/고치기(, 할 일 있음)?$/),1000);` },
  { id: 'h3-day', q: '', steps: `await click(byLabel(/고치기(, 할 일 있음)?$/),1000); const d=qa('.cal-grid button:not([disabled])').filter(vis); await click(d[Math.min(12,d.length-1)],900);` },
  { id: 'f0-read', q: '?viewer=1', pre: PET, steps: `await openSubject();` },
  // 장면 ID는 유지하고 오답노트 유형 버튼을 찍는다.
  { id: 'f0-dial', q: '?viewer=1', steps: `await openSubject(); await openNotes();` },
  { id: 'f1-listen', q: '?viewer=1', pre: PET, steps: `await openSubject(); await click(q('.listen-main'),2200);` },
  { id: 'f2-toc', q: '?viewer=1', steps: `await openSubject(); await click(rail(/^목차/),900);` },
  { id: 'f3-range', q: '?viewer=1', steps: `await openSubject(); await toRange();` },
  { id: 'f3-books', q: '?viewer=1', steps: `await openSubject(); await toRange(); await click(q('.fp-next'),900);` },
  { id: 'f3-buckets', q: '?viewer=1', steps: `await openSubject(); await toBuckets();` },
  { id: 'f3-ask', q: '?viewer=1', pre: PET, steps: `await openSubject(); await toBuckets(); await pickBucket('모두');` },
  { id: 'f4-again', q: '?viewer=1', steps: `await openSubject(); await solveNow(); await answer(); await leave();` },
  { id: 'f5-solve', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow();` },
  { id: 'f5-graded', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); await answer('X');` },
  { id: 'f5-peek', q: '?viewer=1', pre: PET, draw: true, steps: `await openSubject(); await solveNow(); await next(); await click(byLabel(/: 컨닝 \\(남은/),900);` },
  { id: 'f5-end', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); for(let i=0;i<14&&!q('.solve.is-end');i++){ await answer().catch(()=>{}); await sl(300); await next(); await sl(500); }` },
  { id: 'f6-open', q: '?viewer=1', pre: PET, steps: `await openSubject(); await toBuckets(); await pickBucket('모두'); const sw=qa('[role="switch"]').find((x)=>vis(x)&&/풀이 방식/.test(x.getAttribute('aria-label')||'')); if(sw&&sw.getAttribute('aria-checked')!=='true') await click(sw,400); await startPop(); await next(); await sl(1200);` },
  { id: 'f7-exit', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); await answer(); await next(); await leave();` },
  { id: 'f8-pick', q: '?viewer=1', steps: `await openSubject(); await click(byLabel(/^셀로판지$/),1000);` },
  { id: 'f8-cello', q: '?viewer=1', steps: `await openSubject(); await click(byLabel(/^셀로판지$/),900); await click(byLabel(/파랑/,q('.cello-panel')),500);` },
  { id: 'f9-pick', q: '?viewer=1', steps: `await openSubject(); await openNotes(); await openScope();` },
  { id: 'f9-list', q: '?viewer=1', steps: `await openSubject(); await solveNow(); await answer('X'); await leave(); await openNotes();` },
  // 오답노트에서 OX만 선택
  { id: 'f9-type', q: '?viewer=1', steps: `await openSubject(); await solveNow(); await answer('X'); await leave(); await openNotes(); await onlyOx();` },
  { id: 'f10-go', q: '?viewer=1', pre: PET, steps: `await openSubject(); await solveNow(); await answer(); await next(); await leave(); await click(q('.resume-float-go'),1500);` },
  { id: 'f11-settings', q: '?viewer=1', steps: `await openSubject(); await openSettings();` },
  // 시험지가 기본(11-28~29): 도전을 시작하면 시험지 → 선지를 누르면 그 자리 채점 · 오답 아래 해설 → 문항 [풀기] = 카드 풀이, × = 시험지로
  { id: 'f5-paper', q: '?viewer=1', pre: PET + PAPER, steps: `await openSubject(); await solveNow(); await until(()=>q('.quiz-paper'));` },
  { id: 'f5-paper-graded', q: '?viewer=1', pre: PET + PAPER, steps: `await openSubject(); await solveNow(); await until(()=>q('.quiz-paper')); await paperPick(0,0); await paperPick(1,1); const sc=q('.quiz-paper')?.closest('.col-scroll'); if(sc) sc.scrollTop=0; await sl(400);` },
  { id: 'f5-paper-card', q: '?viewer=1', pre: PET + PAPER, steps: `await openSubject(); await solveNow(); await until(()=>q('.quiz-paper')); await paperPick(0,1); await click(byLabel(/^1번 문제 풀기$/),1500);` },
  // 펜툴(11-29 C-PEN): 기본 개념 화면에만, PC 왼쪽 줄 안 세로 · 폰 아래 막대 위 가로. 도구를 고르고 끌어 칠한다 (주인 화면 — 친구는 펜 허용 과목만)
  { id: 'f12-pen', q: '', input: 'paint', steps: `await openSubject(); await click(pen('형광펜'),400);` },
  { id: 'f12-color', q: '', steps: `await openSubject(); await click(byLabel(/^펜 색 고르기/),500);` },
  { id: 'f12-postit', q: '', input: 'note', steps: `await openSubject(); await click(pen('포스트잇'),400);`, after: `const t=await until(()=>q('textarea[aria-label="포스트잇 내용"]'),3000); if(t) await fill(t,'시험에 나옴 — 커널 = 운영체제의 심장');` },
  { id: 'f12-pin', q: '', input: 'note', steps: `await openSubject(); await click(pen('포스트잇'),400);`, after: `const t=await until(()=>q('textarea[aria-label="포스트잇 내용"]'),3000); if(t) await fill(t,'시험에 나옴 — 커널 = 운영체제의 심장'); await click(byLabel(/^포스트잇 접기$/),1200);` },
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

// 진짜 누르기 · 끌기가 필요한 장면 (펜툴은 pointer 이벤트로만 칠한다)
async function tap(touch, x, y) {
  if (touch) { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(60); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else { await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await sleep(60); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); }
  await sleep(900);
}
async function act(kind, touch) {
  if (kind === 'note') {
    const r = await js(H + `const b=firstBox(); const r=b.getBoundingClientRect(); return {x:r.left+r.width*0.55,y:r.top+12}`);
    await tap(touch, r.x, r.y);
  }
  if (kind === 'paint') {
    // 첫 박스 첫 항목 글자 한 줄을 끈다
    const l = await js(H + `const b=firstBox(); const li=b.querySelector('[data-mark-block] li')||b.querySelector('[data-mark-block]'); const t=[...li.childNodes].find((n)=>n instanceof Text&&n.data.trim().length>6)||li.firstChild; const rg=document.createRange(); const i=t.data.search(/\\S/); rg.setStart(t,i+1); rg.setEnd(t,Math.min(t.data.length,i+14)); const r=rg.getClientRects()[0]; return {a:r.left+1,b:r.right-1,y:r.top+r.height/2}`);
    if (touch) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: l.a, y: l.y }] });
      for (let i = 1; i <= 6; i++) { await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: l.a + ((l.b - l.a) * i) / 6, y: l.y }] }); await sleep(30); }
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: l.a, y: l.y, button: 'left', clickCount: 1 });
      for (let i = 1; i <= 6; i++) { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: l.a + ((l.b - l.a) * i) / 6, y: l.y, button: 'left', buttons: 1 }); await sleep(30); }
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: l.b, y: l.y, button: 'left', clickCount: 1 });
    }
    await sleep(900);
  }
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
      if (s.input) await act(s.input, vp.mobile);
      if (s.after) await js(H.replace('await skip();', '') + s.after);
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
