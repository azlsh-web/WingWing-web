/**
 * 차분한 세 테마 — 공부 화면 본래 느낌을 해치지 않게 은은하게. 원이 퍼지는 효과는 쓰지 않는다(사용자: 대놓고 원이라 어색).
 * - 다크: 화면 전체에 느릿한 빛 덩어리. 반딧불(연두빛, 평소엔 흐리다 짧게 반짝)이 제멋대로 날고 마우스 곁을 맴돈다.
 *         누르면 가까운 반딧불 몇 마리가 1초 안에 와서 그 둘레를 넓게 맴돌며 같이 반짝이다 흩어진다.
 * - 라이트: 커다란 빛 방울(보케)이 떠다니고, 마우스 뒤로 가는 빛 실이 짧게 따라온다. 누르면 무지개빛 반짝이가 톡 흩어진다.
 * - 종이: 왼쪽 위 창에서 햇살이 비스듬히 들고 먼지가 떠다닌다. 누르면 종이비행기가 접혀 날아간다.
 */
import { type SceneMaker, type World, clamp, dist, dot, glow, mousePush, rnd } from './engine';

type Mote = { x: number; y: number; vx: number; vy: number; r: number; ph: number; c: string };
type Bloom = { x: number; y: number; age: number };

/** 화면 전체에 퍼진 느릿한 빛 덩어리 — 그라데이션이 화면 하나로 느껴지게 */
const blobs = (g: CanvasRenderingContext2D, w: World, cols: string[], a: number) => {
  const { W, H, t } = w, R = Math.max(W, H) * 0.55;
  cols.forEach((c, i) => {
    const x = W * (0.5 + 0.42 * Math.sin(t * 0.05 + i * 2.1)), y = H * (0.5 + 0.4 * Math.cos(t * 0.04 + i * 1.7));
    glow(g, x, y, R, c, a);
  });
};

/** 떠다니기 — 마우스는 아주 살짝만 민다 (와르르 흩어지지 않게) */
const drift = (w: World, m: Mote, dt: number, k = 1) => {
  const [px, py] = mousePush(w.mouse, m.x, m.y, 120, 0.12 * k);
  m.vx += (clamp(px, -60, 60) - m.vx) * dt * 0.8; m.vy += (clamp(py, -60, 60) - m.vy) * dt * 0.8;
  m.x += (m.vx + Math.sin(w.t * 0.4 + m.ph) * 6) * dt; m.y += (m.vy + Math.cos(w.t * 0.3 + m.ph) * 5) * dt;
  if (m.x < -20) m.x = w.W + 20; if (m.x > w.W + 20) m.x = -20;
  if (m.y < -20) m.y = w.H + 20; if (m.y > w.H + 20) m.y = -20;
};

/** come: 이번에 부른 자리로 오는 반딧불인가 (가까운 것만, 다 오진 않는다) */
type Fly = { x: number; y: number; vx: number; vy: number; hd: number; ph: number; rate: number; flash: number; come: boolean };

export const dark: SceneMaker = (w0) => {
  let flies: Fly[] = [], motes: Mote[] = [];
  let call: Bloom | null = null;
  const drawFlies = (g: CanvasRenderingContext2D, which: (f: Fly) => boolean) => {
    for (const f of flies) {
      if (!which(f)) continue;
      const a = 0.15 + f.flash * 0.4;
      glow(g, f.x, f.y, 6 + f.flash * 6, 'rgb(190 255 110 / 0.6)', a);
      dot(g, f.x, f.y, 1.3 + f.flash * 0.4, '#e6f7a8', 0.3 + f.flash * 0.45);
    }
  };
  const resize = (w: World) => {
    flies = Array.from({ length: Math.round(18 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(w.H * 0.2, w.H), vx: 0, vy: 0, hd: rnd(0, 6), ph: rnd(0, 6), rate: rnd(0.15, 0.35), flash: 0, come: false }));
    motes = Array.from({ length: Math.round(40 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(0.5, 1.3), ph: rnd(0, 6), c: '#ffffff' }));
  };
  resize(w0);
  return {
    resize,
    step(w, dt) {
      const m = w.mouse;
      if (call) { call.age += dt; if (call.age > 2.2) call = null; }
      for (const f of flies) {
        const c = call && f.come ? call : null;
        // 반딧불: 제멋대로 방향을 틀며 날다가, 가끔 짧게 반짝 (평소엔 거의 꺼져 있다)
        f.hd += rnd(-2.5, 2.5) * dt;
        let sp = 34;
        let tx: number | null = null, ty: number | null = null;
        if (c) { tx = c.x; ty = c.y; sp = clamp(dist(f.x, f.y, c.x, c.y) * 1.8, 70, 520); } // 멀수록 빨리 — 1초 안팎이면 모인다
        else if (m.on && dist(f.x, f.y, m.x, m.y) < 260) { tx = m.x; ty = m.y; sp = 60; }
        if (tx !== null && ty !== null) {
          const d = dist(f.x, f.y, tx, ty);
          const want = c ? 40 + (f.ph % 1) * 120 : 50 + (f.ph % 1) * 70; // 한 점에 뭉치지 않게 넓게 맴돈다
          // 가까이 오면 그 둘레를 맴돈다
          const to = Math.atan2(ty - f.y, tx - f.x) + (d < want ? Math.PI * 0.55 : 0);
          let diff = to - f.hd; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
          f.hd += diff * Math.min(1, dt * (c ? 5 : 2));
          if (d < want) sp *= 0.5;
        }
        const k = Math.min(1, dt * (c ? 6 : 3));
        f.vx += (Math.cos(f.hd) * sp - f.vx) * k; f.vy += (Math.sin(f.hd) * sp - f.vy) * k;
        f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.x < -20 || f.x > w.W + 20 || f.y < -20 || f.y > w.H + 20) f.hd += Math.PI;
        f.x = clamp(f.x, -20, w.W + 20); f.y = clamp(f.y, -20, w.H + 20);
        // 깜빡임: 부르면 다 같이 빨리 반짝
        f.ph += dt * f.rate * (c ? 1.6 : 1);
        // 천천히 차올랐다 스러지는 은은한 깜빡임 (번쩍이지 않게)
        f.flash = Math.max(0, Math.sin(f.ph * Math.PI * 2)) ** 2;
        if (c && c.age < 0.15) f.ph = Math.round(f.ph) - 0.25; // 다 같이 한 번 번쩍
      }
      for (const mo of motes) drift(w, mo, dt);
    },
    back(g, w) {
      blobs(g, w, ['rgb(70 90 160 / 0.5)', 'rgb(110 70 150 / 0.4)', 'rgb(40 110 120 / 0.4)'], 0.35);
      for (const mo of motes) dot(g, mo.x, mo.y, mo.r, mo.c, 0.12 + 0.15 * Math.sin(w.t + mo.ph));
    },
    // 반딧불: 평소엔 본문 뒤에서 날고(글자를 흐리지 않게), 눌러 부른 동안 모여든 것만 본문 위에서 맴돈다
    air(g) { drawFlies(g, (f) => !(call && f.come)); },
    front(g) { drawFlies(g, (f) => !!call && f.come); },
    tap(_w, x, y) {
      call = { x, y, age: 0 };
      // 가까운 반딧불 중 절반쯤만 온다 — 화면 전체가 한 점으로 몰리지 않게
      for (const f of flies) f.come = dist(f.x, f.y, x, y) < 420 && Math.random() < 0.6;
    },
  };
};

type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; c: string; s: number; rot: number };

export const light: SceneMaker = (w0) => {
  let bokeh: Mote[] = [];
  const sparks: Spark[] = [];
  /** 꼬리: 마우스가 지나간 자리 (최근 것이 앞) — 가는 실처럼 짧게 */
  const trail: { x: number; y: number; age: number }[] = [];
  const COLS = ['rgb(120 160 255 / 0.5)', 'rgb(180 150 255 / 0.45)', 'rgb(120 220 210 / 0.45)', 'rgb(255 190 150 / 0.4)'];
  const RAINBOW = ['#ff8fb1', '#ffc46b', '#fff07a', '#7be3a6', '#6fc3ff', '#a98bff'];
  const LIFE = 0.14; // 잔상은 아주 짧게 (사용자 2026-11-26)
  const resize = (w: World) => { bokeh = Array.from({ length: Math.round(10 * w.dense) + 3 }, (_, i) => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(40, 110), ph: rnd(0, 6), c: COLS[i % COLS.length]! })); };
  resize(w0);
  /** 네 갈래 반짝임 */
  const star = (g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number, c: string, a: number) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = clamp(a, 0, 1); g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.22 : s, an = (i * Math.PI) / 4; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); }
    g.closePath(); g.fill(); g.restore();
  };
  return {
    resize,
    step(w, dt) {
      for (const b of bokeh) drift(w, b, dt, 0.6);
      const m = w.mouse;
      for (const p of trail) p.age += dt;
      while (trail.length && trail[trail.length - 1]!.age > LIFE) trail.pop();
      if (m.on) { const h = trail[0]; if (!h || dist(h.x, h.y, m.x, m.y) > 2) trail.unshift({ x: m.x, y: m.y, age: 0 }); }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]!;
        p.age += dt; p.vx *= Math.exp(-2.2 * dt); p.vy = p.vy * Math.exp(-2.2 * dt) + 30 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 2;
        if (p.age > p.life) sparks.splice(i, 1);
      }
    },
    back(g, w) {
      blobs(g, w, ['rgb(190 205 255 / 0.9)', 'rgb(225 200 255 / 0.8)', 'rgb(195 235 230 / 0.8)'], 0.3);
      for (const b of bokeh) glow(g, b.x, b.y, b.r, b.c, 0.35 + 0.1 * Math.sin(w.t * 0.8 + b.ph));
    },
    front(g) {
      // 가는 빛 실: 머리는 2px, 꼬리로 갈수록 가늘고 옅게
      g.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const p = trail[i - 1]!, q = trail[i]!, f = 1 - q.age / LIFE;
        g.strokeStyle = `rgb(90 120 255 / ${0.45 * f})`; g.lineWidth = 0.5 + 1.8 * f;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      }
      for (const p of sparks) {
        const f = p.age / p.life, tw = 0.6 + 0.4 * Math.sin(p.age * 18 + p.rot * 3);
        star(g, p.x, p.y, p.s * (1 - f * 0.5), p.rot, p.c, (1 - f) * tw);
      }
      g.globalAlpha = 1;
    },
    tap(_w, x, y) {
      // 무지개빛 반짝이가 톡 흩어진다
      for (let i = 0; i < 20; i++) {
        const a = rnd(0, Math.PI * 2), s = rnd(60, 190);
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, age: 0, life: rnd(0.7, 1.2), c: RAINBOW[i % RAINBOW.length]!, s: rnd(7, 13), rot: rnd(0, 6) });
      }
      while (sparks.length > 80) sparks.shift();
    },
  };
};

type Plane = { x: number; y: number; vx: number; vy: number; age: number; s: number; ph: number };

export const paper: SceneMaker = (w0) => {
  let motes: Mote[] = [];
  const planes: Plane[] = [];
  const resize = (w: World) => { motes = Array.from({ length: Math.round(46 * w.dense) }, () => ({ x: rnd(0, w.W * 0.8), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(0.6, 1.8), ph: rnd(0, 6), c: '#a4501f' })); };
  resize(w0);

  const drawPlane = (g: CanvasRenderingContext2D, p: Plane) => {
    // 접히는 중(처음 0.35초)엔 작게 펼쳐졌다가 제 모양으로
    const fold = clamp(p.age / 0.35, 0, 1), s = p.s * (0.4 + 0.6 * fold);
    const ang = Math.atan2(p.vy, p.vx), bank = Math.sin(p.age * 3 + p.ph) * 0.25;
    g.save();
    g.translate(p.x, p.y); g.rotate(ang); g.scale(1, 1 - Math.abs(bank));
    g.globalAlpha = clamp(Math.min(fold * 2, 1), 0, 1);
    g.shadowColor = 'rgb(90 60 30 / 0.25)'; g.shadowBlur = 8; g.shadowOffsetY = 6;
    // 윗날개
    g.fillStyle = '#fffaf0'; g.strokeStyle = 'rgb(140 90 50 / 0.7)'; g.lineWidth = 1; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, -s * 0.55); g.lineTo(-s * 0.45, 0); g.closePath(); g.fill(); g.stroke();
    g.shadowColor = 'transparent';
    // 아랫날개(그늘)와 접힌 몸통
    g.fillStyle = '#efe4cc';
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, s * 0.45); g.lineTo(-s * 0.45, 0); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.6, s * 0.12); g.lineTo(-s * 0.45, 0); g.closePath(); g.fillStyle = '#e2d3b2'; g.fill();
    g.restore();
  };

  return {
    resize,
    step(w, dt) {
      for (const mo of motes) drift(w, mo, dt, 1.4);
      for (let i = planes.length - 1; i >= 0; i--) {
        const p = planes[i]!;
        p.age += dt;
        if (p.age < 0.35) continue; // 접는 중
        // 활공: 천천히 내려가다 살짝 떠오르기를 되풀이, 마우스 바람에 조금 밀린다
        const [px, py] = mousePush(w.mouse, p.x, p.y, 140, 0.2);
        p.vy += (Math.sin(p.age * 1.6 + p.ph) * 40 + 12 + py * 0.3) * dt;
        p.vx += px * 0.3 * dt;
        const sp = Math.hypot(p.vx, p.vy) || 1, want = 170;
        p.vx += (p.vx / sp) * (want - sp) * dt; p.vy += (p.vy / sp) * (want - sp) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -80 || p.x > w.W + 80 || p.y < -80 || p.y > w.H + 80) planes.splice(i, 1);
      }
    },
    back(g, w) {
      const { W, H, t } = w;
      // 비스듬한 햇살 세 줄기
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const x0 = W * (0.05 + k * 0.14), wd = W * (0.06 + k * 0.02), a = 0.1 + 0.05 * Math.sin(t * 0.4 + k);
        const gr = g.createLinearGradient(x0, 0, x0 + H * 0.6, H);
        gr.addColorStop(0, `rgb(255 236 190 / ${a * 3})`); gr.addColorStop(1, 'rgb(255 236 190 / 0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + wd, 0); g.lineTo(x0 + wd + H * 0.7, H); g.lineTo(x0 + H * 0.7, H); g.closePath(); g.fill();
      }
      g.restore();
      for (const mo of motes) dot(g, mo.x, mo.y, mo.r, mo.c, 0.12 + 0.18 * Math.max(0, Math.sin(t * 0.9 + mo.ph)));
    },
    front(g) { for (const p of planes) drawPlane(g, p); },
    tap(w, x, y) {
      // 화면 가운데 쪽으로, 살짝 위로 던진다
      const dir = x < w.W / 2 ? 1 : -1, a = rnd(-0.5, -0.15);
      planes.push({ x, y, vx: Math.cos(a) * 170 * dir, vy: Math.sin(a) * 170, age: 0, s: rnd(16, 22), ph: rnd(0, 6) });
      if (planes.length > 5) planes.shift();
    },
  };
};
