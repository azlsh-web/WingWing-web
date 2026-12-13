/**
 * 테마 배경 엔진의 공용 부품.
 * 화면 하나 = 풍경 한 장: 뒤 캔버스(패널 뒤, 풍경·바닥에 쌓인 것) · 공중 캔버스(본문 뒤, 늘 날아다니는 것) ·
 * 앞 캔버스(본문 위, 누르기에 대한 반응만) 세 장에 나눠 그린다.
 * 늘 날아다니는 꽃잎 · 낙엽 · 눈송이는 본문 글자 · 선지 버튼을 가리지 않게 본문 뒤로 (2026-12-13).
 * 테마마다 Scene 하나가 모두 그리고, 마우스·누르기에 반응하는 놀이(미니게임)를 맡는다.
 */

export type Mouse = {
  x: number; y: number;
  /** 최근 움직임 속도(px/초) — 휘두르기·쓸기 판정 */
  vx: number; vy: number;
  /** 화면 안에 마우스(또는 누르고 끄는 손가락)가 있나 */
  on: boolean;
};

export type World = {
  W: number; H: number;
  /** 초 단위 시각 */
  t: number;
  mouse: Mouse;
  /** 화면 크기에 따른 개수 배율 (폰은 적게) */
  dense: number;
  /** 폰처럼 좁은 화면 */
  narrow: boolean;
  img: (name: string) => HTMLImageElement | undefined;
};

export type Scene = {
  step: (w: World, dt: number) => void;
  /** 패널 뒤 — 풍경 */
  back: (g: CanvasRenderingContext2D, w: World) => void;
  /** 본문 뒤 — 늘 날아다니는 것 (꽃잎 · 낙엽 · 눈송이). 글자 · 버튼 위로 올라오지 않는다 */
  air?: (g: CanvasRenderingContext2D, w: World) => void;
  /** 본문 위 — 누르기 · 끌기에 대한 짧은 반응만 (반짝임 · 눈덩이 · 물수제비) */
  front: (g: CanvasRenderingContext2D, w: World) => void;
  /** 빈 곳을 눌렀을 때 */
  tap?: (w: World, x: number, y: number) => void;
  /** 빈 곳을 꾹 눌렀을 때 (0.6초) */
  hold?: (w: World, x: number, y: number) => void;
  /** 누르기 시작 (누르는 동안 무언가 키울 때) */
  press?: (w: World, x: number, y: number) => void;
  /** 손을 뗌 — cancel: 끌어서 글자를 고른 것 등 놀이가 아니었음 */
  release?: (w: World, x: number, y: number, cancel: boolean) => void;
  /** 누른 채 끄는 중 — 새총 당기기처럼 (본문 글자 위는 0.15초 뒤부터). 있으면 그동안 글자 고르기를 막는다 */
  drag?: (w: World, x: number, y: number) => void;
  resize?: (w: World) => void;
};

export type SceneMaker = (w: World) => Scene;

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)] as T;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
export const speed = (m: Mouse) => Math.hypot(m.vx, m.vy);

/** 그림 한 장을 가운데 기준으로. sx로 좌우를 눌러 뒤집히는(팔랑이는) 느낌 */
export function sprite(g: CanvasRenderingContext2D, im: HTMLImageElement | undefined, x: number, y: number, size: number, rot = 0, alpha = 1, sx = 1) {
  if (!im || alpha <= 0.01) return;
  g.save();
  g.globalAlpha = clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.scale(sx, 1);
  const r = im.naturalHeight / (im.naturalWidth || 1);
  g.drawImage(im, -size / 2, (-size * r) / 2, size, size * r);
  g.restore();
}

/** 같은 색의 투명 — 'transparent'(투명한 검정)로 흐리면 가장자리가 잿빛이 된다 */
export function clear(color: string): string {
  if (color.startsWith('#') && color.length === 7) return `${color}00`;
  const m = /^rgb\(([^/)]+)(?:\/[^)]*)?\)$/.exec(color.trim());
  return m ? `rgb(${m[1]!.trim()} / 0)` : 'transparent';
}

export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0) return;
  g.save();
  g.globalAlpha = clamp(alpha, 0, 1);
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color);
  gr.addColorStop(1, clear(color));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

export function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  g.globalAlpha = clamp(alpha, 0, 1);
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}

/** 터지는 조각 — 모든 테마가 같이 쓴다 */
export type Bit = {
  x: number; y: number; vx: number; vy: number;
  size: number; rot: number; vr: number;
  age: number; life: number;
  grav: number; drag: number;
  img?: string; color?: string;
  /** 'ring'이면 퍼지는 동그라미 */
  ring?: boolean;
};

export function burstBits(out: Bit[], x: number, y: number, n: number, o: Partial<Bit> & { speed?: [number, number]; sizes?: [number, number]; imgs?: string[]; colors?: string[]; up?: number }) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), s = rnd(...(o.speed ?? [60, 180]));
    out.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up ?? 0), size: rnd(...(o.sizes ?? [2, 5])), rot: rnd(0, 6), vr: rnd(-5, 5),
      age: 0, life: o.life ?? rnd(0.7, 1.4), grav: o.grav ?? 120, drag: o.drag ?? 1.6,
      img: o.imgs ? pick(o.imgs) : undefined, color: o.colors ? pick(o.colors) : o.color,
    });
  }
}

export function ring(out: Bit[], x: number, y: number, size: number, color: string, life = 0.9) {
  out.push({ x, y, vx: 0, vy: 0, size, rot: 0, vr: 0, age: 0, life, grav: 0, drag: 0, color, ring: true });
}

export function stepBits(bits: Bit[], dt: number) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    if (!b) continue;
    b.age += dt;
    if (b.age > b.life) { bits.splice(i, 1); continue; }
    const k = Math.exp(-b.drag * dt);
    b.vx *= k; b.vy = b.vy * k + b.grav * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
  }
}

export function drawBits(g: CanvasRenderingContext2D, bits: Bit[], w: World) {
  for (const b of bits) {
    const f = 1 - b.age / b.life;
    if (b.ring) {
      g.globalAlpha = f * 0.7;
      g.strokeStyle = b.color ?? '#fff';
      g.lineWidth = 2 * f + 0.5;
      g.beginPath(); g.arc(b.x, b.y, b.size * (0.2 + (1 - f) * 1.2), 0, Math.PI * 2); g.stroke();
    } else if (b.img) sprite(g, w.img(b.img), b.x, b.y, b.size, b.rot, f);
    else dot(g, b.x, b.y, b.size * (0.5 + f * 0.5), b.color ?? '#fff', f);
  }
  g.globalAlpha = 1;
}

/** 마우스가 휘두른 만큼 주변을 민다 (바람·쓸기). 가까울수록 세게 */
export function mousePush(m: Mouse, x: number, y: number, r: number, k = 1): [number, number] {
  if (!m.on) return [0, 0];
  const d = dist(x, y, m.x, m.y);
  if (d > r) return [0, 0];
  const f = (1 - d / r) * k;
  return [m.vx * f, m.vy * f];
}
