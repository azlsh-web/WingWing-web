/**
 * 살아 움직이는 테마 (사용자 2026-11-26: "화면 전체가 하나의 테마, 물체마다 실시간 미니게임처럼").
 * 캔버스 세 장으로 화면 하나를 풍경 한 장처럼 그린다(클릭은 모두 지나감).
 * - 뒤: 패널 뒤에 깔리는 풍경(파도·언덕·쌓인 눈·오로라). 양옆 패널은 반투명이라 한 장으로 이어져 보인다.
 * - 공중: 늘 날아다니는 것(꽃잎·낙엽·눈송이). 본문 뒤라 글자 · 선지 버튼을 가리지 않는다 (2026-12-13).
 * - 앞: 누르기 · 끌기에 대한 짧은 반응(반짝임·눈덩이·물수제비)만 본문 위에.
 * 테마마다 놀이는 src/ui/themeLive/*.ts. 마우스 움직임은 어디서나, 누르기는 버튼·입력·펜 자국이 아닌 곳(본문 글자 위 포함)에서 반응한다.
 * 기기의 '움직임 줄이기'·⚙️ 배경 움직임 OFF·탭이 숨으면 멈추고, 풍경은 멈춘 그림 한 장으로 남긴다.
 * 그림은 public/themes/*.svg (Codex가 그림).
 */
import { useEffect, useRef } from 'react';
import { useTheme, useThemeMotion, type ThemeId } from './themes';
import { isPlayTap, pressOpenedPen, type PlaySeen } from './ThemeLiveTap';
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

/** 놀이가 끼어들면 안 되는 곳: 버튼·입력·링크·대화상자·메뉴 (본문 글자 위는 된다 — 사용자 2026-11-26)
 *  [data-no-theme-play]: 그 칸의 누르기 · 끌기를 다른 것이 받는다 (컨닝 중 개념 칸 = 빛 펜, 2026-11-27) */
const BLOCK = 'button, a, input, textarea, select, label, summary, [contenteditable], [role="button"], [role="dialog"], [role="menu"], dialog, .pen-bar, .pen-pop, .ui-blank, [data-no-theme-play]';
/** 누르면 무언가 되는 곳(손가락 모양 커서)도 비켜 간다 — 빈칸 가리개·그림 크게 보기 등 */
const pointy = (el: Element | null) => {
  for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).cursor === 'pointer') return true;
  return false;
};

/** 손가락: 이만큼(ms) 멈췄다 끌어야 새총, 그 전에 끌면 스크롤 */
const TOUCH_AIM = 180;

export function ThemeLive() {
  const theme = useTheme();
  const motionOn = useThemeMotion();
  const backRef = useRef<HTMLCanvasElement>(null);
  const airRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const bc = backRef.current, ac = airRef.current, fc = frontRef.current;
    const bg = bc?.getContext('2d'), ag = ac?.getContext('2d'), fg = fc?.getContext('2d');
    if (!bc || !ac || !fc || !bg || !ag || !fg) return;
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
      // 공중도 본문 뒤라 아주 선명할 필요는 없다 — 폰에서 무겁지 않게
      sizeTo(ac, ag, Math.min(dpr, 1.5));
      sizeTo(fc, fg, dpr);
    };
    measure();
    const scene = SCENES[theme](w);

    let raf = 0, last = performance.now();
    let lastMove = { x: 0, y: 0, t: 0 };
    const draw = () => {
      bg.clearRect(0, 0, w.W, w.H); ag.clearRect(0, 0, w.W, w.H); fg.clearRect(0, 0, w.W, w.H);
      scene.back(bg, w); bg.globalAlpha = 1;
      scene.air?.(ag, w); ag.globalAlpha = 1;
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
        const still = () => { bg.clearRect(0, 0, w.W, w.H); ag.clearRect(0, 0, w.W, w.H); fg.clearRect(0, 0, w.W, w.H); scene.back(bg, w); bg.globalAlpha = 1; };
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
    // 누르기 = 누른 자리에서 거의 움직이지 않고 뗀 것 (끌어서 글자를 고르는 건 놀이가 아니다) — ThemeLiveTap
    let holdTimer = 0;
    const seen = (): PlaySeen => ({ sel: window.getSelection()?.toString() ?? '', bar: !!document.querySelector('.pen-pop') });
    /** aim: 꾹 누른 뒤 끌기(새총) 중 — 이때는 눌러 뗀 게 '누르기'가 아니라 '쏘기' */
    let down: { x: number; y: number; t: number; aim?: boolean; onText: boolean; before: PlaySeen } | null = null;
    const onDown = (e: PointerEvent) => {
      down = null;
      if (!running() || e.button !== 0) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(BLOCK) || pointy(el)) return;
      // 펜으로 고를 수 있는 본문 글자 위에서 눌렀나 — 그때만 끌기를 잠깐 기다려 글자 고르기와 나눈다
      // 누를 때 이미 있던 고르기 · 펜툴은 기억만 한다 — 남아 있어도 놀이를 막지 않는다
      down = { x: e.clientX, y: e.clientY, t: performance.now(), onText: !!el?.closest('[data-mark-block]'), before: seen() };
      scene.press?.(w, e.clientX, e.clientY);
      if (scene.hold) { const x = e.clientX, y = e.clientY; holdTimer = window.setTimeout(() => { if (down) { down = null; scene.hold?.(w, x, y); } }, 600); }
    };
    const onUp = (e: PointerEvent) => {
      window.clearTimeout(holdTimer);
      const d = down; down = null;
      const cancel = !d || e.type !== 'pointerup' || !isPlayTap(d, { x: e.clientX, y: e.clientY });
      if (e.pointerType !== 'mouse') onLeave();
      if (!d) return;
      if (d.aim) { scene.release?.(w, e.clientX, e.clientY, e.type !== 'pointerup'); return; }
      if (cancel) { scene.release?.(w, e.clientX, e.clientY, true); return; }
      // 이 누르기로 펜툴이 뜨거나(펜 자국) 단어가 골라지면 놀이를 하지 않는다 (도구줄은 한 박자 뒤에 뜬다)
      window.setTimeout(() => {
        const no = pressOpenedPen(d.before, seen());
        // 놀이가 받은 누르기를 알린다 — 종단 간 검사가 '반응했나'를 본다(그림은 매 프레임 움직여 픽셀로는 못 잰다)
        if (!no) { scene.tap?.(w, d.x, d.y); window.dispatchEvent(new CustomEvent('ww-theme-tap', { detail: { x: d.x, y: d.y } })); }
        scene.release?.(w, d.x, d.y, no);
      }, 70);
    };
    const onMoveCancel = (e: PointerEvent) => {
      if (!down) return;
      // 끄는 동안 매번 글자 고르기를 지우면 폰에서 버벅인다 — 시작할 때 한 번만 지운다
      if (down.aim) { scene.drag?.(w, e.clientX, e.clientY); return; }
      if (isPlayTap(down, { x: e.clientX, y: e.clientY })) return;
      // 새총: 빈 곳은 누르자마자 끌어도 되고, 본문 글자 위는 0.15초 꾹 누른 뒤 끌어야 한다(바로 끌면 글자 고르기).
      // 손가락은 어디서든 잠깐 멈췄다 끌어야 한다 — 바로 끌면 스크롤이다
      const wait = e.pointerType === 'mouse' ? (down.onText ? 150 : 0) : TOUCH_AIM;
      if (scene.drag && performance.now() - down.t > wait) { down.aim = true; window.clearTimeout(holdTimer); window.getSelection()?.removeAllRanges(); scene.drag(w, e.clientX, e.clientY); return; }
      down = null; window.clearTimeout(holdTimer); scene.release?.(w, e.clientX, e.clientY, true);
    };
    // 폰 스크롤 중 주소창이 들어가고 나오면 높이만 바뀐다 — 그때마다 눈·고드름을 새로 깔면 화면이 번쩍이고 무겁다.
    // 한 프레임에 한 번만 재고, 폭이 바뀔 때만 풍경을 새로 깐다
    let resizeRaf = 0;
    const onResize = () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        const oldW = w.W;
        measure();
        if (w.W !== oldW) scene.resize?.(w);
        if (!running()) start();
      });
    };
    // 손가락으로 새총을 당기는 중에는 화면이 스크롤되지 않게 막는다.
    // pointer 이벤트로는 못 막아서(스크롤이 시작되면 pointercancel) touchmove를 직접 막는다
    const onTouchMove = (e: TouchEvent) => {
      if (down && scene.drag && e.cancelable && (down.aim || performance.now() - down.t > TOUCH_AIM)) e.preventDefault();
    };

    start();
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMoveCancel, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('visibilitychange', start);
    reduce.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(holdTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMoveCancel);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('touchmove', onTouchMove);
      cancelAnimationFrame(resizeRaf);
      document.removeEventListener('visibilitychange', start);
      reduce.removeEventListener('change', start);
    };
  }, [theme, motionOn]);

  return (
    <>
      <canvas ref={backRef} className="theme-back" aria-hidden />
      <canvas ref={airRef} className="theme-air" aria-hidden />
      <canvas ref={frontRef} className="theme-live" aria-hidden />
    </>
  );
}
