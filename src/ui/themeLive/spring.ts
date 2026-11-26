/**
 * 봄 — 왼쪽 위 벚나무 가지에서 꽃잎이 날리고, 아래 언덕에 쌓인다.
 * 놀이: 마우스를 휘두르면 그쪽으로 바람이 분다. 빈 곳을 누르면 꽃잎을 잡아 반짝 — 근처에 꽃잎이 없으면 꽃 한 송이가 핀다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, dist, drawBits, glow, mousePush, pick, rnd, sprite, stepBits } from './engine';

type Petal = { x: number; y: number; vx: number; vy: number; s: number; rot: number; ph: number; img: string; rest: number };
type Bloom = { x: number; y: number; s: number; rot: number };

const AIR = ['spring-petal', 'spring-petal', 'spring-petal', 'spring-blossom'];

export const spring: SceneMaker = (w0) => {
  const petals: Petal[] = [], landed: Petal[] = [], bits: Bit[] = [];
  let blooms: Bloom[] = [];
  let gust = 0;

  const ground = (w: World, x: number) => w.H - (w.narrow ? 26 : 46) - Math.sin(x * 0.004 + 1) * 18 - Math.sin(x * 0.011) * 6;
  /** 가지: 왼쪽 위 모서리에서 뻗는 두 갈래 (화면 크기 비율) */
  const branch = (w: World) => {
    const k = w.narrow ? 0.55 : 1;
    return [
      [[-20, 40], [120 * k, 90 * k], [260 * k, 70 * k], [380 * k, 130 * k]],
      [[120 * k, 90 * k], [170 * k, 170 * k], [240 * k, 210 * k], [300 * k, 260 * k]],
    ] as [number, number][][];
  };
  const newPetal = (w: World, anywhere: boolean): Petal => {
    // 반은 가지에서, 반은 화면 위에서 떨어진다
    const fromTree = Math.random() < 0.5;
    const b = branch(w)[0]!;
    const p = b[Math.floor(rnd(1, b.length))]!;
    return {
      x: anywhere ? rnd(0, w.W) : fromTree ? p[0] + rnd(-30, 30) : rnd(0, w.W), y: anywhere ? rnd(0, w.H) : fromTree ? p[1] : -20,
      vx: rnd(-6, 6), vy: rnd(20, 36), s: rnd(12, 20), rot: rnd(0, 6), ph: rnd(0, 6), img: pick(AIR), rest: 0,
    };
  };
  const resize = (w: World) => {
    petals.length = 0; landed.length = 0;
    for (let i = 0; i < Math.round(20 * w.dense); i++) petals.push(newPetal(w, true));
    blooms = [];
    for (const seg of branch(w)) for (let i = 1; i < seg.length; i++) {
      const [ax, ay] = seg[i - 1]!, [bx, by] = seg[i]!;
      for (let k = 0; k < 3; k++) { const f = rnd(0.2, 1); blooms.push({ x: ax + (bx - ax) * f + rnd(-14, 14), y: ay + (by - ay) * f + rnd(-12, 12), s: rnd(20, 34) * (w.narrow ? 0.7 : 1), rot: rnd(0, 6) }); }
    }
  };
  resize(w0);

  return {
    resize,
    step(w, dt) {
      gust *= Math.exp(-1.5 * dt);
      const wind = 10 + Math.sin(w.t * 0.35) * 14 + gust;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i]!;
        const [px, py] = mousePush(w.mouse, p.x, p.y, 160, 0.9);
        p.vx += (px - p.vx * 0.6) * dt * 3; p.vy += (py * 0.6 + (30 - p.vy) * 0.8) * dt * 2;
        p.x += (p.vx + wind + Math.sin(w.t * 1.4 + p.ph) * 16) * dt;
        p.y += p.vy * dt;
        p.rot += (0.6 + Math.abs(p.vx) * 0.01) * dt;
        if (p.y >= ground(w, p.x) + rnd(0, 18)) {
          landed.push({ ...p, rest: 0 });
          if (landed.length > 60) landed.shift();
          petals[i] = newPetal(w, false);
        } else if (p.x > w.W + 40 || p.x < -60 || p.y < -80) petals[i] = newPetal(w, false);
      }
      // 언덕에 쌓인 꽃잎: 휘두르면 다시 날아오르고, 오래되면 스르르
      for (let i = landed.length - 1; i >= 0; i--) {
        const p = landed[i]!;
        p.rest += dt;
        const [px, py] = mousePush(w.mouse, p.x, p.y, 90, 1);
        if (Math.hypot(px, py) > 160) { petals.push({ ...p, vx: px * 0.5, vy: Math.min(-80, py * 0.5) - rnd(40, 120), rest: 0 }); landed.splice(i, 1); }
        else if (p.rest > 14) landed.splice(i, 1);
      }
      while (petals.length > Math.round(34 * w.dense)) petals.shift();
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      glow(g, W * 0.75, H * 0.2, Math.max(W, H) * 0.35, 'rgb(255 214 236 / 0.8)', 0.7);
      // 언덕 두 겹
      const hill = (dy: number, f: number, col: string) => {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, ground(w, x) + dy + Math.sin(x * f + 2) * 14);
        g.lineTo(W, H); g.closePath(); g.fill();
      };
      hill(-30, 0.003, 'rgb(214 240 200 / 0.55)');
      hill(0, 0.006, 'rgb(176 224 160 / 0.7)');
      // 가지 — 바람에 아주 살짝 흔들린다
      g.save();
      g.translate(0, 40); g.rotate(Math.sin(t * 0.8) * 0.012); g.translate(0, -40);
      g.strokeStyle = 'rgb(120 72 60 / 0.75)'; g.lineCap = 'round';
      branch(w).forEach((seg, si) => {
        g.lineWidth = si === 0 ? 9 : 5;
        g.beginPath(); g.moveTo(seg[0]![0], seg[0]![1]);
        g.bezierCurveTo(seg[1]![0], seg[1]![1], seg[2]![0], seg[2]![1], seg[3]![0], seg[3]![1]);
        g.stroke();
      });
      for (const b of blooms) sprite(g, w.img('spring-blossom'), b.x, b.y, b.s, b.rot + Math.sin(t + b.x) * 0.05, 0.92);
      g.restore();
      for (const p of landed) sprite(g, w.img(p.img), p.x, p.y, p.s, p.rot, clamp(1 - (p.rest - 10) / 4, 0, 0.9));
    },
    front(g, w) {
      for (const p of petals) sprite(g, w.img(p.img), p.x, p.y, p.s, p.rot, 0.85, Math.cos(w.t * 2.2 + p.ph));
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      let best = -1, bd = 46;
      petals.forEach((p, i) => { const d = dist(p.x, p.y, x, y); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) {
        // 잡았다! 반짝이며 꽃으로
        const p = petals[best]!;
        burstBits(bits, p.x, p.y, 10, { speed: [50, 150], sizes: [10, 16], imgs: ['spring-sparkle'], grav: -10, life: 0.9 });
        burstBits(bits, p.x, p.y, 4, { speed: [30, 80], sizes: [16, 22], imgs: ['spring-blossom'], grav: 60, life: 1.2 });
        petals[best] = newPetal(w, false);
      } else {
        // 바람 한 줄기 + 그 자리에 꽃 한 송이
        gust += 60;
        burstBits(bits, x, y, 8, { speed: [40, 140], sizes: [12, 18], imgs: ['spring-petal', 'spring-forsythia'], grav: 40, life: 1.4 });
        burstBits(bits, x, y, 5, { speed: [20, 70], sizes: [8, 14], imgs: ['spring-sparkle'], grav: -20, life: 0.8 });
      }
    },
  };
};
