/**
 * 살아 움직이는 테마 (사용자 2026-11-26: "모든 테마가 라이브, 인터랙티브도").
 * 화면 위에 투명한 캔버스 한 장을 깔고(클릭은 지나감) 테마마다 작은 그림을 띄운다.
 * - 봄 꽃잎·반짝이 / 여름 햇살·물방울·구름 / 가을 낙엽 / 겨울 눈·서리·금별 / 밤하늘 별·별똥별 / 다크·라이트·종이는 은은한 먼지·빛
 * - 마우스를 가까이 대면 살짝 비켜 가고, 빈 곳을 누르면 그 자리에서 터진다(버튼·글자 위는 안 터짐).
 * - 공부에 방해되지 않게: 적게·작게·반투명. 기기의 '움직임 줄이기'·⚙️ 배경 움직임 OFF·탭이 숨으면 멈춘다.
 * 그림은 public/themes/*.svg (Codex가 그림).
 */
import { useEffect, useRef } from 'react';
import { useTheme, useThemeMotion, type ThemeId } from './themes';
import './ThemeLive.css';

type Kind = 'fall' | 'rise' | 'twinkle' | 'drift' | 'shoot' | 'burst';
type P = {
  x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number;
  size: number; alpha: number; life: number; age: number; sprite: number; kind: Kind; phase: number;
  /** 어느 ambient 묶음에서 나왔나 (사라지면 같은 묶음으로 다시) — 터짐·별똥별은 -1 */
  amb: number;
};
type Spec = {
  sprites: string[];
  /** 계속 떠 있는 것 */
  ambient: { kind: Kind; count: number; size: [number, number]; alpha: [number, number]; sprites?: number[] }[];
  /** 누르면 터지는 것 */
  burst: { count: number; size: [number, number]; sprites?: number[]; dot?: string };
  /** 구석에 가만히 있는 장식 — 맨 위 모서리는 🏠·⚙️가 있어서 아래 모서리에, 화면 밖으로 조금 걸쳐서 */
  corners?: { sprite: number; at: 'bl' | 'br'; size: number; alpha: number; flip?: boolean }[];
  /** 그림 없이 점으로 그릴 때 색 */
  dot?: string;
  /** 가끔 별똥별 */
  shooting?: number;
};

const S = (n: string) => `/themes/${n}.svg`;
const SPECS: Record<ThemeId, Spec> = {
  dark: { sprites: [], dot: 'rgb(255 255 255 / 0.5)', ambient: [{ kind: 'drift', count: 22, size: [1, 2.4], alpha: [0.15, 0.4] }], burst: { count: 14, size: [1.5, 3], dot: 'rgb(255 255 255 / 0.8)' } },
  light: { sprites: [], dot: 'rgb(37 99 235 / 0.35)', ambient: [{ kind: 'rise', count: 14, size: [3, 9], alpha: [0.06, 0.16] }], burst: { count: 14, size: [2, 5], dot: 'rgb(23 23 23 / 0.5)' } },
  paper: { sprites: [], dot: 'rgb(164 80 31 / 0.4)', ambient: [{ kind: 'drift', count: 20, size: [1, 2.2], alpha: [0.15, 0.35] }], burst: { count: 16, size: [1.5, 3.5], dot: 'rgb(164 80 31 / 0.6)' } },
  spring: {
    sprites: [S('spring-petal'), S('spring-blossom'), S('spring-forsythia'), S('spring-sparkle')],
    ambient: [
      { kind: 'fall', count: 14, size: [12, 20], alpha: [0.55, 0.85], sprites: [0, 0, 0, 1, 2] },
      { kind: 'twinkle', count: 10, size: [10, 18], alpha: [0.5, 0.9], sprites: [3] },
    ],
    burst: { count: 16, size: [10, 18], sprites: [0, 0, 1, 3, 3] },
  },
  summer: {
    sprites: [S('summer-sun'), S('summer-cloud'), S('summer-glint'), S('summer-bubble')],
    ambient: [
      { kind: 'rise', count: 10, size: [10, 22], alpha: [0.4, 0.7], sprites: [3] },
      { kind: 'twinkle', count: 8, size: [10, 18], alpha: [0.5, 0.9], sprites: [2] },
      { kind: 'drift', count: 3, size: [60, 100], alpha: [0.18, 0.28], sprites: [1] },
    ],
    burst: { count: 14, size: [10, 20], sprites: [3, 3, 2] },
    corners: [{ sprite: 0, at: 'bl', size: 190, alpha: 0.75 }],
  },
  autumn: {
    sprites: [S('autumn-maple-red'), S('autumn-maple-orange'), S('autumn-ginkgo'), S('autumn-leaf-brown')],
    ambient: [{ kind: 'fall', count: 16, size: [14, 24], alpha: [0.6, 0.9] }],
    burst: { count: 14, size: [14, 24] },
  },
  winter: {
    sprites: [S('winter-snowflake-1'), S('winter-snowflake-2'), S('winter-frost'), S('winter-holly'), S('winter-ornament'), S('winter-star')],
    ambient: [
      { kind: 'fall', count: 26, size: [8, 18], alpha: [0.6, 0.95], sprites: [0, 1] },
      { kind: 'twinkle', count: 4, size: [12, 18], alpha: [0.6, 0.95], sprites: [5] },
    ],
    burst: { count: 16, size: [10, 18], sprites: [0, 1, 1, 5, 4] },
    corners: [{ sprite: 2, at: 'bl', size: 190, alpha: 0.6, flip: true }, { sprite: 2, at: 'br', size: 190, alpha: 0.6, flip: true }],
  },
  night: {
    sprites: [S('night-star'), S('night-moon'), S('night-shooting')],
    dot: 'rgb(255 255 255 / 0.8)',
    ambient: [
      { kind: 'twinkle', count: 26, size: [6, 14], alpha: [0.4, 0.95], sprites: [0] },
      { kind: 'twinkle', count: 30, size: [1, 2], alpha: [0.3, 0.8], sprites: [] },
    ],
    burst: { count: 14, size: [8, 14], sprites: [0] },
    corners: [{ sprite: 1, at: 'bl', size: 130, alpha: 0.85 }],
    shooting: 0.0025,
  },
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = (xs: readonly number[]): number => xs[Math.floor(Math.random() * xs.length)] ?? -1;
/** 누르면 안 터지는 곳: 버튼·입력·글자(본문·문제)·대화상자 */
const BLOCK = 'button, a, input, textarea, select, label, [contenteditable], [role="button"], [role="dialog"], p, li, h1, h2, h3, h4, mark, code, pre, img, svg';

export function ThemeLive() {
  const theme = useTheme();
  const motionOn = useThemeMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const spec = SPECS[theme];
    const imgs = spec.sprites.map((src) => { const im = new Image(); im.src = src; return im; });
    let W = 0, H = 0, raf = 0, last = performance.now();
    const mouse = { x: -9999, y: -9999 };
    const parts: P[] = [];
    // 폰은 적게 (작은 화면에 많으면 정신없다)
    const density = () => Math.min(1, Math.max(0.45, (W * H) / (1440 * 900)));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawn = (ai: number, anywhere: boolean): P => {
      const a = spec.ambient[ai] ?? { kind: 'drift' as const, count: 0, size: [1, 2] as [number, number], alpha: [0.2, 0.4] as [number, number] };
      const size = rnd(...a.size);
      const sp = a.sprites ?? spec.sprites.map((_, i) => i);
      const p: P = {
        x: rnd(0, W), y: anywhere || a.kind === 'drift' ? rnd(0, H) : -size, vx: 0, vy: 0, r: size / 2, rot: rnd(0, Math.PI * 2), vr: rnd(-0.6, 0.6),
        size, alpha: rnd(...a.alpha), life: Infinity, age: 0, sprite: sp.length ? pick(sp) : -1, kind: a.kind, phase: rnd(0, Math.PI * 2), amb: ai,
      };
      if (a.kind === 'fall') { p.vy = rnd(18, 42); p.vx = rnd(-10, 10); }
      if (a.kind === 'rise') { p.vy = -rnd(8, 22); p.vx = rnd(-4, 4); if (!anywhere) p.y = H + size; }
      if (a.kind === 'drift') { p.vx = rnd(4, 12) * (Math.random() < 0.5 ? -1 : 1); p.vy = rnd(-3, 3); if (size > 40) p.y = rnd(10, H * 0.3); }
      if (a.kind === 'twinkle') { p.vr = rnd(-0.2, 0.2); p.life = rnd(4, 9); p.age = anywhere ? rnd(0, p.life) : 0; }
      return p;
    };

    const fill = () => {
      parts.length = 0;
      const d = density();
      spec.ambient.forEach((a, ai) => { for (let i = 0; i < Math.round(a.count * d); i++) parts.push(spawn(ai, true)); });
    };

    const burst = (x: number, y: number) => {
      const b = spec.burst;
      const sp = b.sprites ?? spec.sprites.map((_, i) => i);
      for (let i = 0; i < b.count; i++) {
        const ang = rnd(0, Math.PI * 2), speed = rnd(60, 190), size = rnd(...b.size);
        parts.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: size / 2, rot: rnd(0, 6), vr: rnd(-4, 4), size,
          alpha: 1, life: rnd(0.9, 1.6), age: 0, sprite: sp.length ? pick(sp) : -1, kind: 'burst', phase: 0, amb: -1 });
      }
      if (theme === 'night') shoot(x, y);
    };

    const shoot = (x?: number, y?: number) => {
      const sx = x ?? rnd(W * 0.1, W * 0.8), sy = y ?? rnd(0, H * 0.35);
      parts.push({ x: sx, y: sy, vx: rnd(380, 520), vy: rnd(160, 240), r: 0, rot: 0, vr: 0, size: 120, alpha: 1, life: 1.1, age: 0, sprite: 2, kind: 'shoot', phase: 0, amb: -1 });
    };

    const drawOne = (p: P, a: number) => {
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      const im = p.sprite >= 0 ? imgs[p.sprite] : undefined;
      if (im && im.complete && im.naturalWidth) {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.kind === 'shoot') { ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.drawImage(im, -p.size, -p.size * 0.2, p.size, p.size * 0.4); }
        else { ctx.rotate(p.rot); ctx.drawImage(im, -p.size / 2, -p.size / 2, p.size, p.size); }
        ctx.restore();
      } else {
        ctx.fillStyle = (p.kind === 'burst' ? spec.burst.dot : undefined) ?? spec.dot ?? 'rgb(255 255 255 / 0.6)';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.6, p.kind === 'burst' || p.sprite < 0 ? p.size / 2 : p.size / 4), 0, Math.PI * 2); ctx.fill();
      }
    };

    const drawCorners = () => {
      for (const c of spec.corners ?? []) {
        const im = imgs[c.sprite];
        if (!im || !im.complete || !im.naturalWidth) continue;
        ctx.globalAlpha = c.alpha;
        ctx.save();
        // 서리는 모서리에서 자라나게 뒤집고, 해·달은 살짝 숨 쉬듯
        ctx.translate(c.at === 'br' ? W : 0, H);
        ctx.scale(c.at === 'br' ? -1 : 1, c.flip ? -1 : 1);
        const z = c.size * (1 + Math.sin(performance.now() / 1400) * 0.03);
        if (c.flip) ctx.drawImage(im, 0, 0, z, z); else ctx.drawImage(im, -z * 0.3, -z * 0.7, z, z);
        ctx.restore();
      }
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, W, H);
      drawCorners();
      const t = now / 1000;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        if (!p) continue;
        p.age += dt;
        // 마우스 가까이 오면 비켜 간다
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 90 * 90 && p.kind !== 'shoot') { const f = (1 - Math.sqrt(d2) / 90) * 260 * dt; const d = Math.sqrt(d2) || 1; p.x += (dx / d) * f; p.y += (dy / d) * f; }
        if (p.kind === 'fall') { p.x += (p.vx + Math.sin(t * 1.3 + p.phase) * 18) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
        else if (p.kind === 'rise') { p.x += (p.vx + Math.sin(t + p.phase) * 6) * dt; p.y += p.vy * dt; }
        else if (p.kind === 'drift') { p.x += p.vx * dt; p.y += (p.vy + Math.sin(t * 0.5 + p.phase) * 3) * dt; }
        else if (p.kind === 'burst') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.vy * 0.94 + 40 * dt; p.rot += p.vr * dt; }
        else if (p.kind === 'shoot') { p.x += p.vx * dt; p.y += p.vy * dt; }
        let a = p.alpha;
        if (p.kind === 'twinkle') a *= Math.sin((p.age / p.life) * Math.PI) * (0.75 + 0.25 * Math.sin(t * 5 + p.phase));
        if (p.kind === 'burst' || p.kind === 'shoot') a *= 1 - p.age / p.life;
        drawOne(p, a);
        const gone = p.age > p.life || p.y > H + 60 || p.y < -120 || p.x < -140 || p.x > W + 140;
        if (gone) {
          if (p.amb >= 0) {
            const np = spawn(p.amb, p.kind === 'twinkle');
            if (p.kind === 'drift') { np.x = np.vx > 0 ? -np.size : W + np.size; }
            parts[i] = np;
          } else parts.splice(i, 1);
        }
      }
      if (spec.shooting && Math.random() < spec.shooting) shoot();
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(step);
    };

    const running = () => motionOn && !reduce.matches && !document.hidden;
    const start = () => { cancelAnimationFrame(raf); if (!running()) { ctx.clearRect(0, 0, W, H); return; } last = performance.now(); raf = requestAnimationFrame(step); };
    const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; } };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; };
    const onDown = (e: PointerEvent) => {
      if (!running() || e.button !== 0) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(BLOCK)) return;
      burst(e.clientX, e.clientY);
    };
    const onResize = () => { resize(); fill(); };

    resize(); fill(); start();
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('visibilitychange', start);
    reduce.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      document.removeEventListener('visibilitychange', start);
      reduce.removeEventListener('change', start);
    };
  }, [theme, motionOn]);

  return <canvas ref={ref} className="theme-live" aria-hidden />;
}
