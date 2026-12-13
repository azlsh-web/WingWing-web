/**
 * 밤하늘 — 오로라가 일렁이고 달이 떠 있다.
 * 놀이: 별자리 그리기 (사용자 2026-11-26).
 *   누르는 곳마다 별이 찍힌다(찍는 동안엔 선이 없다). 찍은 순서를 기억했다가, 2개 이상 찍고 잠깐(1.5초) 멈추면
 *   빛 한 점이 찍은 순서대로 별에서 별로 달려가며 옅은 선을 그어 별자리로 잇고(3개 이상이면 첫 별로 돌아온다), 다 이으면 반짝 터진다.
 *   터진 뒤 선과 빛은 금방 사라지고, 별은 몇 초 더 머물다 스르르 사라진다.
 *   꾹 누르면 별똥별이 쏟아진다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, clear, dist, dot, drawBits, glow, rnd, sprite, stepBits } from './engine';

type Pt = { x: number; y: number; age: number };
/** fx: 꾹 눌러 쏟아진 별똥별(누르기 반응이라 본문 위). 저절로 지나가는 것은 본문 뒤 */
type Shoot = { x: number; y: number; vx: number; vy: number; age: number; fx: boolean };
/** 이어 주는 중(k: 지나온 구간 수, 소수 포함)이거나 다 이어진 별자리(age: 터진 뒤 흐른 시간) */
type Done = { pts: Pt[]; closed: boolean; k: number; age: number; popped: boolean };

const WAIT = 1.5;
/** 터진 뒤 별이 머무는 시간 */
const LINGER = 4;
/** 빛이 별 하나 건너가는 시간 */
const HOP = 0.28;

export const night: SceneMaker = (w0) => {
  let dust: { x: number; y: number; r: number; ph: number }[] = [];
  // trail: 저절로 지나가는 별똥별의 꼬리 가루 (본문 뒤 층)
  const shoots: Shoot[] = [], bits: Bit[] = [], trail: Bit[] = [], done: Done[] = [];
  let chain: Pt[] = [];
  let idle = 0;

  const resize = (w: World) => {
    dust = Array.from({ length: Math.round(160 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), r: rnd(0.4, 1.4), ph: rnd(0, 6) }));
  };
  resize(w0);
  const shoot = (w: World, x = rnd(w.W * 0.05, w.W * 0.7), y = rnd(0, w.H * 0.35), fx = false) => shoots.push({ x, y, vx: rnd(420, 560), vy: rnd(150, 240), age: 0, fx });
  const drawShoot = (g: CanvasRenderingContext2D, w: World, s: Shoot) => {
    const a = 1 - s.age / 1.3;
    g.save(); g.globalAlpha = a; g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx));
    const im = w.img('night-shooting'); if (im) g.drawImage(im, -130, -26, 130, 52);
    g.restore();
  };

  const finish = (closed: boolean) => {
    // 별 하나뿐이면 잇지 않고 그대로 머물다 사라진다
    if (chain.length) done.push({ pts: chain, closed: closed || chain.length >= 3, k: chain.length >= 2 ? 0 : 99, age: 0, popped: chain.length < 2 });
    chain = [];
    while (done.length > 5) done.shift();
  };

  const pop = (pts: Pt[]) => {
    for (const p of pts) {
      burstBits(bits, p.x, p.y, 6, { speed: [60, 170], sizes: [6, 10], imgs: ['night-star'], grav: 40, life: 0.7 });
      burstBits(bits, p.x, p.y, 8, { speed: [40, 150], sizes: [1, 2], color: '#fff3c4', grav: 30, life: 0.6 });
    }
  };
  /** 구간 수: 고리면 첫 별로 돌아오는 한 구간 더 */
  const legs = (d: Done) => d.pts.length - 1 + (d.closed ? 1 : 0);
  const at = (d: Done, i: number): Pt => d.pts[i % d.pts.length]!;

  return {
    resize,
    step(w, dt) {
      idle += dt;
      for (const p of chain) p.age += dt;
      if (chain.length && idle > WAIT) finish(false);
      for (const d of done) {
        if (!d.popped) {
          const before = Math.floor(d.k);
          d.k += dt / HOP;
          // 빛이 별에 닿을 때마다 그 별이 톡
          if (Math.floor(d.k) > before && Math.floor(d.k) <= legs(d)) { const p = at(d, Math.floor(d.k)); burstBits(bits, p.x, p.y, 6, { speed: [30, 90], sizes: [1, 2], color: '#fff3c4', grav: 0, life: 0.45 }); }
          if (d.k >= legs(d)) { d.popped = true; pop(d.pts); }
        } else d.age += dt;
      }
      while (done[0] && done[0].popped && done[0].age > LINGER) done.shift();
      for (let i = shoots.length - 1; i >= 0; i--) {
        const s = shoots[i]!;
        s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt;
        if (Math.random() < 0.5) (s.fx ? bits : trail).push({ x: s.x, y: s.y, vx: rnd(-20, 20), vy: rnd(-20, 20), size: rnd(0.8, 1.8), rot: 0, vr: 0, age: 0, life: 0.6, grav: 20, drag: 1, color: '#fff6d0' });
        if (s.age > 1.3) shoots.splice(i, 1);
      }
      if (Math.random() < dt * 0.12) shoot(w);
      stepBits(bits, dt);
      stepBits(trail, dt);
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
      // 찍어 둔 별 (선 없음)
      for (const p of chain) {
        const pop0 = Math.max(0, 1 - p.age / 0.3);
        glow(g, p.x, p.y, 20 + pop0 * 16, 'rgb(255 220 120 / 0.6)', 0.55 + pop0 * 0.45);
        sprite(g, w.img('night-star'), p.x, p.y, 15 + pop0 * 8, t * 0.3, 1);
      }
      for (const d of done) {
        // 별: 터진 뒤에도 조금 작고 은은하게 머물다 스르르
        const flash = d.popped ? Math.max(0, 1 - d.age / 0.3) : 0;
        const a = d.popped ? clamp((LINGER - d.age) / 1.5, 0, 1) : 1;
        d.pts.forEach((p, i) => {
          const lit = !d.popped && i <= Math.floor(d.k) ? 1 : 0;
          glow(g, p.x, p.y, 18 + flash * 30 + lit * 8, 'rgb(255 220 120 / 0.6)', a * (0.35 + flash * 0.65 + lit * 0.3));
          sprite(g, w.img('night-star'), p.x, p.y, (d.popped ? 12 : 15) + flash * 14 + lit * 3, t * 0.3 + i, a * (0.75 + 0.25 * Math.sin(t * 2 + i)));
        });
        // 별자리 선: 빛이 지나간 만큼 그어지고, 터지면 0.6초 만에 사라진다 (옅게 — 사용자: 진하면 거슬림)
        const la = d.popped ? clamp(1 - d.age / 0.6, 0, 1) * (0.5 + flash * 0.5) : 0.45;
        if (la > 0) {
          const upto = d.popped ? legs(d) : d.k;
          g.save();
          g.globalAlpha = la; g.strokeStyle = '#ffe9a6'; g.lineWidth = 1.2; g.lineCap = 'round'; g.lineJoin = 'round';
          g.shadowColor = '#ffd86b'; g.shadowBlur = 6;
          g.beginPath(); g.moveTo(d.pts[0]!.x, d.pts[0]!.y);
          for (let i = 0; i < Math.ceil(upto); i++) {
            const A = at(d, i), B = at(d, i + 1), f = Math.min(1, upto - i);
            g.lineTo(A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f);
          }
          g.stroke(); g.restore();
        }
        // 이어 주는 빛 한 점
        if (!d.popped) {
          const i = Math.floor(d.k), f = d.k - i, A = at(d, i), B = at(d, i + 1);
          for (let q = 0; q < 6; q++) {
            const ff = f - q * 0.06; if (ff < 0) break;
            const x = A.x + (B.x - A.x) * ff, y = A.y + (B.y - A.y) * ff;
            glow(g, x, y, 14 - q * 1.6, 'rgb(255 245 200 / 0.9)', 0.9 - q * 0.14);
          }
        }
      }
      for (const s of shoots) if (s.fx) drawShoot(g, w, s);
      drawBits(g, bits, w);
    },
    // 저절로 지나가는 별똥별은 본문 뒤 — 글자를 가로지르지 않게
    air(g, w) {
      for (const s of shoots) if (!s.fx) drawShoot(g, w, s);
      drawBits(g, trail, w);
    },
    tap(_w, x, y) {
      idle = 0;
      const first = chain[0];
      if (first && chain.length >= 3 && dist(first.x, first.y, x, y) < 40) { finish(true); return; } // 첫 별을 다시 누르면 바로 잇기
      chain.push({ x, y, age: 0 });
      if (chain.length > 12) finish(false);
    },
    hold(w, x, y) {
      for (let k = 0; k < 6; k++) shoot(w, x - 300 + rnd(-200, 200), y - 200 + rnd(-120, 60), true);
    },
  };
};
