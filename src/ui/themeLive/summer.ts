/**
 * 여름 — 화면 아래로 파도가 계속 친다.
 * 놀이: 물 위를 마우스로 훑으면 물결이 출렁이고, 빈 곳을 누르면 물방울이 떨어져 첨벙. 떠오르는 비눗방울은 마우스로 건드리면 톡.
 */
import { type Bit, type SceneMaker, burstBits, clamp, dist, drawBits, glow, ring, rnd, sprite, stepBits } from './engine';

type Bubble = { x: number; y: number; vy: number; r: number; ph: number };
type Drop = { x: number; y: number; vy: number };
type Cloud = { x: number; y: number; s: number; vx: number; a: number };

const GAP = 14;

export const summer: SceneMaker = (w0) => {
  let h: number[] = [], v: number[] = [];
  const bubbles: Bubble[] = [], drops: Drop[] = [], bits: Bit[] = [], clouds: Cloud[] = [];
  const glints: { x: number; ph: number }[] = [];
  /** 큰 파도가 왼쪽→오른쪽으로 밀려오는 위치 */
  let swell = -400;

  const sea = (w: { H: number; narrow: boolean }) => w.H * (w.narrow ? 0.8 : 0.85);
  const surf = (w: { W: number; H: number; t: number; narrow: boolean }, x: number) => {
    const i = clamp(Math.round(x / GAP), 0, h.length - 1);
    const crest = 26 * Math.exp(-(((x - swell) / 220) ** 2));
    return sea(w) + (h[i] ?? 0) + Math.sin(x * 0.012 + w.t * 1.4) * 5 + Math.sin(x * 0.031 - w.t * 2.1) * 2.5 - crest;
  };

  const resize = (w: typeof w0) => {
    const n = Math.ceil(w.W / GAP) + 2;
    h = Array.from({ length: n }, () => 0); v = Array.from({ length: n }, () => 0);
    bubbles.length = 0; clouds.length = 0; glints.length = 0;
    for (let i = 0; i < Math.round(12 * w.dense); i++) bubbles.push(newBubble(w, true));
    for (let i = 0; i < (w.narrow ? 2 : 4); i++) clouds.push({ x: rnd(0, w.W), y: rnd(w.H * 0.06, w.H * 0.32), s: rnd(90, 170), vx: rnd(6, 14), a: rnd(0.55, 0.85) });
    for (let i = 0; i < Math.round(14 * w.dense); i++) glints.push({ x: rnd(0, w.W), ph: rnd(0, 6) });
  };
  const newBubble = (w: typeof w0, anywhere: boolean): Bubble => ({ x: rnd(0, w.W), y: anywhere ? rnd(w.H * 0.2, sea(w)) : sea(w) + 10, vy: rnd(18, 40), r: rnd(6, 13), ph: rnd(0, 6) });
  const kick = (x: number, f: number) => { const i = Math.round(x / GAP); for (let k = -2; k <= 2; k++) if (v[i + k] !== undefined) v[i + k]! += f * (1 - Math.abs(k) * 0.3); };
  const splash = (w: typeof w0, x: number, y: number, f: number) => {
    kick(x, f);
    burstBits(bits, x, y, 14, { speed: [60, 200], up: 160, sizes: [1.5, 3.5], colors: ['#ffffff', '#bfe6ff', '#7cc4ff'], grav: 520, drag: 0.6, life: 0.9 });
    ring(bits, x, y, 34, '#ffffff', 0.8);
    void w;
  };

  resize(w0);
  return {
    resize,
    step(w, dt) {
      // 큰 파도가 7초마다 한 번 밀려온다
      swell += 140 * dt;
      if (swell > w.W + 400) swell = -400 - rnd(0, 600);
      // 물 — 용수철 줄: 가까운 칸끼리 출렁임을 넘겨준다
      for (let i = 0; i < h.length; i++) { v[i]! += (-30 * h[i]! - 2.2 * v[i]!) * dt; }
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < h.length; i++) {
        const l = h[i - 1] ?? h[i]!, r = h[i + 1] ?? h[i]!;
        v[i]! += (l + r - 2 * h[i]!) * 26 * dt;
      }
      for (let i = 0; i < h.length; i++) h[i]! += v[i]! * dt;
      // 마우스가 물 위를 훑으면 출렁
      const m = w.mouse;
      if (m.on && Math.abs(m.y - surf(w, m.x)) < 70) kick(m.x, clamp(m.vy * 0.08 + Math.abs(m.vx) * 0.04, -120, 120) * dt * 10);
      // 떨어지는 물방울 → 물에 닿으면 첨벙
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]!;
        d.vy += 900 * dt; d.y += d.vy * dt;
        if (d.y >= surf(w, d.x)) { splash(w, d.x, surf(w, d.x), clamp(d.vy * 0.5, 80, 420)); drops.splice(i, 1); }
      }
      // 비눗방울: 마우스에 닿으면 톡
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i]!;
        b.y -= b.vy * dt; b.x += Math.sin(w.t * 1.6 + b.ph) * 14 * dt;
        const pop = m.on && dist(b.x, b.y, m.x, m.y) < b.r + 8;
        if (pop) {
          burstBits(bits, b.x, b.y, 8, { speed: [40, 110], sizes: [1, 2.2], colors: ['#ffffff', '#cfefff'], grav: 60, life: 0.5 });
          ring(bits, b.x, b.y, b.r * 2.2, '#ffffff', 0.4);
        }
        if (pop || b.y < -20) bubbles[i] = newBubble(w, false);
      }
      for (const c of clouds) {
        c.x += c.vx * dt;
        // 구름은 마우스에 살짝 밀린다
        if (m.on && dist(c.x, c.y, m.x, m.y) < c.s * 0.7) c.x += m.vx * 0.02 * dt * 10;
        if (c.x - c.s > w.W) { c.x = -c.s; c.y = rnd(w.H * 0.06, w.H * 0.32); }
      }
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      // 해 — 오른쪽 위에서 천천히 숨 쉬듯
      const sx = W * (w.narrow ? 0.78 : 0.66), sy = H * 0.13;
      glow(g, sx, sy, w.narrow ? 150 : 260, 'rgb(255 236 150 / 0.55)');
      sprite(g, w.img('summer-sun'), sx, sy, (w.narrow ? 80 : 150) + Math.sin(t * 0.7) * 6, t * 0.05, 0.9);
      for (const c of clouds) sprite(g, w.img('summer-cloud'), c.x, c.y, c.s, 0, c.a);
      // 먼 바다 두 겹
      const base = sea(w);
      const layer = (dy: number, amp: number, f: number, sp: number, col: string) => {
        g.fillStyle = col;
        g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, base + dy + Math.sin(x * f + t * sp) * amp + Math.sin(x * f * 2.3 - t * sp * 0.7) * amp * 0.4);
        g.lineTo(W, H); g.closePath(); g.fill();
      };
      layer(-34, 6, 0.007, 0.5, 'rgb(120 190 255 / 0.35)');
      layer(-18, 7, 0.01, -0.8, 'rgb(60 150 245 / 0.45)');
      // 앞 파도 — 출렁이는 줄
      const grad = g.createLinearGradient(0, base - 40, 0, H);
      grad.addColorStop(0, 'rgb(30 130 235 / 0.75)');
      grad.addColorStop(1, 'rgb(0 80 180 / 0.9)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + GAP; x += GAP) g.lineTo(x, surf(w, x));
      g.lineTo(W, H); g.closePath(); g.fill();
      // 물거품
      g.strokeStyle = 'rgb(255 255 255 / 0.85)'; g.lineWidth = 2.5; g.lineCap = 'round';
      g.beginPath();
      for (let x = 0; x <= W + GAP; x += GAP) { const y = surf(w, x); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      // 큰 파도 꼭대기 거품
      for (let k = 0; k < 10; k++) {
        const x = swell + (k - 5) * 22 + Math.sin(t * 3 + k) * 6;
        if (x > 0 && x < W) glow(g, x, surf(w, x) + 2, 16, 'rgb(255 255 255 / 0.9)', 0.6 * Math.exp(-(((x - swell) / 120) ** 2)));
      }
      // 햇빛 반짝임
      for (const gl of glints) {
        const a = Math.max(0, Math.sin(t * 2 + gl.ph)) ** 3;
        sprite(g, w.img('summer-glint'), gl.x, surf(w, gl.x) + 14 + (gl.ph % 1) * 30, 14, 0, a * 0.9);
      }
    },
    front(g, w) {
      for (const b of bubbles) sprite(g, w.img('summer-bubble'), b.x, b.y, b.r * 2, 0, 0.75);
      for (const d of drops) {
        g.fillStyle = 'rgb(60 160 255 / 0.85)';
        g.beginPath(); g.ellipse(d.x, d.y, 4, 6, 0, 0, Math.PI * 2); g.fill();
      }
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      if (y >= surf(w, x) - 10) splash(w, x, surf(w, x), 260);
      else { drops.push({ x, y, vy: 0 }); ring(bits, x, y, 18, '#7cc4ff', 0.5); }
    },
  };
};
