/**
 * 살아 움직이는 테마 (사용자 2026-11-26: "화면 전체가 하나의 테마, 물체마다 실시간 미니게임처럼").
 * 캔버스 두 장으로 화면 하나를 풍경 한 장처럼 그린다(클릭은 둘 다 지나감).
 * - 뒤: 패널 뒤에 깔리는 풍경(파도·언덕·쌓인 눈·오로라). 양옆 패널은 반투명이라 한 장으로 이어져 보인다.
 * - 앞: 패널 위로 날아다니는 것(꽃잎·낙엽·눈송이·물방울). 적게·작게.
 * 테마마다 놀이는 src/ui/themeLive/*.ts. 마우스 움직임은 어디서나, 누르기는 버튼·글자가 없는 빈 곳에서만 반응한다.
 * 기기의 '움직임 줄이기'·⚙️ 배경 움직임 OFF·탭이 숨으면 멈추고, 풍경은 멈춘 그림 한 장으로 남긴다.
 * 그림은 public/themes/*.svg (Codex가 그림).
 */
import { useEffect, useRef } from 'react';
import { useTheme, useThemeMotion, type ThemeId } from './themes';
import type { SceneMaker, World } from './themeLive/engine';
import { autumn } from './themeLive/autumn';
import { dark, light, paper } from './themeLive/calm';
import { night } from './themeLive/night';
import { spring } from './themeLive/spring';
import { summer } from './themeLive/summer';
import { winter } from './themeLive/winter';
import './ThemeLive.css';

const SCENES: Record<ThemeId, SceneMaker> = { dark, light, paper, spring, summer, autumn, winter, night };

/** 테마별로 미리 불러 둘 그림 */
const SPRITES: Partial<Record<ThemeId, string[]>> = {
  spring: ['spring-petal', 'spring-blossom', 'spring-forsythia', 'spring-sparkle'],
  summer: ['summer-sun', 'summer-cloud', 'summer-glint', 'summer-bubble'],
  autumn: ['autumn-maple-red', 'autumn-maple-orange', 'autumn-ginkgo', 'autumn-leaf-brown'],
  winter: ['winter-snowflake-1', 'winter-snowflake-2', 'winter-frost', 'winter-holly', 'winter-ornament', 'winter-star'],
  night: ['night-star', 'night-moon', 'night-shooting'],
};

/** 누르면 안 되는 곳: 버튼·입력·글자(본문·문제)·대화상자 */
const BLOCK = 'button, a, input, textarea, select, label, [contenteditable], [role="button"], [role="dialog"], dialog, p, li, h1, h2, h3, h4, mark, code, pre, img, svg, table';

export function ThemeLive() {
  const theme = useTheme();
  const motionOn = useThemeMotion();
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const bc = backRef.current, fc = frontRef.current;
    const bg = bc?.getContext('2d'), fg = fc?.getContext('2d');
    if (!bc || !fc || !bg || !fg) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const imgs = new Map<string, HTMLImageElement>();
    for (const n of SPRITES[theme] ?? []) { const im = new Image(); im.src = `/themes/${n}.svg`; imgs.set(n, im); }

    const w: World = {
      W: 0, H: 0, t: performance.now() / 1000, dense: 1, narrow: false,
      mouse: { x: -9999, y: -9999, vx: 0, vy: 0, on: false },
      img: (n) => { const im = imgs.get(n); return im && im.complete && im.naturalWidth ? im : undefined; },
    };
    const sizeTo = (c: HTMLCanvasElement, g: CanvasRenderingContext2D, dpr: number) => {
      c.width = w.W * dpr; c.height = w.H * dpr;
      c.style.width = `${w.W}px`; c.style.height = `${w.H}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const measure = () => {
      w.W = window.innerWidth; w.H = window.innerHeight;
      w.narrow = w.W < 720;
      // 폰은 적게 (작은 화면에 많으면 정신없다)
      w.dense = Math.min(1, Math.max(0.45, (w.W * w.H) / (1440 * 900)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // 뒤 풍경은 패널 뒤라 덜 선명해도 된다 — 무거운 그라데이션이 많아 해상도를 아낀다
      sizeTo(bc, bg, Math.min(dpr, 1.25));
      sizeTo(fc, fg, dpr);
    };
    measure();
    const scene = SCENES[theme](w);

    let raf = 0, last = performance.now();
    let lastMove = { x: 0, y: 0, t: 0 };
    const draw = () => {
      bg.clearRect(0, 0, w.W, w.H); fg.clearRect(0, 0, w.W, w.H);
      scene.back(bg, w); bg.globalAlpha = 1;
      scene.front(fg, w); fg.globalAlpha = 1;
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      w.t = now / 1000;
      // 멈춘 마우스는 속도가 금방 0으로
      const k = Math.exp(-8 * dt); w.mouse.vx *= k; w.mouse.vy *= k;
      scene.step(w, dt);
      draw();
      raf = requestAnimationFrame(frame);
    };
    const running = () => motionOn && !reduce.matches && !document.hidden;
    const start = () => {
      cancelAnimationFrame(raf);
      if (!running()) {
        // 멈춤: 풍경은 그림 한 장으로 남기고, 날아다니는 것은 지운다
        const still = () => { bg.clearRect(0, 0, w.W, w.H); fg.clearRect(0, 0, w.W, w.H); scene.back(bg, w); bg.globalAlpha = 1; };
        still();
        // 그림이 늦게 불러와지면 한 번 더
        for (const im of imgs.values()) if (!im.complete) im.addEventListener('load', still, { once: true });
        return;
      }
      last = performance.now(); raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      // 손가락은 누르고 끄는 동안만 (그냥 스크롤은 pointercancel로 끝난다)
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastMove.t) / 1000);
      if (now - lastMove.t < 120) {
        const vx = (e.clientX - lastMove.x) / dt, vy = (e.clientY - lastMove.y) / dt;
        w.mouse.vx = w.mouse.vx * 0.5 + vx * 0.5; w.mouse.vy = w.mouse.vy * 0.5 + vy * 0.5;
      }
      lastMove = { x: e.clientX, y: e.clientY, t: now };
      w.mouse.x = e.clientX; w.mouse.y = e.clientY; w.mouse.on = true;
    };
    const onLeave = () => { w.mouse.on = false; w.mouse.x = -9999; w.mouse.y = -9999; };
    let holdTimer = 0;
    const onDown = (e: PointerEvent) => {
      if (!running() || e.button !== 0) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(BLOCK)) return;
      // 글자를 끌어 고르는 중이면 놀이를 하지 않는다
      if (window.getSelection()?.toString()) return;
      scene.tap?.(w, e.clientX, e.clientY);
      if (scene.hold) { const x = e.clientX, y = e.clientY; holdTimer = window.setTimeout(() => scene.hold?.(w, x, y), 600); }
    };
    const onTouchEnd = (e: PointerEvent) => { window.clearTimeout(holdTimer); if (e.pointerType !== 'mouse') onLeave(); };
    const onResize = () => { measure(); scene.resize?.(w); if (!running()) start(); };

    start();
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onTouchEnd, { passive: true });
    window.addEventListener('pointercancel', onTouchEnd, { passive: true });
    document.addEventListener('visibilitychange', start);
    reduce.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(holdTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onTouchEnd);
      window.removeEventListener('pointercancel', onTouchEnd);
      document.removeEventListener('visibilitychange', start);
      reduce.removeEventListener('change', start);
    };
  }, [theme, motionOn]);

  return (
    <>
      <canvas ref={backRef} className="theme-back" aria-hidden />
      <canvas ref={frontRef} className="theme-live" aria-hidden />
    </>
  );
}
