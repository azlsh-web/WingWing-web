/**
 * 빛 펜 (컨닝 10초 동안 개념 칸, 2026-11-27 사용자): 마우스 · 손가락으로 그은 선이 레이저처럼 빛나다가 1~2초 뒤 사라진다. 저장하지 않는다.
 * - PC: 누른 채 끌면 빛 펜(읽기 전용이라 글자를 고를 일이 없다). 그냥 누르면 그 자리에 빛 한 점. 휠은 그대로 스크롤.
 * - 폰: 손가락을 잠깐(0.18초) 멈췄다 끌면 빛 펜, 바로 끌면 스크롤 — 테마 놀이 끌기와 같은 규칙.
 * - 선은 개념 칸 안 자리에 붙는다(스크롤하면 그 글자와 같이 움직인다) — 가리킨 글자를 떠나 엉뚱한 줄 위에 남지 않게.
 * - 색 · 굵기 · 번짐은 테마 토큰(--light-pen*, tokens.css)이라 밝은 · 어두운 테마 모두에서 보인다.
 * 캔버스는 개념 칸과 같은 칸(grid)에 겹쳐 있고 누르기는 그대로 지나간다. 받는 쪽은 개념 칸(pane)이다.
 */
import { useEffect, useRef } from 'react';
import { MOVE_SLOP, TOUCH_HOLD, addPoint, alivePoints, strokeAlpha, strokeGone, touchIntent, type PenPoint, type PenStroke } from './lightStroke';
import './LightPen.css';

/** 빛 펜이 받지 않는 곳: 입력 · 대화상자 · 그림이 아닌 버튼(출처 쪽 등) · 링크 — 누르면 제 일을 한다 */
const SKIP = 'input, textarea, select, [contenteditable], dialog, [role="dialog"], a, button:not(.ui-fig), [role="button"]';

type Look = { glow: string; core: string; width: number; blur: number };
function lookOf(el: Element): Look {
  const css = getComputedStyle(el);
  const num = (name: string, or: number) => { const v = parseFloat(css.getPropertyValue(name)); return Number.isFinite(v) ? v : or; };
  return {
    glow: css.getPropertyValue('--light-pen').trim() || '#ff3d6e',
    core: css.getPropertyValue('--light-pen-core').trim() || '#ffffff',
    width: num('--light-pen-width', 3),
    blur: num('--light-pen-blur', 14),
  };
}

/** 점들을 부드럽게 잇는다 (가운데 점끼리 곡선) */
function trace(g: CanvasRenderingContext2D, pts: PenPoint[]) {
  const first = pts[0]!;
  g.beginPath();
  g.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!, q = pts[i + 1]!;
    g.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  const last = pts[pts.length - 1]!;
  g.lineTo(last.x, last.y);
}

function drawStroke(g: CanvasRenderingContext2D, s: PenStroke, look: Look, now: number) {
  const pts = alivePoints(s.points, now);
  const a = strokeAlpha(s, now);
  if (a <= 0) return;
  g.save();
  g.globalAlpha = a;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.shadowColor = look.glow;
  g.shadowBlur = look.blur;
  if (pts.length > 1) {
    // 번짐(같은 색 빛) 위에 밝은 심
    trace(g, pts);
    g.strokeStyle = look.glow; g.lineWidth = look.width * 2.2; g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = look.core; g.lineWidth = look.width; g.stroke();
  }
  // 머리 점: 누르고 있는 자리(또는 한 번 누른 자리)가 빛난다
  const head = s.live ? s.points[s.points.length - 1] : pts.length === 1 ? pts[0] : undefined;
  if (head) {
    g.shadowBlur = look.blur;
    g.fillStyle = look.glow;
    g.beginPath(); g.arc(head.x, head.y, look.width * 1.6, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = look.core;
    g.beginPath(); g.arc(head.x, head.y, look.width * 0.8, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

export function LightPen({ pane }: { pane: HTMLElement | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = wrap.current, c = canvas.current;
    const g = c?.getContext('2d');
    if (!pane || !box || !c || !g) return;
    const strokes: PenStroke[] = [];
    let look = lookOf(box);
    let raf = 0;
    /** 지금 긋는 획 (누른 손가락 · 마우스 하나) */
    let drawing: { id: number; stroke: PenStroke; moved: boolean; touch: boolean; x: number; y: number } | null = null;
    /** 손가락: 눌렀지만 아직 스크롤인지 빛 펜인지 모름 */
    let pending: { id: number; x: number; y: number; t: number; timer: number } | null = null;
    /** 그림 위에서 끌어 그었으면 떼는 순간의 클릭(크게 보기)을 한 번 막는다 */
    let swallowClickUntil = 0;

    const size = () => {
      const r = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      c.style.width = `${r.width}px`; c.style.height = `${r.height}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const ro = new ResizeObserver(() => { size(); kick(); });
    ro.observe(box);

    /** 화면 좌표 → 개념 칸 안 좌표 (스크롤 포함) */
    const at = (x: number, y: number, t: number): PenPoint => {
      const r = pane.getBoundingClientRect();
      return { x: x - r.left + pane.scrollLeft, y: y - r.top + pane.scrollTop, t };
    };
    const frame = () => {
      raf = 0;
      const now = performance.now();
      for (let i = strokes.length - 1; i >= 0; i--) if (strokeGone(strokes[i]!, now)) strokes.splice(i, 1);
      const b = box.getBoundingClientRect(), r = pane.getBoundingClientRect();
      g.clearRect(0, 0, b.width, b.height);
      g.save();
      // 개념 칸 안 좌표 → 캔버스 좌표 (지금 스크롤만큼 옮긴다)
      g.translate(r.left - b.left - pane.scrollLeft, r.top - b.top - pane.scrollTop);
      for (const s of strokes) drawStroke(g, s, look, now);
      g.restore();
      if (strokes.length) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

    const begin = (id: number, x: number, y: number, t: number, touch: boolean) => {
      look = lookOf(box); // 테마를 바꿨을 수 있다
      const stroke: PenStroke = { points: [at(x, y, t)], live: true };
      strokes.push(stroke);
      drawing = { id, stroke, moved: false, touch, x, y };
      kick();
    };
    const end = () => {
      if (!drawing) return;
      drawing.stroke.live = false;
      // 끌어 그었거나 손가락으로 멈췄다 그은 것 — 그림 위였어도 크게 보기가 열리지 않게
      if (drawing.moved || drawing.touch) swallowClickUntil = performance.now() + 400;
      drawing = null;
      kick();
    };
    const clearPending = () => { if (pending) window.clearTimeout(pending.timer); pending = null; };

    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || drawing) return;
      const el = e.target instanceof Element ? e.target : null;
      if (!el || !pane.contains(el) || el.closest(SKIP)) return;
      // 스크롤바를 잡은 것 — 빛 펜이 아니다
      const r = pane.getBoundingClientRect();
      if (e.clientX - r.left >= pane.clientLeft + pane.clientWidth || e.clientY - r.top >= pane.clientTop + pane.clientHeight) return;
      if (e.pointerType === 'touch') {
        clearPending();
        const id = e.pointerId, x = e.clientX, y = e.clientY;
        // 멈춘 채 0.18초가 지나면 그 자리에 빛이 켜진다 — 이제 끌어도 스크롤이 아니라 빛 펜
        pending = { id, x, y, t: performance.now(), timer: window.setTimeout(() => { if (pending?.id === id) { pending = null; begin(id, x, y, performance.now(), true); } }, TOUCH_HOLD) };
        return;
      }
      // 마우스 · 펜: 바로 긋는다. 글자 고르기 · 그림 끌기를 막고, 칸 밖으로 나가도 계속 받는다
      e.preventDefault();
      try { pane.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 포인터 */ }
      begin(e.pointerId, e.clientX, e.clientY, performance.now(), false);
    };
    const onMove = (e: PointerEvent) => {
      if (pending && e.pointerId === pending.id) {
        const p = pending;
        const intent = touchIntent(performance.now() - p.t, Math.hypot(e.clientX - p.x, e.clientY - p.y));
        if (intent === 'scroll') clearPending();
        else if (intent === 'pen') { clearPending(); begin(p.id, p.x, p.y, performance.now(), true); }
        if (!drawing) return;
      }
      if (!drawing || e.pointerId !== drawing.id) return;
      const d = drawing;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > MOVE_SLOP) d.moved = true;
      // 빠르게 그어도 매끈하게 — 프레임 사이에 모인 움직임까지
      const list = e.getCoalescedEvents?.() ?? [];
      for (const m of list.length ? list : [e]) addPoint(d.stroke, at(m.clientX, m.clientY, performance.now()));
      kick();
    };
    const onUp = (e: PointerEvent) => {
      if (pending && e.pointerId === pending.id) clearPending();
      if (drawing && e.pointerId === drawing.id) end();
    };
    // 손가락으로 긋는 동안은 화면이 스크롤되지 않게 (pointer 이벤트로는 못 막아 touchmove를 직접 막는다 — 테마 놀이와 같다)
    const onTouchMove = (e: TouchEvent) => {
      if (!e.cancelable) return;
      if (drawing || (pending && performance.now() - pending.t >= TOUCH_HOLD)) e.preventDefault();
    };
    // 폰 길게 누르기 메뉴 · 고르기가 빛 펜 사이에 끼어들지 않게
    const onMenu = (e: Event) => { if (drawing || pending) e.preventDefault(); };
    const onClick = (e: MouseEvent) => {
      if (performance.now() < swallowClickUntil) { e.preventDefault(); e.stopPropagation(); }
      swallowClickUntil = 0;
    };
    const onDragStart = (e: DragEvent) => e.preventDefault();

    pane.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    pane.addEventListener('touchmove', onTouchMove, { passive: false });
    pane.addEventListener('contextmenu', onMenu);
    pane.addEventListener('selectstart', onMenu);
    pane.addEventListener('click', onClick, true);
    pane.addEventListener('dragstart', onDragStart);
    return () => {
      cancelAnimationFrame(raf);
      clearPending();
      ro.disconnect();
      pane.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      pane.removeEventListener('touchmove', onTouchMove);
      pane.removeEventListener('contextmenu', onMenu);
      pane.removeEventListener('selectstart', onMenu);
      pane.removeEventListener('click', onClick, true);
      pane.removeEventListener('dragstart', onDragStart);
    };
  }, [pane]);

  return (
    <div className="light-pen" ref={wrap} aria-hidden>
      <canvas ref={canvas} />
    </div>
  );
}
