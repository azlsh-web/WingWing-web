/**
 * 여름 — 바닷가. 하늘·수평선·바다, 맨 아래 모래사장으로 파도가 밀려왔다 빠진다. 해는 오른쪽 위.
 * 놀이: 물수제비. 누르면 그 자리에서 납작한 돌이 날아가 가까운 화면 가장자리 쪽 바다를 옆으로 통통 튀고 가라앉는다.
 *       (가운데 개념 박스에 가리지 않게 옆 패널 쪽으로 — 사용자 2026-11-26) 물결·물보라는 박스 위에도 보이게 앞에 그린다.
 *       물 위로 마우스를 훑으면 잔물결이 인다.
 */
import { type Bit, type SceneMaker, type World, burstBits, clamp, drawBits, glow, rnd, sprite, stepBits } from './engine';

type Cloud = { x: number; y: number; s: number; vx: number; a: number };
type Ripple = { x: number; y: number; age: number; r: number };
/** 물수제비 돌: 튀는 자리(pts)를 미리 정해 두고 그 사이를 포물선으로 난다 */
type Stone = { pts: [number, number][]; seg: number; k: number; spin: number };

export const summer: SceneMaker = (w0) => {
  const clouds: Cloud[] = [], ripples: Ripple[] = [], stones: Stone[] = [], bits: Bit[] = [];
  let glints: { x: number; y: number; ph: number }[] = [];
  let boat = { x: 0, dir: 1 };
  let lastRipple = 0;

  /** 수평선·물가 높이 */
  const hz = (w: World) => w.H * (w.narrow ? 0.66 : 0.66);
  const shore = (w: World) => w.H * (w.narrow ? 0.82 : 0.86);
  /** 0(수평선) ~ 1(물가): 가까울수록 크게 */
  const depth = (w: World, y: number) => clamp((y - hz(w)) / (shore(w) - hz(w)), 0, 1);
  /** 파도가 모래 위로 올라온 높이 (밀려왔다 빠진다) */
  const wash = (w: World, x: number) => shore(w) + 6 + (Math.sin(w.t * 0.55) * 0.5 + 0.5) * 26 + Math.sin(x * 0.012 + w.t * 0.8) * 5 + Math.sin(x * 0.031 - w.t * 0.6) * 3;

  const resize = (w: World) => {
    clouds.length = 0;
    for (let i = 0; i < (w.narrow ? 2 : 4); i++) clouds.push({ x: rnd(0, w.W), y: rnd(w.H * 0.08, w.H * 0.35), s: rnd(90, 170) * (w.narrow ? 0.7 : 1), vx: rnd(5, 12), a: rnd(0.6, 0.9) });
    glints = Array.from({ length: Math.round(22 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, 1), ph: rnd(0, 6) }));
    boat = { x: rnd(w.W * 0.2, w.W * 0.6), dir: Math.random() < 0.5 ? -1 : 1 };
  };
  resize(w0);

  const ripple = (x: number, y: number, r: number) => { ripples.push({ x, y, age: 0, r }); if (ripples.length > 30) ripples.shift(); };

  return {
    resize,
    step(w, dt) {
      const m = w.mouse;
      for (const c of clouds) { c.x += c.vx * dt; if (c.x - c.s > w.W) { c.x = -c.s; c.y = rnd(w.H * 0.08, w.H * 0.35); } }
      boat.x += boat.dir * 6 * dt;
      if (boat.x < -40 || boat.x > w.W + 40) boat.dir *= -1;
      for (const r of ripples) r.age += dt;
      while (ripples[0] && ripples[0].age > 2.2) ripples.shift();
      // 물 위를 훑으면 잔물결
      lastRipple += dt;
      if (m.on && m.y > hz(w) && m.y < shore(w) && Math.hypot(m.vx, m.vy) > 80 && lastRipple > 0.12) { lastRipple = 0; ripple(m.x, m.y, 0.6); }
      for (let i = stones.length - 1; i >= 0; i--) {
        const s = stones[i]!;
        s.k += dt * (s.seg === 0 ? 2.4 : 2.8 + s.seg * 0.6);
        if (s.k < 1) continue;
        s.k = 0; s.seg++;
        const p = s.pts[s.seg];
        if (!p) { stones.splice(i, 1); continue; }
        const d = depth(w, p[1]);
        ripple(p[0], p[1], 0.4 + d);
        burstBits(bits, p[0], p[1], Math.round(4 + d * 6), { speed: [20, 60 * (0.4 + d)], up: 40 * (0.4 + d), sizes: [0.8, 1.8 * (0.5 + d)], colors: ['#ffffff', '#d6f0ff'], grav: 220, life: 0.5 });
        if (s.seg === s.pts.length - 1) stones.splice(i, 1);
      }
      stepBits(bits, dt);
    },
    back(g, w) {
      const { W, H, t } = w;
      const y0 = hz(w), ys = shore(w);
      // 해 — 오른쪽 위 (가운데 개념 박스에 가리지 않게)
      const sx = W * (w.narrow ? 0.8 : 0.9), sy = H * (w.narrow ? 0.12 : 0.14);
      glow(g, sx, sy, w.narrow ? 140 : 240, 'rgb(255 236 150 / 0.6)');
      sprite(g, w.img('summer-sun'), sx, sy, (w.narrow ? 70 : 120) + Math.sin(t * 0.7) * 4, t * 0.05, 0.95);
      for (const c of clouds) sprite(g, w.img('summer-cloud'), c.x, c.y, c.s, 0, c.a);
      // 바다 — 옆 패널 글씨가 위에 얹혀도 읽히게 옅게 (사용자 2026-11-26: 패널 투명 0%)
      const sea = g.createLinearGradient(0, y0, 0, ys);
      sea.addColorStop(0, 'rgb(110 175 235 / 0.55)'); sea.addColorStop(1, 'rgb(140 215 240 / 0.6)');
      g.fillStyle = sea; g.fillRect(0, y0, W, ys - y0 + 30);
      // 해가 바다에 비친 반짝 길
      g.save(); g.globalCompositeOperation = 'lighter';
      const path = g.createLinearGradient(sx - 60, 0, sx + 60, 0);
      path.addColorStop(0, 'rgb(255 240 180 / 0)'); path.addColorStop(0.5, 'rgb(255 240 180 / 0.22)'); path.addColorStop(1, 'rgb(255 240 180 / 0)');
      g.fillStyle = path; g.fillRect(sx - 60, y0, 120, ys - y0);
      g.restore();
      // 멀리서 밀려오는 물결 줄 (가까울수록 간격·굵기가 커진다)
      g.strokeStyle = 'rgb(255 255 255 / 0.5)'; g.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const f = (k / 7 + t * 0.035) % 1, y = y0 + (ys - y0) * f * f;
        g.globalAlpha = 0.15 + f * 0.5; g.lineWidth = 0.6 + f * 2;
        g.beginPath();
        for (let x = 0; x <= W; x += 24) { const yy = y + Math.sin(x * (0.02 - f * 0.012) + t + k) * (1 + f * 3); if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
        g.stroke();
      }
      g.globalAlpha = 1;
      for (const gl of glints) {
        const y = y0 + (ys - y0) * gl.y * gl.y, a = Math.max(0, Math.sin(t * 1.8 + gl.ph)) ** 3;
        sprite(g, w.img('summer-glint'), gl.x, y, 6 + 10 * depth(w, y), 0, a * 0.8);
      }
      // 수평선 위 작은 돛단배
      const bx = boat.x, by = y0 - 1 + Math.sin(t * 1.2) * 0.8;
      g.fillStyle = 'rgb(255 255 255 / 0.95)'; g.beginPath(); g.moveTo(bx, by - 16); g.lineTo(bx + 9 * boat.dir, by - 3); g.lineTo(bx, by - 3); g.closePath(); g.fill();
      g.fillStyle = 'rgb(200 80 60 / 0.9)'; g.beginPath(); g.moveTo(bx - 8, by - 3); g.lineTo(bx + 8, by - 3); g.lineTo(bx + 5, by); g.lineTo(bx - 5, by); g.closePath(); g.fill();
      // 모래사장
      const sand = g.createLinearGradient(0, ys, 0, H);
      sand.addColorStop(0, 'rgb(246 229 186 / 0.9)'); sand.addColorStop(1, 'rgb(238 214 160 / 0.9)');
      g.fillStyle = sand; g.fillRect(0, ys, W, H - ys);
      // 밀려온 물 (젖은 모래 → 얇은 물 → 거품 끝)
      g.fillStyle = 'rgb(200 170 110 / 0.35)'; g.beginPath(); g.moveTo(0, ys);
      for (let x = 0; x <= W + 16; x += 16) g.lineTo(x, wash(w, x) + 10);
      g.lineTo(W, ys); g.closePath(); g.fill();
      g.fillStyle = 'rgb(160 220 240 / 0.7)'; g.beginPath(); g.moveTo(0, ys - 2);
      for (let x = 0; x <= W + 16; x += 16) g.lineTo(x, wash(w, x));
      g.lineTo(W, ys - 2); g.closePath(); g.fill();
      g.strokeStyle = 'rgb(255 255 255 / 0.95)'; g.lineWidth = 2.5;
      g.beginPath();
      for (let x = 0; x <= W + 16; x += 16) { const y = wash(w, x); if (x) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      g.globalAlpha = 1;
    },
    front(g, w) {
      // 물수제비 물결 — 원근으로 납작한 타원
      for (const r of ripples) {
        const f = r.age / 2.2, d = depth(w, r.y), R = (8 + 46 * f) * (0.3 + d) * r.r;
        g.globalAlpha = (1 - f) * 0.7; g.strokeStyle = '#ffffff'; g.lineWidth = 1 + d;
        g.beginPath(); g.ellipse(r.x, r.y, R, R * (0.18 + d * 0.12), 0, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
      for (const s of stones) {
        const a = s.pts[s.seg], b = s.pts[s.seg + 1];
        if (!a || !b) continue;
        const x = a[0] + (b[0] - a[0]) * s.k, yLine = a[1] + (b[1] - a[1]) * s.k;
        const d = depth(w, yLine), hop = s.seg === 0 ? 70 : (34 * (0.3 + d)) / (s.seg * 0.6 + 0.6);
        const y = yLine - Math.sin(s.k * Math.PI) * hop, sz = 4 + 5 * d;
        g.save(); g.translate(x, y); g.rotate(s.spin + s.k * 6);
        g.fillStyle = '#7d8a94'; g.beginPath(); g.ellipse(0, 0, sz, sz * 0.55, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgb(255 255 255 / 0.35)'; g.beginPath(); g.ellipse(-sz * 0.3, -sz * 0.15, sz * 0.4, sz * 0.18, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      drawBits(g, bits, w);
    },
    tap(w, x, y) {
      // 누른 자리에서 던져, 가까운 가장자리 쪽 바다 위를 옆으로 튄다 (튈수록 간격이 짧아진다)
      const y0 = hz(w), ys = shore(w);
      const dir = x < w.W / 2 ? -1 : 1;
      const lane = y > y0 + 10 && y < ys - 6 ? y : rnd(y0 + (ys - y0) * 0.35, ys - 14);
      const room = dir < 0 ? x : w.W - x;
      const n = Math.round(rnd(4, 7));
      let gap = Math.max(60, room * 0.42), px = x;
      const pts: [number, number][] = [[x, y]];
      for (let i = 0; i < n; i++) {
        px += dir * gap; gap *= 0.72;
        pts.push([px, lane + rnd(-4, 4) - i * 2]);
      }
      stones.push({ pts, seg: 0, k: 0, spin: rnd(0, 6) });
      if (stones.length > 4) stones.shift();
    },
  };
};
