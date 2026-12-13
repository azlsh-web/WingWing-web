/**
 * 가을 — 노을 진 언덕에 낙엽이 떨어져 바닥에 수북이 쌓인다.
 * 놀이: 마우스로 바닥을 쓸면 낙엽이 차올라 흩날리고, 누르면 그 자리에서 한 줄기 돌풍이 불어(옅은 바람결이 스친다) 주변 낙엽을 날려 보낸다.
 * 떨어지는 낙엽은 본문 뒤(air), 바닥 더미는 아래쪽 버튼(⚙ · 아래 막대) 글자가 읽히게 옅게 (2026-12-13).
 */
import { type Bit, type SceneMaker, type World, clamp, dist, drawBits, glow, mousePush, pick, rnd, speed, sprite, stepBits } from './engine';

type Leaf = { x: number; y: number; vx: number; vy: number; s: number; rot: number; vr: number; ph: number; img: string; rest: number; floor: number };
/** 누른 자리에서 부는 돌풍 — dir: 부는 쪽(1 오른쪽, -1 왼쪽) */
type Swirl = { x: number; y: number; age: number; dir: number; streaks: { dy: number; len: number; bend: number; delay: number }[] };

/** 바닥 낙엽 더미 최대 개수 (PC 기준) */
const PILE = 240;
const IMGS = ['autumn-maple-red', 'autumn-maple-orange', 'autumn-ginkgo', 'autumn-leaf-brown'];

export const autumn: SceneMaker = (w0) => {
  const air: Leaf[] = [], pile: Leaf[] = [], bits: Bit[] = [], swirls: Swirl[] = [];

  const floor = (w: World) => w.H - (w.narrow ? 10 : 16);
  const newLeaf = (w: World, anywhere: boolean): Leaf => ({
    x: rnd(16, w.W - 16), y: anywhere ? rnd(0, w.H * 0.9) : -30, vx: rnd(-8, 8), vy: rnd(26, 48), s: rnd(16, 26), rot: rnd(0, 6), vr: rnd(-1.4, 1.4), ph: rnd(0, 6),
    img: pick(IMGS), rest: 0, floor: Math.random() ** 1.8 * 40, // 아래로 갈수록 빽빽한 더미
  });
  const resize = (w: World) => {
    air.length = 0; pile.length = 0;
    for (let i = 0; i < Math.round(16 * w.dense); i++) air.push(newLeaf(w, true));
    // 처음부터 바닥에 수북이 (사용자 2026-11-26: 더 많은 낙엽이 밑에 가라앉아 있게)
    for (let i = 0; i < Math.round(PILE * 0.85 * w.dense); i++) { const l = newLeaf(w, true); l.x = rnd(0, w.W); l.y = floor(w) - l.floor; pile.push(l); }
  };
  resize(w0);

  const lift = (l: Leaf, vx: number, vy: number) => { l.vx = vx; l.vy = vy; l.vr = rnd(-6, 6); l.rest = 0; air.push(l); };

  return {
    resize,
    step(w, dt) {
      const m = w.mouse;
      // 바람은 좌우로 번갈아 (한쪽으로만 불면 낙엽이 한쪽 벽에 몰린다)
      const wind = Math.sin(w.t * 0.25) * 22;
      for (const s of swirls) s.age += dt;
      while (swirls[0] && swirls[0].age > 1.6) swirls.shift();
      for (let i = air.length - 1; i >= 0; i--) {
        const l = air[i]!;
        const [px, py] = mousePush(m, l.x, l.y, 150, 0.8);
        l.vx += (px - l.vx * 0.5) * dt * 3; l.vy += (py * 0.5 + (40 - l.vy) * 0.6) * dt * 2;
        for (const s of swirls) {
          const dx = l.x - s.x, dy = l.y - s.y, d = Math.hypot(dx, dy) || 1;
          // 바람 부는 쪽 앞의 낙엽일수록 세게, 조금 떠오르며 날아간다
          if (d < 300 && dx * s.dir > -80) { const f = (1 - d / 300) * (1 - s.age / 1.6) * 700 * dt; l.vx += s.dir * f; l.vy -= f * 0.45; l.vr += s.dir * f * 0.01; }
        }
        // 팔랑팔랑: 옆으로 흔들리며 내려온다
        l.x += (l.vx + wind * 0.6 + Math.sin(w.t * 1.7 + l.ph) * 26) * dt;
        l.y += l.vy * dt;
        l.rot += l.vr * dt;
        if (l.y >= floor(w) - l.floor && l.vy > 0) {
          air.splice(i, 1); l.y = floor(w) - l.floor; l.rest = 0; pile.push(l);
          if (pile.length > Math.round(PILE * w.dense)) pile.shift();
        } else {
          // 낙엽은 화면 밖으로 나가지 않는다 — 옆 벽·천장에 닿으면 튕겨 돌아온다 (사용자 2026-11-26)
          const m2 = l.s / 2;
          if (l.x < m2) { l.x = m2; l.vx = Math.abs(l.vx) * 0.6 + 20; }
          if (l.x > w.W - m2) { l.x = w.W - m2; l.vx = -Math.abs(l.vx) * 0.6 - 20; }
          if (l.y < m2 && l.vy < 0) { l.y = m2; l.vy = Math.abs(l.vy) * 0.3; }
        }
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
        if (Math.abs(l.x - s.x) < 200 && floor(w) - s.y < 320) { pile.splice(i, 1); lift(l, s.dir * rnd(120, 320), -rnd(160, 360)); }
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
      for (const l of pile) sprite(g, w.img(l.img), l.x, l.y, l.s, l.rot, 0.65);
    },
    // 떨어지는 낙엽은 본문 뒤 — 글자 · 선지 버튼을 가리지 않는다
    air(g, w) {
      for (const l of air) sprite(g, w.img(l.img), l.x, l.y, l.s, l.rot, 0.9, Math.cos(w.t * 2.6 + l.ph));
    },
    front(g, w) {
      // 바람결: 가늘고 옅은 줄이 바람 부는 쪽으로 스치며 앞이 그려지고 꼬리가 사라진다
      g.lineCap = 'round';
      for (const s of swirls) for (const k of s.streaks) {
        const a = clamp((s.age - k.delay) / 1.1, 0, 1);
        if (a <= 0 || a >= 1) continue;
        const head = Math.min(1, a * 1.6), tail = Math.max(0, a * 1.6 - 0.6);
        g.strokeStyle = `rgb(255 225 180 / ${0.28 * Math.sin(a * Math.PI)})`; g.lineWidth = 1.4;
        g.beginPath();
        for (let q = tail; q <= head + 0.001; q += 0.05) {
          const x = s.x + s.dir * (q * k.len - 40), y = s.y + k.dy + Math.sin(q * Math.PI) * k.bend;
          if (q === tail) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      // 화면 가운데 쪽으로 분다
      const dir = x < w.W / 2 ? 1 : -1;
      swirls.push({ x, y: clamp(y, 0, w.H), age: 0, dir, streaks: Array.from({ length: 5 }, (_, i) => ({ dy: (i - 2) * 16 + rnd(-6, 6), len: rnd(180, 300), bend: rnd(-18, 18), delay: i * 0.06 + rnd(0, 0.1) })) });
      if (swirls.length > 4) swirls.shift();
      for (let i = 0; i < 4; i++) { const l = newLeaf(w, true); l.x = x; l.y = y; l.vx = dir * rnd(140, 260); l.vy = rnd(-120, -20); l.vr = dir * rnd(2, 6); air.push(l); }
    },
  };
};
