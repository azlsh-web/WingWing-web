/**
 * 겨울 — 눈이 내려 바닥에 소복이 쌓이고, 화면 맨 위 가장자리에 고드름이 천천히 자란다.
 * 놀이: 마우스는 따뜻해서 가까이 온 눈송이가 녹고, 쌓인 눈을 쓸면 흩날린다.
 *       고드름을 스치면 똑 부러져 떨어지고(바닥에 닿으면 와장창), 누르면 눈덩이를 던져 퍽!
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, dist, drawBits, glow, pick, rnd, speed, sprite, stepBits } from './engine';

type Flake = { x: number; y: number; vy: number; s: number; rot: number; ph: number; img: string; melt: number };
type Ball = { x0: number; y0: number; x1: number; y1: number; age: number; dur: number };
/** 고드름: len이 maxLen까지 천천히 자라고, 부러지면 0부터 다시 */
type Icicle = { x: number; wd: number; len: number; maxLen: number; drip: number };
type Shard = { x: number; y: number; vy: number; wd: number; len: number; rot: number; vr: number };

const COL = 6;

/** 고드름 하나 — 위가 넓고 끝이 뾰족, 왼쪽에 빛 받은 줄 */
function icicle(g: CanvasRenderingContext2D, x: number, y: number, wd: number, len: number, rot: number) {
  if (len < 1) return;
  g.save(); g.translate(x, y); g.rotate(rot);
  const gr = g.createLinearGradient(-wd / 2, 0, wd / 2, 0);
  gr.addColorStop(0, 'rgb(235 248 255 / 0.95)'); gr.addColorStop(1, 'rgb(150 200 235 / 0.85)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(-wd / 2, 0); g.quadraticCurveTo(-wd * 0.25, len * 0.6, 0, len); g.quadraticCurveTo(wd * 0.3, len * 0.55, wd / 2, 0); g.closePath(); g.fill();
  g.strokeStyle = 'rgb(255 255 255 / 0.9)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-wd * 0.2, 2); g.lineTo(-wd * 0.05, len * 0.7); g.stroke();
  g.restore();
}
const FLAKES = ['winter-snowflake-1', 'winter-snowflake-2'];

export const winter: SceneMaker = (w0) => {
  const flakes: Flake[] = [], balls: Ball[] = [], bits: Bit[] = [], icicles: Icicle[] = [], shards: Shard[] = [];
  const stars: { x: number; y: number; ph: number }[] = [];
  let snow: number[] = [];
  const maxSnow = (w: World) => (w.narrow ? 22 : 40);

  const newFlake = (w: World, anywhere: boolean): Flake => ({ x: rnd(0, w.W), y: anywhere ? rnd(0, w.H) : -16, vy: rnd(26, 60), s: rnd(8, 18), rot: rnd(0, 6), ph: rnd(0, 6), img: pick(FLAKES), melt: 0 });
  const top = (w: World, x: number) => w.H - (snow[clamp(Math.floor(x / COL), 0, snow.length - 1)] ?? 0);
  const resize = (w: World) => {
    snow = Array.from({ length: Math.ceil(w.W / COL) + 1 }, (_, i) => 6 + Math.sin(i * 0.08) * 3);
    flakes.length = 0; icicles.length = 0; stars.length = 0;
    for (let i = 0; i < Math.round(34 * w.dense); i++) flakes.push(newFlake(w, true));
    // 고드름: 맨 위 가장자리를 따라 크기가 들쭉날쭉 (짧게 — 본문을 가리지 않게)
    for (let x = rnd(4, 20); x < w.W; x += rnd(14, 34)) {
      const maxLen = rnd(10, w.narrow ? 30 : 46) * (Math.random() < 0.2 ? 1.4 : 1);
      icicles.push({ x, wd: rnd(5, 10), len: maxLen * rnd(0.6, 1), maxLen, drip: rnd(2, 9) });
    }
    for (let i = 0; i < Math.round(8 * w.dense); i++) stars.push({ x: rnd(0, w.W), y: rnd(w.H * 0.15, w.H * 0.6), ph: rnd(0, 6) });
  };
  resize(w0);

  const addSnow = (x: number, amt: number) => {
    const i = Math.floor(x / COL);
    for (let k = -3; k <= 3; k++) if (snow[i + k] !== undefined) snow[i + k] = snow[i + k]! + amt * (1 - Math.abs(k) / 4);
  };

  return {
    resize,
    step(w, dt) {
      const m = w.mouse, mx = maxSnow(w);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]!;
        f.y += f.vy * (1 - f.melt) * dt + (f.melt > 0.6 ? 240 * dt : 0);
        f.x += Math.sin(w.t * 0.9 + f.ph) * 20 * dt + 8 * dt;
        f.rot += 0.4 * dt;
        // 따뜻한 마우스: 가까우면 녹는다
        if (m.on && dist(f.x, f.y, m.x, m.y) < 70) f.melt = Math.min(1, f.melt + dt * 1.8);
        if (f.melt >= 1 || f.y > w.H + 20) { flakes[i] = newFlake(w, false); continue; }
        if (f.melt < 0.3 && f.y >= top(w, f.x)) { addSnow(f.x, 0.35); flakes[i] = newFlake(w, false); }
      }
      // 쌓인 눈: 넘치면 조금씩 내려앉고, 이웃 칸과 고르게
      for (let i = 0; i < snow.length; i++) {
        const l = snow[i - 1] ?? snow[i]!, r = snow[i + 1] ?? snow[i]!;
        snow[i] = snow[i]! + (l + r - 2 * snow[i]!) * 0.8 * dt;
        if (snow[i]! > mx) snow[i] = snow[i]! - (snow[i]! - mx) * dt;
      }
      // 눈 쓸기
      const sp = speed(m);
      if (m.on && sp > 100 && m.y > top(w, m.x) - 40) {
        const i = Math.floor(m.x / COL);
        for (let k = -4; k <= 4; k++) if ((snow[i + k] ?? 0) > 2) snow[i + k] = snow[i + k]! - Math.min(snow[i + k]! - 2, sp * 0.004);
        if (Math.random() < 0.6) burstBits(bits, m.x, top(w, m.x), 2, { speed: [40, 120], up: 120, sizes: [1.5, 3], color: '#ffffff', grav: 260, life: 0.9 });
      }
      // 고드름: 자라고, 끝에서 물방울이 똑, 마우스로 스치면 부러진다
      for (const ic of icicles) {
        ic.len = Math.min(ic.maxLen, ic.len + dt * 1.2);
        ic.drip -= dt;
        if (ic.drip <= 0) { ic.drip = rnd(4, 12); if (ic.len > 10) bits.push({ x: ic.x, y: ic.len, vx: 0, vy: 20, size: 2.2, rot: 0, vr: 0, age: 0, life: 1.6, grav: 600, drag: 0, color: 'rgb(140 195 235 / 0.9)' }); }
        if (m.on && ic.len > 8 && Math.abs(m.x - ic.x) < ic.wd && m.y < ic.len + 4 && speed(m) > 60) {
          shards.push({ x: ic.x, y: 0, vy: 0, wd: ic.wd, len: ic.len, rot: 0, vr: rnd(-2, 2) });
          ic.len = 0;
        }
      }
      for (let i = shards.length - 1; i >= 0; i--) {
        const sh = shards[i]!;
        sh.vy += 900 * dt; sh.y += sh.vy * dt; sh.rot += sh.vr * dt;
        if (sh.y + sh.len > top(w, sh.x)) {
          burstBits(bits, sh.x, top(w, sh.x), 10, { speed: [60, 180], up: 140, sizes: [1, 2.6], colors: ['#ffffff', '#cfe8fa', '#a9d4f2'], grav: 500, life: 0.8 });
          shards.splice(i, 1);
        }
      }
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]!;
        b.age += dt;
        if (b.age >= b.dur) {
          burstBits(bits, b.x1, b.y1, 18, { speed: [60, 220], sizes: [1.5, 4], colors: ['#ffffff', '#e6f3ff'], grav: 300, life: 1.1 });
          burstBits(bits, b.x1, b.y1, 4, { speed: [40, 120], sizes: [10, 16], imgs: FLAKES, grav: 80, life: 1.2 });
          balls.splice(i, 1);
        }
      }
      while (flakes.length < Math.round(34 * w.dense)) flakes.push(newFlake(w, false));
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      // 먼 눈 덮인 언덕
      g.fillStyle = 'rgb(206 228 244 / 0.7)'; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, H - H * 0.16 + Math.sin(x * 0.004 + 0.6) * 26 + Math.sin(x * 0.011) * 8);
      g.lineTo(W, H); g.closePath(); g.fill();
      for (const s of stars) sprite(g, w.img('winter-star'), s.x, s.y, 16, 0, Math.max(0, Math.sin(t * 1.3 + s.ph)) * 0.7);
      // 서리 — 아래 양쪽 모서리에서 자라난 것처럼
      const fr = w.img('winter-frost'), fs = w.narrow ? 120 : 200;
      if (fr) {
        g.save(); g.globalAlpha = 0.55; g.translate(0, H); g.scale(1, -1); g.drawImage(fr, 0, 0, fs, fs); g.restore();
        g.save(); g.globalAlpha = 0.55; g.translate(W, H); g.scale(-1, -1); g.drawImage(fr, 0, 0, fs, fs); g.restore();
      }
      // 쌓인 눈
      g.fillStyle = '#ffffff';
      g.shadowColor = 'rgb(120 170 210 / 0.45)'; g.shadowBlur = 10; g.shadowOffsetY = -2;
      g.beginPath(); g.moveTo(0, H);
      for (let i = 0; i < snow.length; i++) g.lineTo(i * COL, H - snow[i]!);
      g.lineTo(W, H); g.closePath(); g.fill();
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
      // 맨 위 쌓인 눈 띠 + 고드름
      g.fillStyle = 'rgb(255 255 255 / 0.9)';
      g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, 4 + Math.sin(x * 0.05) * 2 + Math.sin(x * 0.013) * 2);
      g.lineTo(W, 0); g.closePath(); g.fill();
      for (const ic of icicles) icicle(g, ic.x, 0, ic.wd, ic.len, 0);
    },
    front(g, w) {
      for (const sh of shards) icicle(g, sh.x, sh.y, sh.wd, sh.len, sh.rot);
      for (const f of flakes) {
        if (f.melt > 0.6) { g.fillStyle = 'rgb(120 180 230 / 0.7)'; g.beginPath(); g.ellipse(f.x, f.y, 2, 3.4, 0, 0, Math.PI * 2); g.fill(); }
        else sprite(g, w.img(f.img), f.x, f.y, f.s * (1 - f.melt * 0.8), f.rot, 0.9 * (1 - f.melt * 0.5));
      }
      for (const b of balls) {
        const k = b.age / b.dur, x = b.x0 + (b.x1 - b.x0) * k, y = b.y0 + (b.y1 - b.y0) * k - Math.sin(k * Math.PI) * 140;
        glow(g, x, y, 16, 'rgb(160 200 235 / 0.6)');
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
      }
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      // 가까운 아래 모서리 쪽 눈더미에서 퍼 와서 던진다
      const fromLeft = x > w.W / 2;
      const x0 = fromLeft ? w.W * 0.08 : w.W * 0.92;
      addSnow(x0, -3);
      balls.push({ x0, y0: top(w, x0), x1: x, y1: y, age: 0, dur: clamp(dist(x0, w.H, x, y) / 900, 0.35, 0.8) });
    },
  };
};
