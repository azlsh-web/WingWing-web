/**
 * 겨울 — 눈이 내려 바닥에 소복이 쌓이고, 화면 맨 위 가장자리에 고드름이 금방금방 자란다.
 * 고드름은 맨 위 버튼 · 제목 글자를 덮지 않게 짧게, 아래 모서리 서리 · 먼 언덕은 옅게, 내리는 눈은 본문 뒤(air) (2026-12-13).
 * 놀이: 마우스는 따뜻해서 가까이 온 눈송이가 녹고, 쌓인 눈을 쓸면 흩날린다. 고드름을 스치면 똑 부러져 떨어진다.
 *       새총: 꾹 누르면 그 자리에서 눈덩이가 커지고, 누른 채 끌면 고무줄이 당겨진다. 떼면 반대쪽으로 포물선을 그리며 날아가
 *       고드름을 맞혀 부순다(클수록 많이). 당기지 않고 떼면 툭 떨어져 바닥 눈에 박힌다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, dist, drawBits, pick, rnd, speed, sprite, stepBits } from './engine';

type Flake = { x: number; y: number; vy: number; s: number; rot: number; ph: number; img: string; melt: number };
/** 눈덩이: 누르는 동안 r이 커지고(held, 새총 자리 ax·ay에서 당겨진 x·y), 떼면 날아간다 */
type Ball = { x: number; y: number; r: number; vx: number; vy: number; spin: number; ax: number; ay: number };
const GRAV = 650;
const PULL = 150;
/** 고드름: len이 maxLen까지 천천히 자라고, 부러지면 0부터 다시 */
type Icicle = { x: number; wd: number; len: number; maxLen: number; drip: number };
type Shard = { x: number; y: number; vx: number; vy: number; wd: number; len: number; rot: number; vr: number };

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

/** 눈덩이 — 아래쪽에 옅은 그늘, 굴린 자국 */
function snowball(g: CanvasRenderingContext2D, b: Ball) {
  const gr = g.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.75, '#f1f7fc'); gr.addColorStop(1, '#cfe1f0');
  g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgb(170 200 225 / 0.5)'; g.lineWidth = 1;
  for (let k = 0; k < 3; k++) { const a = b.spin + k * 2.1; g.beginPath(); g.arc(b.x, b.y, b.r * 0.6, a, a + 0.7); g.stroke(); }
}

export const winter: SceneMaker = (w0) => {
  let held: Ball | null = null;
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
    // 고드름: 맨 위 가장자리를 따라 크기가 들쭉날쭉, 가끔 아주 긴 것
    for (let x = rnd(4, 20); x < w.W; x += rnd(16, 38)) {
      const maxLen = rnd(w.narrow ? 10 : 16, w.narrow ? 26 : 46) * (Math.random() < 0.2 ? 1.3 : 1);
      icicles.push({ x, wd: rnd(8, 16) * (w.narrow ? 0.8 : 1), len: maxLen * rnd(0.5, 1), maxLen, drip: rnd(2, 9) });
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
        ic.len = Math.min(ic.maxLen, ic.len + dt * 12);
        ic.drip -= dt;
        if (ic.drip <= 0) { ic.drip = rnd(4, 12); if (ic.len > 10) bits.push({ x: ic.x, y: ic.len, vx: 0, vy: 20, size: 2.2, rot: 0, vr: 0, age: 0, life: 1.6, grav: 600, drag: 0, color: 'rgb(140 195 235 / 0.9)' }); }
        if (m.on && ic.len > 8 && Math.abs(m.x - ic.x) < ic.wd && m.y < ic.len + 4 && speed(m) > 60) {
          shards.push({ x: ic.x, y: 0, vx: 0, vy: 0, wd: ic.wd, len: ic.len, rot: 0, vr: rnd(-2, 2) });
          ic.len = 0;
        }
      }
      for (let i = shards.length - 1; i >= 0; i--) {
        const sh = shards[i]!;
        sh.vy += 900 * dt; sh.y += sh.vy * dt; sh.x += sh.vx * dt; sh.rot += sh.vr * dt;
        if (sh.y + sh.len > top(w, sh.x)) {
          burstBits(bits, sh.x, top(w, sh.x), 10, { speed: [60, 180], up: 140, sizes: [1, 2.6], colors: ['#ffffff', '#cfe8fa', '#a9d4f2'], grav: 500, life: 0.8 });
          shards.splice(i, 1);
        }
      }
      // 누르고 있는 눈덩이는 점점 커진다
      if (held) {
        held.r = Math.min(w.narrow ? 30 : 44, held.r + dt * 28);
        held.spin += dt * 2;
        if (Math.random() < dt * 20) burstBits(bits, held.x + rnd(-held.r, held.r), held.y + held.r * 0.8, 1, { speed: [10, 40], up: 30, sizes: [1, 2], color: '#ffffff', grav: 200, life: 0.5 });
      }
      // 던진 눈덩이: 위로 날아가며 닿는 고드름을 부순다
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]!;
        b.vy += GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += dt * 6;
        for (const ic of icicles) {
          if (ic.len > 4 && Math.abs(ic.x - b.x) < b.r + ic.wd / 2 && b.y - b.r < ic.len) {
            shards.push({ x: ic.x, y: 0, vx: (ic.x - b.x) * rnd(4, 8), vy: rnd(-260, -80), wd: ic.wd, len: ic.len, rot: 0, vr: rnd(-6, 6) });
            burstBits(bits, ic.x, ic.len * 0.6, 5, { speed: [60, 160], sizes: [1, 2.4], colors: ['#ffffff', '#cfe8fa'], grav: 400, life: 0.7 });
            ic.len = 0;
          }
        }
        // 천장·바닥 눈·화면 옆에 닿으면 퍽
        const floorHit = b.vy > 0 && b.y + b.r * 0.5 > top(w, b.x);
        if (b.y - b.r < 6 || floorHit || b.x < -b.r || b.x > w.W + b.r) {
          const y = clamp(b.y, b.r, w.H);
          burstBits(bits, b.x, y, Math.round(10 + b.r), { speed: [60, 240], up: floorHit ? 120 : 0, sizes: [1.5, 4], colors: ['#ffffff', '#e6f3ff'], grav: 380, life: 1.1 });
          burstBits(bits, b.x, y, 4, { speed: [40, 120], sizes: [10, 16], imgs: FLAKES, grav: 80, life: 1.2 });
          if (floorHit) addSnow(b.x, b.r * 0.25);
          balls.splice(i, 1);
        }
      }
      while (flakes.length < Math.round(34 * w.dense)) flakes.push(newFlake(w, false));
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      // 먼 눈 덮인 언덕
      g.fillStyle = 'rgb(206 228 244 / 0.5)'; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, H - H * 0.16 + Math.sin(x * 0.004 + 0.6) * 26 + Math.sin(x * 0.011) * 8);
      g.lineTo(W, H); g.closePath(); g.fill();
      for (const s of stars) sprite(g, w.img('winter-star'), s.x, s.y, 16, 0, Math.max(0, Math.sin(t * 1.3 + s.ph)) * 0.7);
      // 서리 — 아래 양쪽 모서리에서 자라난 것처럼
      const fr = w.img('winter-frost'), fs = w.narrow ? 90 : 150;
      if (fr) {
        g.save(); g.globalAlpha = 0.3; g.translate(0, H); g.scale(1, -1); g.drawImage(fr, 0, 0, fs, fs); g.restore();
        g.save(); g.globalAlpha = 0.3; g.translate(W, H); g.scale(-1, -1); g.drawImage(fr, 0, 0, fs, fs); g.restore();
      }
      // 쌓인 눈
      // 윤곽 그늘: 흐린 그림자(shadowBlur)는 폰에서 매 프레임 그리기 무거워(끌 때 버벅임) 폰은 옅은 선으로 대신한다
      g.fillStyle = '#ffffff';
      if (!w.narrow) { g.shadowColor = 'rgb(120 170 210 / 0.45)'; g.shadowBlur = 10; g.shadowOffsetY = -2; }
      g.beginPath(); g.moveTo(0, H);
      for (let i = 0; i < snow.length; i++) g.lineTo(i * COL, H - snow[i]!);
      g.lineTo(W, H); g.closePath(); g.fill();
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
      if (w.narrow) {
        g.strokeStyle = 'rgb(120 170 210 / 0.4)'; g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < snow.length; i++) g.lineTo(i * COL, H - snow[i]! - 1);
        g.stroke();
      }
      // 맨 위 쌓인 눈 띠 + 고드름
      g.fillStyle = 'rgb(255 255 255 / 0.9)';
      g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, 4 + Math.sin(x * 0.05) * 2 + Math.sin(x * 0.013) * 2);
      g.lineTo(W, 0); g.closePath(); g.fill();
      for (const ic of icicles) icicle(g, ic.x, 0, ic.wd, ic.len, 0);
    },
    // 내리는 눈송이는 본문 뒤 — 글자 · 선지 버튼을 가리지 않는다
    air(g, w) {
      for (const f of flakes) {
        if (f.melt > 0.6) { g.fillStyle = 'rgb(120 180 230 / 0.7)'; g.beginPath(); g.ellipse(f.x, f.y, 2, 3.4, 0, 0, Math.PI * 2); g.fill(); }
        else sprite(g, w.img(f.img), f.x, f.y, f.s * (1 - f.melt * 0.8), f.rot, 0.9 * (1 - f.melt * 0.5));
      }
    },
    front(g, w) {
      for (const sh of shards) icicle(g, sh.x, sh.y, sh.wd, sh.len, sh.rot);
      // 새총: 고무줄 두 가닥과 날아갈 길 미리 보기
      if (held) {
        const dx = held.ax - held.x, dy = held.ay - held.y, pulled = Math.hypot(dx, dy) > 12;
        if (pulled) {
          g.strokeStyle = 'rgb(140 80 50 / 0.85)'; g.lineWidth = 3; g.lineCap = 'round';
          for (const side of [-1, 1]) { g.beginPath(); g.moveTo(held.ax + side * 22, held.ay - 6); g.lineTo(held.x, held.y); g.stroke(); }
          g.fillStyle = 'rgb(140 80 50 / 0.9)';
          for (const side of [-1, 1]) { g.beginPath(); g.arc(held.ax + side * 22, held.ay - 6, 3.5, 0, Math.PI * 2); g.fill(); }
          const vx = dx * 7; let px = held.x, py = held.y, vy = dy * 7;
          g.fillStyle = 'rgb(60 110 170)';
          for (let k = 0; k < 14; k++) {
            for (let q = 0; q < 4; q++) { vy += GRAV * 0.016; px += vx * 0.016; py += vy * 0.016; }
            g.globalAlpha = 0.55 * (1 - k / 14); g.beginPath(); g.arc(px, py, 3.2, 0, Math.PI * 2); g.fill();
          }
          g.globalAlpha = 1;
        }
      }
      for (const b of held ? [...balls, held] : balls) snowball(g, b);
      drawBits(g, bits, w);
    },
    press(_w, x, y) { held = { x, y, r: 11, vx: 0, vy: 0, spin: 0, ax: x, ay: y }; },
    drag(_w, x, y) {
      if (!held) return;
      // 당기는 길이는 PULL까지
      const dx = x - held.ax, dy = y - held.ay, d = Math.hypot(dx, dy) || 1, k = Math.min(1, PULL / d);
      held.x = held.ax + dx * k; held.y = held.ay + dy * k;
    },
    release(_w, _x, _y, cancel) {
      const b = held; held = null;
      if (!b) return;
      if (cancel) { burstBits(bits, b.x, b.y, 8, { speed: [30, 90], sizes: [1, 2.4], color: '#ffffff', grav: 200, life: 0.6 }); return; }
      // 당긴 반대쪽으로 쏜다. 안 당겼으면 툭 떨어진다
      b.vx = (b.ax - b.x) * 7; b.vy = (b.ay - b.y) * 7;
      balls.push(b);
      if (balls.length > 5) balls.shift();
    },
  };
};
