/**
 * 밤하늘 — 오로라가 일렁이고 달이 떠 있다.
 * 놀이: 별자리 그리기 (사용자 2026-11-26).
 *   누르는 곳마다 별이 찍히고 바로 앞 별과 빛나는 선으로 이어진다.
 *   2개 이상 찍고 잠깐(1.5초) 손을 멈추면 찍은 별들이 고리로 이어지며 반짝 터진다. 첫 별 가까이를 눌러도 바로 완성.
 *   터진 뒤 잔상은 짧게(약 2초).
 *   꾹 누르면 별똥별이 쏟아진다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, clear, dist, dot, drawBits, glow, rnd, sprite, stepBits } from './engine';

type Pt = { x: number; y: number; age: number };
type Shoot = { x: number; y: number; vx: number; vy: number; age: number };
type Done = { pts: Pt[]; closed: boolean; age: number };

const WAIT = 1.5;
const FADE = 2.2;

export const night: SceneMaker = (w0) => {
  let dust: { x: number; y: number; r: number; ph: number }[] = [];
  const shoots: Shoot[] = [], bits: Bit[] = [], done: Done[] = [];
  let chain: Pt[] = [];
  let idle = 0;

  const resize = (w: World) => {
    dust = Array.from({ length: Math.round(160 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), r: rnd(0.4, 1.4), ph: rnd(0, 6) }));
  };
  resize(w0);
  const shoot = (w: World, x = rnd(w.W * 0.05, w.W * 0.7), y = rnd(0, w.H * 0.35)) => shoots.push({ x, y, vx: rnd(420, 560), vy: rnd(150, 240), age: 0 });

  const finish = (closed: boolean) => {
    if (chain.length >= 2) {
      // 2개면 선 하나, 3개 이상이면 고리로 닫는다
      done.push({ pts: chain, closed: closed || chain.length >= 3, age: 0 });
      for (const p of chain) {
        burstBits(bits, p.x, p.y, 8, { speed: [60, 190], sizes: [7, 12], imgs: ['night-star'], grav: 40, life: 1.1 });
        burstBits(bits, p.x, p.y, 10, { speed: [40, 160], sizes: [1, 2.2], color: '#fff3c4', grav: 30, life: 0.9 });
      }
    }
    chain = [];
    while (done.length > 5) done.shift();
  };

  const line = (g: CanvasRenderingContext2D, pts: Pt[], closed: boolean, a: number, wd: number) => {
    g.globalAlpha = a; g.strokeStyle = '#ffe9a6'; g.lineWidth = wd; g.lineJoin = 'round'; g.lineCap = 'round';
    g.shadowColor = '#ffd86b'; g.shadowBlur = 10;
    g.beginPath();
    pts.forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    if (closed) g.closePath();
    g.stroke();
    g.shadowBlur = 0; g.globalAlpha = 1;
  };

  return {
    resize,
    step(w, dt) {
      idle += dt;
      for (const p of chain) p.age += dt;
      if (chain.length && idle > WAIT) finish(false);
      for (const d of done) d.age += dt;
      while (done[0] && done[0].age > FADE) done.shift();
      for (let i = shoots.length - 1; i >= 0; i--) {
        const s = shoots[i]!;
        s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt;
        if (Math.random() < 0.5) bits.push({ x: s.x, y: s.y, vx: rnd(-20, 20), vy: rnd(-20, 20), size: rnd(0.8, 1.8), rot: 0, vr: 0, age: 0, life: 0.6, grav: 20, drag: 1, color: '#fff6d0' });
        if (s.age > 1.3) shoots.splice(i, 1);
      }
      if (Math.random() < dt * 0.12) shoot(w);
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      // 오로라 세 줄
      g.save();
      g.globalCompositeOperation = 'lighter';
      const bands: [number, string, number][] = [[0.18, 'rgb(80 230 170 / 0.16)', 0.0026], [0.26, 'rgb(130 110 255 / 0.14)', 0.0034], [0.12, 'rgb(90 200 255 / 0.1)', 0.002]];
      bands.forEach(([by, col, f], k) => {
        for (let x = 0; x <= W; x += 10) {
          const y = H * by + Math.sin(x * f + t * (0.25 + k * 0.08)) * 40 + Math.sin(x * f * 2.6 - t * 0.4) * 14;
          const hgt = 90 + Math.sin(x * 0.01 + t * 0.7 + k) * 40;
          const gr = g.createLinearGradient(0, y - hgt, 0, y + 20);
          gr.addColorStop(0, clear(col)); gr.addColorStop(0.7, col); gr.addColorStop(1, clear(col));
          g.fillStyle = gr; g.fillRect(x, y - hgt, 10, hgt + 20);
        }
      });
      g.restore();
      for (const d of dust) dot(g, d.x, d.y, d.r, '#ffffff', 0.25 + 0.55 * Math.max(0, Math.sin(t * 1.5 + d.ph)));
      // 달 — 오른쪽 위
      const mx = W * (w.narrow ? 0.8 : 0.9), my = H * 0.15;
      const near = w.mouse.on && dist(mx, my, w.mouse.x, w.mouse.y) < 120;
      glow(g, mx, my, near ? 220 : 170, 'rgb(255 236 170 / 0.4)');
      sprite(g, w.img('night-moon'), mx, my, w.narrow ? 70 : 110, -0.2 + Math.sin(t * 0.3) * 0.03, 0.95);
    },
    front(g, w) {
      const { t } = w;
      // 완성된 별자리: 반짝 → 천천히 사라짐
      for (const d of done) {
        // 0.35초 번쩍 → 별은 터져 사라지고 선만 잠깐 남았다 사라진다
        const flash = Math.max(0, 1 - d.age / 0.35), a = clamp((FADE - d.age) / 1.4, 0, 1);
        line(g, d.pts, d.closed, a * (0.55 + flash * 0.45), 1.6 + flash * 2);
        for (const p of d.pts) {
          glow(g, p.x, p.y, 26 + flash * 30, 'rgb(255 220 120 / 0.7)', a * (0.2 + flash * 0.8));
          if (flash > 0) sprite(g, w.img('night-star'), p.x, p.y, 16 + flash * 14, t * 0.3, flash);
        }
      }
      // 그리는 중
      if (chain.length) {
        line(g, chain, false, 0.85, 1.6);
        const first = chain[0]!;
        // 첫 별로 돌아오면 닫힌다는 걸 알려 주는 은은한 숨쉬기
        if (chain.length >= 3) glow(g, first.x, first.y, 34, 'rgb(255 230 140 / 0.6)', 0.35 + 0.3 * Math.sin(t * 5));
        for (const p of chain) {
          const pop = Math.max(0, 1 - p.age / 0.3);
          glow(g, p.x, p.y, 22 + pop * 16, 'rgb(255 220 120 / 0.7)', 0.6 + pop * 0.4);
          sprite(g, w.img('night-star'), p.x, p.y, 15 + pop * 8, t * 0.3, 1);
        }
      }
      for (const s of shoots) {
        const a = 1 - s.age / 1.3;
        g.save(); g.globalAlpha = a; g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx));
        const im = w.img('night-shooting'); if (im) g.drawImage(im, -130, -26, 130, 52);
        g.restore();
      }
      drawBits(g, bits, w);
    },
    tap(_w, x, y) {
      idle = 0;
      const first = chain[0];
      if (first && chain.length >= 3 && dist(first.x, first.y, x, y) < 40) { finish(true); return; }
      chain.push({ x, y, age: 0 });
      if (chain.length > 12) finish(false);
    },
    hold(w, x, y) {
      for (let k = 0; k < 6; k++) shoot(w, x - 300 + rnd(-200, 200), y - 200 + rnd(-120, 60));
    },
  };
};
