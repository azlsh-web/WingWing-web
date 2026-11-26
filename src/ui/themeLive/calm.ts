/**
 * 차분한 세 테마 — 공부 화면 본래 느낌을 해치지 않게 은은하게.
 * - 다크: 화면 전체에 느릿한 빛 덩어리, 반딧불이 마우스를 졸졸 따라오고, 누르면 놀라 흩어지며 빛이 퍼진다.
 * - 라이트: 커다란 빛 방울(보케)이 떠다니고 마우스에 밀린다, 누르면 물결 동그라미가 퍼진다.
 * - 종이: 왼쪽 위 창에서 햇살이 비스듬히 들고 먼지가 떠다닌다, 누르면 먹물 한 방울이 번진다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, dist, dot, drawBits, glow, mousePush, ring, rnd, stepBits } from './engine';

type Mote = { x: number; y: number; vx: number; vy: number; r: number; ph: number; c: string };

/** 화면 전체에 퍼진 느릿한 빛 덩어리 — 그라데이션이 화면 하나로 느껴지게 */
const blobs = (g: CanvasRenderingContext2D, w: World, cols: string[], a: number) => {
  const { W, H, t } = w, R = Math.max(W, H) * 0.55;
  cols.forEach((c, i) => {
    const x = W * (0.5 + 0.42 * Math.sin(t * 0.05 + i * 2.1)), y = H * (0.5 + 0.4 * Math.cos(t * 0.04 + i * 1.7));
    glow(g, x, y, R, c, a);
  });
};

const drift = (w: World, m: Mote, dt: number, k = 1) => {
  const [px, py] = mousePush(w.mouse, m.x, m.y, 140, 0.6 * k);
  m.vx += (px - m.vx * 0.8) * dt; m.vy += (py - m.vy * 0.8) * dt;
  m.x += (m.vx + Math.sin(w.t * 0.4 + m.ph) * 6) * dt; m.y += (m.vy + Math.cos(w.t * 0.3 + m.ph) * 5) * dt;
  if (m.x < -20) m.x = w.W + 20; if (m.x > w.W + 20) m.x = -20;
  if (m.y < -20) m.y = w.H + 20; if (m.y > w.H + 20) m.y = -20;
};

export const dark: SceneMaker = (w0) => {
  let flies: Mote[] = [], motes: Mote[] = [];
  const bits: Bit[] = [];
  const resize = (w: World) => {
    flies = Array.from({ length: Math.round(14 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(1.6, 2.6), ph: rnd(0, 6), c: '#fff6c8' }));
    motes = Array.from({ length: Math.round(40 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(0.5, 1.3), ph: rnd(0, 6), c: '#ffffff' }));
  };
  resize(w0);
  return {
    resize,
    step(w, dt) {
      const m = w.mouse;
      for (const f of flies) {
        // 마우스 둘레를 맴돌며 따라온다 (빠르게 휘두르면 놀라서 흩어진다)
        if (m.on) {
          const dx = m.x - f.x, dy = m.y - f.y, d = Math.hypot(dx, dy) || 1;
          const want = 50 + (f.ph % 1) * 60;
          if (d < 360) {
            const pull = (d - want) * 0.9, orbit = 60;
            f.vx += ((dx / d) * pull - (dy / d) * orbit - f.vx) * dt * 1.6;
            f.vy += ((dy / d) * pull + (dx / d) * orbit - f.vy) * dt * 1.6;
            if (Math.hypot(m.vx, m.vy) > 1600 && d < 160) { f.vx -= (dx / d) * 400; f.vy -= (dy / d) * 400; }
          }
        }
        f.vx *= Math.exp(-0.6 * dt); f.vy *= Math.exp(-0.6 * dt);
        f.x += (f.vx + Math.sin(w.t * 0.7 + f.ph * 3) * 14) * dt; f.y += (f.vy + Math.cos(w.t * 0.6 + f.ph * 2) * 12) * dt;
        f.x = clamp(f.x, -10, w.W + 10); f.y = clamp(f.y, -10, w.H + 10);
      }
      for (const mo of motes) drift(w, mo, dt);
      stepBits(bits, dt);
    },
    back(g, w) {
      blobs(g, w, ['rgb(70 90 160 / 0.5)', 'rgb(110 70 150 / 0.4)', 'rgb(40 110 120 / 0.4)'], 0.35);
      for (const mo of motes) dot(g, mo.x, mo.y, mo.r, mo.c, 0.15 + 0.2 * Math.sin(w.t + mo.ph));
    },
    front(g, w) {
      for (const f of flies) {
        const a = 0.45 + 0.55 * Math.max(0, Math.sin(w.t * 2.4 + f.ph * 5));
        glow(g, f.x, f.y, 14, 'rgb(255 240 150 / 0.6)', a * 0.7);
        dot(g, f.x, f.y, f.r, f.c, a);
      }
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      ring(bits, x, y, 90, 'rgb(255 245 200 / 0.9)', 1.1);
      ring(bits, x, y, 50, 'rgb(150 180 255 / 0.9)', 0.8);
      for (const f of flies) { const d = dist(f.x, f.y, x, y) || 1; if (d < 260) { f.vx += ((f.x - x) / d) * 380; f.vy += ((f.y - y) / d) * 380; } }
      burstBits(bits, x, y, 10, { speed: [40, 120], sizes: [1, 2], color: '#fff6c8', grav: 0, life: 1 });
      void w;
    },
  };
};

export const light: SceneMaker = (w0) => {
  let bokeh: Mote[] = [];
  const bits: Bit[] = [], trail: { x: number; y: number; age: number }[] = [];
  const COLS = ['rgb(120 160 255 / 0.5)', 'rgb(180 150 255 / 0.45)', 'rgb(120 220 210 / 0.45)', 'rgb(255 190 150 / 0.4)'];
  const resize = (w: World) => { bokeh = Array.from({ length: Math.round(10 * w.dense) + 3 }, (_, i) => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(40, 110), ph: rnd(0, 6), c: COLS[i % COLS.length]! })); };
  resize(w0);
  return {
    resize,
    step(w, dt) {
      for (const b of bokeh) drift(w, b, dt, 0.8);
      const m = w.mouse;
      if (m.on && Math.hypot(m.vx, m.vy) > 40) trail.push({ x: m.x, y: m.y, age: 0 });
      for (const p of trail) p.age += dt;
      while (trail[0] && trail[0].age > 0.6) trail.shift();
      stepBits(bits, dt);
    },
    back(g, w) {
      blobs(g, w, ['rgb(200 215 255 / 0.9)', 'rgb(230 210 255 / 0.8)', 'rgb(205 240 235 / 0.8)'], 0.5);
      for (const b of bokeh) glow(g, b.x, b.y, b.r, b.c, 0.35 + 0.1 * Math.sin(w.t * 0.8 + b.ph));
    },
    front(g, w) {
      for (const p of trail) dot(g, p.x, p.y, 3 * (1 - p.age / 0.6), 'rgb(37 99 235)', 0.22 * (1 - p.age / 0.6));
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      for (let k = 0; k < 3; k++) ring(bits, x, y, 40 + k * 30, 'rgb(37 99 235 / 0.7)', 0.9 + k * 0.25);
      for (const b of bokeh) { const d = dist(b.x, b.y, x, y) || 1; if (d < 300) { b.vx += ((b.x - x) / d) * 120; b.vy += ((b.y - y) / d) * 120; } }
      void w;
    },
  };
};

type Blot = { x: number; y: number; r: number; R: number; age: number; edge: number[] };

export const paper: SceneMaker = (w0) => {
  let motes: Mote[] = [];
  const bits: Bit[] = [], blots: Blot[] = [];
  const resize = (w: World) => { motes = Array.from({ length: Math.round(46 * w.dense) }, () => ({ x: rnd(0, w.W * 0.8), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(0.6, 1.8), ph: rnd(0, 6), c: '#a4501f' })); };
  resize(w0);
  return {
    resize,
    step(w, dt) {
      for (const mo of motes) drift(w, mo, dt, 1.4);
      for (const b of blots) { b.age += dt; b.r += (b.R - b.r) * Math.min(1, dt * 2.5); }
      while (blots[0] && blots[0].age > 7) blots.shift();
      stepBits(bits, dt);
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
      // 먹물 번짐
      for (const b of blots) {
        const a = 0.22 * clamp((7 - b.age) / 3, 0, 1);
        g.fillStyle = `rgb(70 40 20 / ${a})`;
        g.beginPath();
        b.edge.forEach((e, i) => { const ang = (i / b.edge.length) * Math.PI * 2, rr = b.r * e; const px = b.x + Math.cos(ang) * rr, py = b.y + Math.sin(ang) * rr; if (i) g.lineTo(px, py); else g.moveTo(px, py); });
        g.closePath(); g.fill();
        g.fillStyle = `rgb(70 40 20 / ${a * 0.8})`;
        g.beginPath(); g.arc(b.x, b.y, b.r * 0.5, 0, Math.PI * 2); g.fill();
      }
    },
    front(g, w) { drawBits(g, bits, w); },
    tap(w, x, y) {
      blots.push({ x, y, r: 2, R: rnd(26, 50), age: 0, edge: Array.from({ length: 22 }, () => rnd(0.82, 1.15)) });
      if (blots.length > 6) blots.shift();
      burstBits(bits, x, y, 9, { speed: [90, 240], sizes: [1.2, 3], color: 'rgb(70 40 20 / 0.6)', grav: 0, drag: 6, life: 2.5 });
      for (const mo of motes) { const d = dist(mo.x, mo.y, x, y) || 1; if (d < 200) { mo.vx += ((mo.x - x) / d) * 90; mo.vy += ((mo.y - y) / d) * 90; } }
      void w;
    },
  };
};
