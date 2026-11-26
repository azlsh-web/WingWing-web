/**
 * 밤하늘 — 오로라가 일렁이고 달이 떠 있다.
 * 놀이: 별자리 잇기. 큰 별을 차례로 누르면 빛나는 선으로 이어지고, 처음 별로 돌아오면 별자리가 완성돼 반짝 터진다.
 *       빈 하늘을 누르면 그 자리에 새 별이 생기고, 꾹 누르면 별똥별이 쏟아진다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clear, dist, dot, drawBits, glow, ring, rnd, sprite, stepBits } from './engine';

type Star = { x: number; y: number; s: number; ph: number; hot: number };
type Shoot = { x: number; y: number; vx: number; vy: number; age: number };
type Done = { pts: [number, number][]; age: number };

export const night: SceneMaker = (w0) => {
  let dust: { x: number; y: number; r: number; ph: number }[] = [];
  const stars: Star[] = [], shoots: Shoot[] = [], bits: Bit[] = [], done: Done[] = [];
  let chain: number[] = [];
  let idle = 0;

  const newStar = (w: World, x?: number, y?: number): Star => ({ x: x ?? rnd(w.W * 0.08, w.W * 0.92), y: y ?? rnd(w.H * 0.12, w.H * 0.8), s: rnd(12, 20), ph: rnd(0, 6), hot: 0 });
  const resize = (w: World) => {
    dust = Array.from({ length: Math.round(160 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), r: rnd(0.4, 1.4), ph: rnd(0, 6) }));
    stars.length = 0; chain = [];
    for (let i = 0; i < Math.round(12 * w.dense); i++) stars.push(newStar(w));
  };
  resize(w0);
  const shoot = (w: World, x = rnd(w.W * 0.05, w.W * 0.7), y = rnd(0, w.H * 0.35)) => shoots.push({ x, y, vx: rnd(420, 560), vy: rnd(150, 240), age: 0 });

  return {
    resize,
    step(w, dt) {
      idle += dt;
      // 오래 손대지 않으면 이어 둔 선이 사라진다
      if (idle > 12 && chain.length) chain = [];
      for (const s of stars) {
        const near = w.mouse.on && dist(s.x, s.y, w.mouse.x, w.mouse.y) < 40;
        s.hot += ((near ? 1 : 0) - s.hot) * Math.min(1, dt * 8);
      }
      for (let i = shoots.length - 1; i >= 0; i--) {
        const s = shoots[i]!;
        s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt;
        if (Math.random() < 0.5) bits.push({ x: s.x, y: s.y, vx: rnd(-20, 20), vy: rnd(-20, 20), size: rnd(0.8, 1.8), rot: 0, vr: 0, age: 0, life: 0.6, grav: 20, drag: 1, color: '#fff6d0' });
        if (s.age > 1.3) shoots.splice(i, 1);
      }
      for (const d of done) d.age += dt;
      while (done[0] && done[0].age > 8) done.shift();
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
      // 달
      const mx = W * (w.narrow ? 0.78 : 0.86), my = H * 0.17;
      const near = w.mouse.on && dist(mx, my, w.mouse.x, w.mouse.y) < 120;
      glow(g, mx, my, near ? 220 : 170, 'rgb(255 236 170 / 0.4)');
      sprite(g, w.img('night-moon'), mx, my, w.narrow ? 80 : 120, -0.2 + Math.sin(t * 0.3) * 0.03, 0.95);
    },
    front(g, w) {
      const { t } = w;
      // 완성된 별자리: 천천히 사라진다
      for (const d of done) {
        const a = Math.min(1, (8 - d.age) / 3) * (d.age < 0.4 ? 1 : 0.6);
        g.globalAlpha = a; g.strokeStyle = '#ffe9a6'; g.lineWidth = 2; g.shadowColor = '#ffd86b'; g.shadowBlur = 12;
        g.beginPath(); d.pts.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke();
      }
      g.shadowBlur = 0; g.globalAlpha = 1;
      // 잇는 중인 선
      if (chain.length) {
        g.strokeStyle = 'rgb(255 233 166 / 0.85)'; g.lineWidth = 1.6; g.setLineDash([6, 5]); g.lineDashOffset = -t * 20;
        g.beginPath();
        chain.forEach((si, i) => { const s = stars[si]; if (!s) return; if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); });
        // 마지막 별에서 마우스까지 이어질 선 미리 보기
        if (w.mouse.on) g.lineTo(w.mouse.x, w.mouse.y);
        g.stroke(); g.setLineDash([]);
      }
      stars.forEach((s, i) => {
        const on = chain.includes(i);
        const tw = 0.6 + 0.4 * Math.sin(t * 2 + s.ph);
        if (on || s.hot > 0.05) glow(g, s.x, s.y, s.s * 2.4, 'rgb(255 220 120 / 0.6)', on ? 0.9 : s.hot);
        sprite(g, w.img('night-star'), s.x, s.y, s.s * (1 + s.hot * 0.4 + (on ? 0.3 : 0)), t * 0.2 + s.ph, on ? 1 : tw * 0.85);
      });
      for (const s of shoots) {
        const a = 1 - s.age / 1.3;
        g.save(); g.globalAlpha = a; g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx));
        const im = w.img('night-shooting'); if (im) g.drawImage(im, -130, -26, 130, 52);
        g.restore();
      }
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      idle = 0;
      let hit = -1, bd = 34;
      stars.forEach((s, i) => { const d = dist(s.x, s.y, x, y); if (d < bd) { bd = d; hit = i; } });
      if (hit < 0) {
        // 빈 하늘: 새 별 (너무 많으면 이어지지 않은 오래된 별부터 지운다)
        stars.push(newStar(w, x, y));
        if (stars.length > Math.round(18 * w.dense) + 4) { const k = stars.findIndex((_, i) => !chain.includes(i)); if (k >= 0) { stars.splice(k, 1); chain = chain.map((c) => (c > k ? c - 1 : c)); } }
        burstBits(bits, x, y, 8, { speed: [30, 90], sizes: [1, 2.4], color: '#fff3c4', grav: 0, life: 0.8 });
        return;
      }
      const s = stars[hit]!;
      ring(bits, s.x, s.y, 30, '#ffe9a6', 0.6);
      if (chain.length >= 3 && hit === chain[0]) {
        // 별자리 완성!
        done.push({ pts: chain.map((i) => [stars[i]!.x, stars[i]!.y] as [number, number]), age: 0 });
        for (const i of chain) burstBits(bits, stars[i]!.x, stars[i]!.y, 10, { speed: [40, 140], sizes: [8, 13], imgs: ['night-star'], grav: 30, life: 1.3 });
        chain = [];
      } else if (chain[chain.length - 1] !== hit && !chain.includes(hit)) chain.push(hit);
    },
    hold(w, x, y) {
      for (let k = 0; k < 6; k++) shoot(w, x - 300 + rnd(-200, 200), y - 200 + rnd(-120, 60));
    },
  };
};
