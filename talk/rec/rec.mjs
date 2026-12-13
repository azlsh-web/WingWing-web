// 발표 영상 녹화기: 로그인해 둔 크롬 프로필을 헤드리스로 띄워, 장면마다 PC 탭과 폰 탭에서
// 같은 동작을 나란히 하며 화면을 찍는다. 결과는 talk/clips/<장면>.pc.mp4 · <장면>.phone.mp4.
// 발표 페이지가 두 영상을 노트북 틀 · 폰 틀에 넣고 맞춰서 반복 재생한다.
//
// 쓰는 법 (talk3 폴더 맨 위에서):
//   node talk/rec/rec.mjs                 모든 장면
//   node talk/rec/rec.mjs home,quiz       고른 장면만
//   SHOW=1 node talk/rec/rec.mjs home     창을 띄워서 (손놀림 고칠 때)
// 먼저: 녹화 프로필(%TEMP%\wwrec) 크롬에서 아주대 구글 로그인 → 그 창은 닫는다(프로필 잠금).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scenes, H, SEEN } from './scenes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'clips');
const TMP = join(process.env.TEMP ?? '.', 'wwrec-frames');
const BASE = process.env.WW_BASE ?? 'https://wingwing-web.vercel.app';
const PROFILE = process.env.WW_PROFILE ?? join(process.env.TEMP ?? '.', 'wwrec');
const PORT = Number(process.env.CDP_PORT) || 9336;
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const SHOW = process.env.SHOW === '1';
const only = process.argv[2]?.split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

// PC는 흔한 노트북 크기, 폰은 아이폰 14 크기. 폰은 2배로 찍어 작게 줄여도 글자가 선명하게
const DEVICES = {
  pc: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
};
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

// 화면에 그리는 커서: 헤드리스 화면 녹화에는 마우스가 안 찍혀서, 보는 사람이 어디를 누르는지 알 수 있게 직접 그린다
const OVERLAY = (touch) => `(() => {
  const TOUCH = ${touch};
  const ARROW = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path d="M4 2 L4 22 L9.5 17 L13 25 L16.5 23.5 L13 15.8 L20.5 15.8 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>');
  const css = '#__rc{position:fixed;left:-100px;top:-100px;pointer-events:none;z-index:2147483647}'
    + '#__rc.arrow{width:28px;height:28px;background:url("' + ARROW + '") no-repeat;margin:-2px 0 0 -4px;transition:transform .1s}'
    + '#__rc.arrow.down{transform:scale(.85)}'
    + '#__rc.finger{width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(40,40,40,.28);border:2px solid rgba(255,255,255,.85);box-shadow:0 0 0 1px rgba(0,0,0,.25);opacity:0;transition:opacity .18s}'
    + '#__rc.finger.down{opacity:1}'
    + '.__rr{position:fixed;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid rgba(255,94,58,.9);pointer-events:none;z-index:2147483646;animation:__rr .6s ease-out forwards}'
    + '@keyframes __rr{from{transform:scale(.3);opacity:1}to{transform:scale(1.7);opacity:0}}';
  const ensure = () => {
    if (document.getElementById('__rc')) return document.getElementById('__rc');
    const s = document.createElement('style'); s.textContent = css; document.documentElement.append(s);
    const c = document.createElement('div'); c.id = '__rc'; c.className = TOUCH ? 'finger' : 'arrow';
    document.documentElement.append(c); return c;
  };
  window.__rec = {
    move(x, y) { const c = ensure(); c.style.left = x + 'px'; c.style.top = y + 'px'; },
    down(x, y) { const c = ensure(); this.move(x, y); c.classList.add('down');
      const r = document.createElement('div'); r.className = '__rr'; r.style.left = x + 'px'; r.style.top = y + 'px';
      document.documentElement.append(r); setTimeout(() => r.remove(), 700); },
    up() { ensure().classList.remove('down'); },
  };
  document.addEventListener('DOMContentLoaded', ensure);
})();`;

// ── CDP 연결 (브라우저 하나, 탭마다 세션) ──
async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try { return (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { /* 아직 */ }
    await sleep(250);
  }
  throw new Error(`크롬이 ${PORT}에 안 떠요. 녹화 프로필 크롬 창이 열려 있으면 닫아 주세요.`);
}
const chrome = spawn(CHROME, [
  `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`,
  ...(SHOW ? [] : ['--headless=new']),
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  'about:blank',
], { stdio: 'ignore' });
const ws = new WebSocket(await wsUrl());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const waiting = new Map();
const handlers = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.rej(new Error(`${w.method}: ${m.error.message}`)) : w.res(m.result); } return; }
  for (const f of handlers.get(`${m.sessionId ?? ''}|${m.method}`) ?? []) f(m.params);
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++seq; waiting.set(id, { res, rej, method });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const on = (sessionId, method, f) => { const k = `${sessionId}|${method}`; handlers.set(k, [...(handlers.get(k) ?? []), f]); };

// ── 기기 하나 = 탭 하나 ──
class Dev {
  constructor(name) { this.name = name; this.vp = DEVICES[name]; this.touch = this.vp.mobile; this.pc = !this.touch; this.phone = this.touch; this.x = this.vp.width * 0.6; this.y = this.vp.height * 0.55; }
  c(method, params) { return send(method, params, this.s); }
  async open() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
    this.s = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await this.c('Page.enable');
    await this.c('Emulation.setDeviceMetricsOverride', this.vp);
    await this.c('Emulation.setTouchEmulationEnabled', { enabled: this.touch, maxTouchPoints: this.touch ? 5 : 0 });
    if (this.touch) await this.c('Emulation.setUserAgentOverride', { userAgent: PHONE_UA, platform: 'Android' });
    await this.c('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await this.c('Page.addScriptToEvaluateOnNewDocument', { source: OVERLAY(this.touch) });
    on(this.s, 'Page.screencastFrame', (p) => {
      if (this.frames) this.frames.push({ data: p.data, t: p.metadata.timestamp });
      this.c('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
    });
  }
  // 페이지 안 코드 실행. H(공통 손놀림)를 앞에 붙인다
  async js(code, withH = true) {
    const r = await this.c('Runtime.evaluate', { expression: `(async()=>{${withH ? H : ''}\n${code}})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`[${this.name}] ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }
  async goto(path = '#/') {
    const url = path.startsWith('http') ? path : `${BASE}/${path}`;
    await this.c('Page.navigate', { url });
    await sleep(1200);
    await this.js(`await until(()=>document.readyState==='complete'&&document.querySelector('#root')?.children.length,15000);`, true);
    await sleep(500);
  }
  // 사용법 안내 · 새 소식을 본 것으로 표시하고 새로 고침 (로그인 정보는 지우지 않는다)
  async fresh(path = '#/', extra = '') {
    await this.goto(path);
    await this.js(SEEN + extra + ' location.reload();', false).catch(() => {});
    await sleep(1800);
    await this.js(`await until(()=>document.querySelector('#root')?.children.length,15000); await skip();`);
  }
  // 요소 가운데 좌표. el = 페이지 안에서 요소를 돌려주는 식 (H의 q · byText · byLabel …)
  async where(el, dx = 0.5, dy = 0.5) {
    return this.js(`const el=(${el}); if(!el) throw new Error('못 찾음: ' + ${JSON.stringify(el)});
      const r0=el.getBoundingClientRect(); if(r0.top<60||r0.bottom>innerHeight-60) { el.scrollIntoView({block:'center'}); await sl(350); }
      const r=el.getBoundingClientRect(); return {x:Math.round(r.left+r.width*${dx}),y:Math.round(r.top+r.height*${dy})};`);
  }
  async moveTo(x, y, ms = 420) {
    if (this.touch) { this.x = x; this.y = y; return; }
    const n = Math.max(6, Math.round(ms / 16)); const x0 = this.x; const y0 = this.y;
    for (let i = 1; i <= n; i++) {
      const k = i / n; const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const px = x0 + (x - x0) * e; const py = y0 + (y - y0) * e;
      await this.c('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py });
      await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.move(${px},${py})` });
      await sleep(16);
    }
    this.x = x; this.y = y;
  }
  async pressAt(x, y) {
    await this.moveTo(x, y);
    await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.down(${x},${y})` });
    if (this.touch) {
      await this.c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(90);
      await this.c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await this.c('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await sleep(90);
      await this.c('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    }
    await sleep(120);
    await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.up()` }).catch(() => {});
  }
  async click(el, after = 800) { const p = await this.where(el); await this.pressAt(p.x, p.y); await sleep(after); }
  async hover(el, after = 500) { const p = await this.where(el); await this.moveTo(p.x, p.y); await sleep(after); }
  // 끌기 (펜 · 형광펜). PC = 누른 채 이동, 폰 = 손가락 끌기
  async drag(a, b, steps = 14, after = 700) {
    await this.moveTo(a.x, a.y);
    await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.down(${a.x},${a.y})` });
    if (this.touch) await this.c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
    else await this.c('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', clickCount: 1 });
    await sleep(this.touch ? 220 : 60);
    for (let i = 1; i <= steps; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps };
      if (this.touch) await this.c('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      else await this.c('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1 });
      await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.move(${p.x},${p.y})` });
      await sleep(28);
    }
    if (this.touch) await this.c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await this.c('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
    await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.up()` });
    this.x = b.x; this.y = b.y;
    await sleep(after);
  }
  // 글자 치기: 한 글자씩 넣어 치는 모습이 보이게
  async type(text, per = 75) { for (const ch of text) { await this.c('Input.insertText', { text: ch }); await sleep(per); } }
  async key(key, code = key, keyCode = 13) {
    await this.c('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
    await this.c('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  }
  // 스크롤: PC = 휠, 폰 = 손가락 쓸기
  async scroll(dy, el = null, ms = 600) {
    const p = el ? await this.where(el) : { x: this.vp.width / 2, y: this.vp.height / 2 };
    await this.c('Input.synthesizeScrollGesture', { x: p.x, y: p.y, yDistance: -dy, speed: Math.max(400, Math.abs(dy) * 1000 / ms), gestureSourceType: this.touch ? 'touch' : 'mouse', repeatCount: 1 });
    await sleep(300);
  }
  async rec() { this.frames = []; await this.c('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: this.vp.width * this.vp.deviceScaleFactor, maxHeight: this.vp.height * this.vp.deviceScaleFactor, everyNthFrame: 1 }); await this.c('Runtime.evaluate', { expression: `window.__rec&&__rec.move(${this.x},${this.y})` }); }
  async stop() { await this.c('Page.stopScreencast'); const end = Date.now() / 1000; const f = this.frames; this.frames = null; return { frames: f, end }; }
}

// 프레임 → mp4. 화면이 바뀔 때만 프레임이 오므로, 프레임마다 다음 프레임까지 머문 시간을 적어 30fps로 고르게 만든다
function encode({ frames, end }, start, file) {
  const dir = join(TMP, file.replace(/\W/g, '_')); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const kept = frames.filter((f) => f.t >= start - 0.05);
  if (!kept.length) throw new Error(`${file}: 프레임이 없어요`);
  let list = '';
  kept.forEach((f, i) => {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    writeFileSync(join(dir, name), Buffer.from(f.data, 'base64'));
    const next = i + 1 < kept.length ? kept[i + 1].t : end;
    const from = i === 0 ? start : f.t;
    list += `file '${name}'\nduration ${Math.max(0.001, next - from).toFixed(4)}\n`;
  });
  list += `file 'f${String(kept.length - 1).padStart(5, '0')}.jpg'\n`;
  writeFileSync(join(dir, 'list.txt'), list);
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'),
    '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', '-an', join(OUT, file)], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg ${file}: ${r.stderr}`);
  rmSync(dir, { recursive: true, force: true });
}

// ── 장면마다: 준비(안 찍음) → 단계를 두 기기에서 나란히 → 끝에 잠깐 멈춤 → 정리(안 찍음) ──
const devs = [new Dev('pc'), new Dev('phone')];
for (const d of devs) await d.open();
const log = [];
try {
  for (const s of scenes) {
    if (only && !only.includes(s.id)) continue;
    const t0 = Date.now();
    try {
      await Promise.all(devs.map((d) => s.prep(d)));
      await Promise.all(devs.map((d) => d.rec()));
      await sleep(250);
      const start = Date.now() / 1000;
      await sleep(s.lead ?? 700);
      for (const step of s.steps) await Promise.all(devs.map((d) => step(d)));
      await sleep(s.hold ?? 1600);
      const res = await Promise.all(devs.map((d) => d.stop()));
      devs.forEach((d, i) => encode(res[i], start, `${s.id}.${d.name}.mp4`));
      if (s.cleanup) await Promise.all(devs.map((d) => s.cleanup(d).catch((e) => console.log('정리 실패', s.id, d.name, e.message))));
      const sec = ((Date.now() - t0) / 1000).toFixed(0);
      log.push({ id: s.id, ok: true, sec }); console.log('ok', s.id, `${sec}초`);
    } catch (e) {
      for (const d of devs) if (d.frames) await d.stop().catch(() => {});
      log.push({ id: s.id, ok: false, error: String(e.message ?? e) }); console.log('FAIL', s.id, e.message ?? e);
      if (process.env.SHOT_ON_FAIL !== '0') for (const d of devs) {
        const shot = await d.c('Page.captureScreenshot', { format: 'png' }).catch(() => null);
        if (shot) writeFileSync(join(OUT, `_fail-${s.id}.${d.name}.png`), Buffer.from(shot.data, 'base64'));
      }
    }
  }
} finally {
  writeFileSync(join(OUT, '_log.json'), JSON.stringify(log, null, 2));
  ws.close(); chrome.kill();
  process.exit(log.some((l) => !l.ok) ? 1 : 0);
}
