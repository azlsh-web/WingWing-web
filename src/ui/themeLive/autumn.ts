/**
 * 가을 — 노을 진 언덕에 낙엽이 떨어져 바닥에 수북이 쌓인다.
 * 놀이: 마우스로 바닥을 쓸면 낙엽이 차올라 흩날리고, 빈 곳을 누르면 회오리가 일어 주변 낙엽을 감아올린다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, dist, drawBits, glow, mousePush, pick, rnd, speed, sprite, stepBits } from './engine';

type Leaf = { x: number; y: number; vx: number; vy: number; s: number; rot: number; vr: number; ph: number; img: string; rest: number; floor: number };
type Swirl = { x: number; y: number; age: number };

const IMGS = ['autumn-maple-red', 'autumn-maple-orange', 'autumn-ginkgo', 'autumn-leaf-brown'];

export const autumn: SceneMaker = (w0) => {
  const air: Leaf[] = [], pile: Leaf[] = [], bits: Bit[] = [], swirls: Swirl[] = [];

  const floor = (w: World) => w.H - (w.narrow ? 10 : 16);
  const newLeaf = (w: World, anywhere: boolean): Leaf => ({
    x: rnd(-40, w.W), y: anywhere ? rnd(0, w.H * 0.9) : -30, vx: rnd(-8, 8), vy: rnd(26, 48), s: rnd(16, 26), rot: rnd(0, 6), vr: rnd(-1.4, 1.4), ph: rnd(0, 6),
    img: pick(IMGS), rest: 0, floor: rnd(0, 22),
  });
  const resize = (w: World) => {
    air.length = 0; pile.length = 0;
    for (let i = 0; i < Math.round(16 * w.dense); i++) air.push(newLeaf(w, true));
    // 처음부터 조금 쌓여 있게
    for (let i = 0; i < Math.round(40 * w.dense); i++) { const l = newLeaf(w, true); l.x = rnd(0, w.W); l.y = floor(w) - l.floor; pile.push(l); }
  };
  resize(w0);

  const lift = (l: Leaf, vx: number, vy: number) => { l.vx = vx; l.vy = vy; l.vr = rnd(-6, 6); l.rest = 0; air.push(l); };

  return {
    resize,
    step(w, dt) {
      const m = w.mouse;
      const wind = 18 + Math.sin(w.t * 0.25) * 16;
      for (const s of swirls) s.age += dt;
      while (swirls[0] && swirls[0].age > 1.6) swirls.shift();
      for (let i = air.length - 1; i >= 0; i--) {
        const l = air[i]!;
        const [px, py] = mousePush(m, l.x, l.y, 150, 0.8);
        l.vx += (px - l.vx * 0.5) * dt * 3; l.vy += (py * 0.5 + (40 - l.vy) * 0.6) * dt * 2;
        for (const s of swirls) {
          const dx = l.x - s.x, dy = l.y - s.y, d = Math.hypot(dx, dy) || 1;
          if (d < 260) { const f = (1 - d / 260) * (1 - s.age / 1.6) * 900 * dt; l.vx += (-dy / d) * f - (dx / d) * f * 0.25; l.vy += (dx / d) * f - f * 0.6; }
        }
        // 팔랑팔랑: 옆으로 흔들리며 내려온다
        l.x += (l.vx + wind * 0.6 + Math.sin(w.t * 1.7 + l.ph) * 26) * dt;
        l.y += l.vy * dt;
        l.rot += l.vr * dt;
        if (l.y >= floor(w) - l.floor && l.vy > 0) {
          air.splice(i, 1); l.y = floor(w) - l.floor; l.rest = 0; pile.push(l);
          if (pile.length > Math.round(90 * w.dense)) pile.shift();
        } else if (l.x > w.W + 60 || l.x < -80 || l.y < -200) air.splice(i, 1);
      }
      while (air.length < Math.round(16 * w.dense)) air.push(newLeaf(w, false));
      // 바닥 쓸기
      const sp = speed(m);
      if (m.on && sp > 120 && m.y > floor(w) - 90) {
        for (let i = pile.length - 1; i >= 0; i--) {
          const l = pile[i]!;
          if (dist(l.x, l.y, m.x, m.y) < 70) { pile.splice(i, 1); lift(l, m.vx * 0.6 + rnd(-40, 40), -rnd(160, 340) - sp * 0.15); }
        }
      }
      for (const s of swirls) if (s.age < 0.1) for (let i = pile.length - 1; i >= 0; i--) {
        const l = pile[i]!;
        // 회오리가 바닥 가까이에서 일어났을 때만 쌓인 낙엽을 감아올린다
        if (Math.abs(l.x - s.x) < 200 && floor(w) - s.y < 320) { pile.splice(i, 1); lift(l, rnd(-60, 60), -rnd(200, 420)); }
      }
      for (const l of pile) l.rest += dt;
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      // 지는 해와 노을
      glow(g, W * 0.84, H * 0.8, Math.max(W, H) * 0.6, 'rgb(255 110 40 / 0.5)');
      glow(g, W * 0.84, H * 0.82, 150 + Math.sin(t * 0.5) * 8, 'rgb(255 200 100 / 0.95)', 0.9);
      // 먼 언덕과 나무 그림자
      const hill = (base: number, amp: number, f: number, col: string) => {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, H - base + Math.sin(x * f + 1.3) * amp + Math.sin(x * f * 2.7) * amp * 0.3);
        g.lineTo(W, H); g.closePath(); g.fill();
      };
      hill(H * 0.2, 34, 0.0035, 'rgb(120 46 18 / 0.75)');
      hill(H * 0.1, 18, 0.006, 'rgb(70 26 10 / 0.92)');
      for (const l of pile) sprite(g, w.img(l.img), l.x, l.y, l.s, l.rot, 0.95);
    },
    front(g, w) {
      for (const l of air) sprite(g, w.img(l.img), l.x, l.y, l.s, l.rot, 0.9, Math.cos(w.t * 2.6 + l.ph));
      for (const s of swirls) {
        const f = 1 - s.age / 1.6;
        g.globalAlpha = f * 0.35; g.strokeStyle = '#ffd39a'; g.lineWidth = 2;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(s.x, s.y, 30 + k * 34 + s.age * 60, s.age * 6 + k, s.age * 6 + k + 2.2); g.stroke(); }
      }
      g.globalAlpha = 1;
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      swirls.push({ x, y: clamp(y, 0, w.H), age: 0 });
      burstBits(bits, x, y, 6, { speed: [80, 200], sizes: [14, 22], imgs: IMGS, grav: 90, life: 1.5, up: 80 });
    },
  };
};
