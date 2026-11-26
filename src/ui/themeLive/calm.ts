/**
 * 차분한 세 테마 — 공부 화면 본래 느낌을 해치지 않게 은은하게. 원이 퍼지는 효과는 쓰지 않는다(사용자: 대놓고 원이라 어색).
 * - 다크: 화면 전체에 느릿한 빛 덩어리, 반딧불이 마우스 곁을 천천히 맴돈다. 누르면 그 자리로 반딧불이 모여들어 은은히 밝아진다.
 * - 라이트: 커다란 빛 방울(보케)이 떠다니고, 마우스 뒤로 망토처럼 긴 빛 리본이 따라온다. 누르면 그 자리에 빛이 부드럽게 번졌다 사라진다.
 * - 종이: 왼쪽 위 창에서 햇살이 비스듬히 들고 먼지가 떠다닌다. 누르면 종이비행기가 접혀 날아간다.
 */
import { type SceneMaker, type World, clamp, dist, dot, glow, mousePush, rnd } from './engine';

type Mote = { x: number; y: number; vx: number; vy: number; r: number; ph: number; c: string };
type Bloom = { x: number; y: number; age: number };

/** 화면 전체에 퍼진 느릿한 빛 덩어리 — 그라데이션이 화면 하나로 느껴지게 */
const blobs = (g: CanvasRenderingContext2D, w: World, cols: string[], a: number) => {
  const { W, H, t } = w, R = Math.max(W, H) * 0.55;
  cols.forEach((c, i) => {
    const x = W * (0.5 + 0.42 * Math.sin(t * 0.05 + i * 2.1)), y = H * (0.5 + 0.4 * Math.cos(t * 0.04 + i * 1.7));
    glow(g, x, y, R, c, a);
  });
};

/** 떠다니기 — 마우스는 아주 살짝만 민다 (와르르 흩어지지 않게) */
const drift = (w: World, m: Mote, dt: number, k = 1) => {
  const [px, py] = mousePush(w.mouse, m.x, m.y, 120, 0.12 * k);
  m.vx += (clamp(px, -60, 60) - m.vx) * dt * 0.8; m.vy += (clamp(py, -60, 60) - m.vy) * dt * 0.8;
  m.x += (m.vx + Math.sin(w.t * 0.4 + m.ph) * 6) * dt; m.y += (m.vy + Math.cos(w.t * 0.3 + m.ph) * 5) * dt;
  if (m.x < -20) m.x = w.W + 20; if (m.x > w.W + 20) m.x = -20;
  if (m.y < -20) m.y = w.H + 20; if (m.y > w.H + 20) m.y = -20;
};

/** 0→1→0 으로 부드럽게 (번졌다 사라지는 빛) */
const swell = (f: number) => Math.sin(Math.PI * clamp(f, 0, 1)) ** 2;

export const dark: SceneMaker = (w0) => {
  let flies: Mote[] = [], motes: Mote[] = [];
  let call: Bloom | null = null;
  const resize = (w: World) => {
    flies = Array.from({ length: Math.round(16 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(1.6, 2.6), ph: rnd(0, 6), c: '#fff6c8' }));
    motes = Array.from({ length: Math.round(40 * w.dense) }, () => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(0.5, 1.3), ph: rnd(0, 6), c: '#ffffff' }));
  };
  resize(w0);
  return {
    resize,
    step(w, dt) {
      const m = w.mouse;
      if (call) { call.age += dt; if (call.age > 4) call = null; }
      for (const f of flies) {
        // 가고 싶은 곳: 부른 자리 > 마우스 곁 > 제자리에서 맴돌기
        const tx = call ? call.x : m.on ? m.x : null, ty = call ? call.y : m.on ? m.y : null;
        if (tx !== null && ty !== null) {
          const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy) || 1;
          const want = (call ? 18 : 60) + (f.ph % 1) * (call ? 40 : 80);
          if (d < (call ? 520 : 300)) {
            const pull = clamp((d - want) * 0.35, -40, 40), orbit = 22;
            f.vx += ((dx / d) * pull - (dy / d) * orbit - f.vx) * dt * 0.7;
            f.vy += ((dy / d) * pull + (dx / d) * orbit - f.vy) * dt * 0.7;
          }
        }
        f.vx *= Math.exp(-0.4 * dt); f.vy *= Math.exp(-0.4 * dt);
        f.x += (f.vx + Math.sin(w.t * 0.5 + f.ph * 3) * 10) * dt; f.y += (f.vy + Math.cos(w.t * 0.45 + f.ph * 2) * 9) * dt;
        f.x = clamp(f.x, -10, w.W + 10); f.y = clamp(f.y, -10, w.H + 10);
      }
      for (const mo of motes) drift(w, mo, dt);
    },
    back(g, w) {
      blobs(g, w, ['rgb(70 90 160 / 0.5)', 'rgb(110 70 150 / 0.4)', 'rgb(40 110 120 / 0.4)'], 0.35);
      for (const mo of motes) dot(g, mo.x, mo.y, mo.r, mo.c, 0.15 + 0.2 * Math.sin(w.t + mo.ph));
      if (call) glow(g, call.x, call.y, 160, 'rgb(255 236 160 / 0.35)', swell(call.age / 4));
    },
    front(g, w) {
      for (const f of flies) {
        // 부른 자리 가까이 모인 반딧불은 더 밝게
        const near = call ? clamp(1 - dist(f.x, f.y, call.x, call.y) / 160, 0, 1) * swell(call.age / 4) : 0;
        const a = clamp(0.4 + 0.5 * Math.max(0, Math.sin(w.t * 2 + f.ph * 5)) + near * 0.5, 0, 1);
        glow(g, f.x, f.y, 14 + near * 10, 'rgb(255 240 150 / 0.6)', a * 0.7);
        dot(g, f.x, f.y, f.r, f.c, a);
      }
    },
    tap(_w, x, y) { call = { x, y, age: 0 }; },
  };
};

export const light: SceneMaker = (w0) => {
  let bokeh: Mote[] = [];
  const blooms: Bloom[] = [];
  /** 망토 리본: 마우스가 지나간 자리 (최근 것이 앞) */
  const trail: { x: number; y: number; age: number }[] = [];
  const COLS = ['rgb(120 160 255 / 0.5)', 'rgb(180 150 255 / 0.45)', 'rgb(120 220 210 / 0.45)', 'rgb(255 190 150 / 0.4)'];
  const LIFE = 0.9;
  const resize = (w: World) => { bokeh = Array.from({ length: Math.round(10 * w.dense) + 3 }, (_, i) => ({ x: rnd(0, w.W), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(40, 110), ph: rnd(0, 6), c: COLS[i % COLS.length]! })); };
  resize(w0);
  return {
    resize,
    step(w, dt) {
      for (const b of bokeh) drift(w, b, dt, 0.6);
      const m = w.mouse;
      for (const p of trail) p.age += dt;
      while (trail.length && trail[trail.length - 1]!.age > LIFE) trail.pop();
      if (m.on) {
        const h = trail[0];
        if (!h || dist(h.x, h.y, m.x, m.y) > 3) trail.unshift({ x: m.x, y: m.y, age: 0 });
      }
      for (const b of blooms) b.age += dt;
      while (blooms[0] && blooms[0].age > 2.4) blooms.shift();
    },
    back(g, w) {
      blobs(g, w, ['rgb(200 215 255 / 0.9)', 'rgb(230 210 255 / 0.8)', 'rgb(205 240 235 / 0.8)'], 0.5);
      for (const b of bokeh) glow(g, b.x, b.y, b.r, b.c, 0.35 + 0.1 * Math.sin(w.t * 0.8 + b.ph));
    },
    front(g) {
      // 빛 번짐: 크기가 커지며 밝아졌다 사라진다 (테두리 없는 부드러운 빛)
      for (const b of blooms) {
        const f = b.age / 2.4;
        glow(g, b.x, b.y, 60 + 120 * Math.sqrt(f), 'rgb(140 170 255 / 0.5)', swell(f) * 0.8);
      }
      // 망토: 앞은 넓고 꼬리로 갈수록 가늘고 옅게
      if (trail.length > 2) {
        const left: [number, number][] = [], right: [number, number][] = [];
        for (let i = 0; i < trail.length; i++) {
          const p = trail[i]!, q = trail[Math.min(trail.length - 1, i + 1)]!, o = trail[Math.max(0, i - 1)]!;
          let nx = -(q.y - o.y), ny = q.x - o.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
          const f = 1 - p.age / LIFE, wd = 14 * f * f * Math.min(1, i / 4 + 0.25);
          left.push([p.x + nx * wd, p.y + ny * wd]); right.push([p.x - nx * wd, p.y - ny * wd]);
        }
        const head = trail[0]!, tail = trail[trail.length - 1]!;
        const gr = g.createLinearGradient(head.x, head.y, tail.x, tail.y);
        gr.addColorStop(0, 'rgb(90 130 255 / 0.32)'); gr.addColorStop(0.5, 'rgb(170 140 255 / 0.18)'); gr.addColorStop(1, 'rgb(170 140 255 / 0)');
        g.fillStyle = gr;
        g.beginPath();
        left.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i]![0], right[i]![1]);
        g.closePath(); g.fill();
      }
    },
    tap(_w, x, y) {
      blooms.push({ x, y, age: 0 });
      if (blooms.length > 4) blooms.shift();
      for (const b of bokeh) { const d = dist(b.x, b.y, x, y) || 1; if (d < 260) { b.vx += ((b.x - x) / d) * 30; b.vy += ((b.y - y) / d) * 30; } }
    },
  };
};

type Plane = { x: number; y: number; vx: number; vy: number; age: number; s: number; ph: number };

export const paper: SceneMaker = (w0) => {
  let motes: Mote[] = [];
  const planes: Plane[] = [];
  const resize = (w: World) => { motes = Array.from({ length: Math.round(46 * w.dense) }, () => ({ x: rnd(0, w.W * 0.8), y: rnd(0, w.H), vx: 0, vy: 0, r: rnd(0.6, 1.8), ph: rnd(0, 6), c: '#a4501f' })); };
  resize(w0);

  const drawPlane = (g: CanvasRenderingContext2D, p: Plane) => {
    // 접히는 중(처음 0.35초)엔 작게 펼쳐졌다가 제 모양으로
    const fold = clamp(p.age / 0.35, 0, 1), s = p.s * (0.4 + 0.6 * fold);
    const ang = Math.atan2(p.vy, p.vx), bank = Math.sin(p.age * 3 + p.ph) * 0.25;
    g.save();
    g.translate(p.x, p.y); g.rotate(ang); g.scale(1, 1 - Math.abs(bank));
    g.globalAlpha = clamp(Math.min(fold * 2, 1), 0, 1);
    g.shadowColor = 'rgb(90 60 30 / 0.25)'; g.shadowBlur = 8; g.shadowOffsetY = 6;
    // 윗날개
    g.fillStyle = '#fffaf0'; g.strokeStyle = 'rgb(140 90 50 / 0.7)'; g.lineWidth = 1; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, -s * 0.55); g.lineTo(-s * 0.45, 0); g.closePath(); g.fill(); g.stroke();
    g.shadowColor = 'transparent';
    // 아랫날개(그늘)와 접힌 몸통
    g.fillStyle = '#efe4cc';
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, s * 0.45); g.lineTo(-s * 0.45, 0); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.6, s * 0.12); g.lineTo(-s * 0.45, 0); g.closePath(); g.fillStyle = '#e2d3b2'; g.fill();
    g.restore();
  };

  return {
    resize,
    step(w, dt) {
      for (const mo of motes) drift(w, mo, dt, 1.4);
      for (let i = planes.length - 1; i >= 0; i--) {
        const p = planes[i]!;
        p.age += dt;
        if (p.age < 0.35) continue; // 접는 중
        // 활공: 천천히 내려가다 살짝 떠오르기를 되풀이, 마우스 바람에 조금 밀린다
        const [px, py] = mousePush(w.mouse, p.x, p.y, 140, 0.2);
        p.vy += (Math.sin(p.age * 1.6 + p.ph) * 40 + 12 + py * 0.3) * dt;
        p.vx += px * 0.3 * dt;
        const sp = Math.hypot(p.vx, p.vy) || 1, want = 170;
        p.vx += (p.vx / sp) * (want - sp) * dt; p.vy += (p.vy / sp) * (want - sp) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -80 || p.x > w.W + 80 || p.y < -80 || p.y > w.H + 80) planes.splice(i, 1);
      }
    },
    back(g, w) {
      const { W, H, t } = w;
      // 비스듬한 햇살 세 줄기
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const x0 = W * (0.05 + k * 0.14), wd = W * (0.06 + k * 0.02), a = 0.1 + 0.05 * Math.sin(t * 0.4 + k);
        const gr = g.createLinearGradient(x0, 0, x0 + H * 0.6, H);
        gr.addColorStop(0, `rgb(255 236 190 / ${a * 3})`); gr.addColorStop(1, 'rgb(255 236 190 / 0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + wd, 0); g.lineTo(x0 + wd + H * 0.7, H); g.lineTo(x0 + H * 0.7, H); g.closePath(); g.fill();
      }
      g.restore();
      for (const mo of motes) dot(g, mo.x, mo.y, mo.r, mo.c, 0.12 + 0.18 * Math.max(0, Math.sin(t * 0.9 + mo.ph)));
    },
    front(g) { for (const p of planes) drawPlane(g, p); },
    tap(w, x, y) {
      // 화면 가운데 쪽으로, 살짝 위로 던진다
      const dir = x < w.W / 2 ? 1 : -1, a = rnd(-0.5, -0.15);
      planes.push({ x, y, vx: Math.cos(a) * 170 * dir, vy: Math.sin(a) * 170, age: 0, s: rnd(16, 22), ph: rnd(0, 6) });
      if (planes.length > 5) planes.shift();
    },
  };
};
