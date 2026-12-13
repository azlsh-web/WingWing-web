/**
 * 빈칸 = 셀로판지 판 (설계 지도 F8, 사용자 2026-11-27). 개념 칸 위에 반투명한 판(고른 색 셀로판지)을 띄운다.
 * - 판은 개념 칸과 같은 칸(grid)에 겹친 층이고, 누르기 · 휠 · 손가락 스크롤은 그대로 지나가 개념 칸이 받는다
 *   → 휠 · 스크롤 = 개념만 움직이고 판은 그 자리(글이 판 밑으로 지나간다).
 * - 판 자리에서 시작한 꾹 누르기만 판 옮기기: PC는 누른 채 끌기, 폰은 0.18초 멈췄다 끌기(그 전에 끌면 스크롤 — 테마 끌기와 같은 규칙).
 *   그 누르기는 밑의 글 · 펜툴 · 포스트잇 · 테마 놀이에 가지 않는다(판이 종이를 덮고 있으니). 판 밖은 모두 그대로.
 * - 판은 위아래로만 움직이고 높이는 고정(PC 개념 칸 1/2 · 폰 2/5). 자리는 이 기기에 기억.
 * - 숨기기: 범위 안 핵심어(.ui-blank, 판 색 글자) 중 판 아래로 든 것만 data-under → 글자를 투명하게.
 *   핵심어 자리는 크기가 바뀔 때만 다시 재고, 스크롤 · 판 끌기 때는 잰 값과 판 자리만 비교한다(celloFilm.ts).
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { Minus } from 'lucide-react';
import { TOUCH_HOLD, touchIntent } from '../notes/lightStroke';
import {
  CELLO_COLORS, CELLO_LABEL, clampTop, loadCelloSpot, panelHeight, saveCelloSpot, spotFromTop, topFromSpot, underPanel,
  type Box, type CelloColor,
} from './celloFilm';
import './Cello.css';

/** 판이 글 칸보다 양옆으로 이만큼(px) 넓다 */
const SIDE_PAD = { pc: 20, phone: 8 } as const;
/** 키보드 ↑↓ 한 번에 (Shift는 4배) */
const KEY_STEP = 24;
const UNDER = 'data-under';
const PANEL_CONTROLS = '.cello-color, .cello-close';
/** 판의 버튼과 판보다 위에 뜨는 것은 눌러도 판을 끌지 않는다 */
const ABOVE = `${PANEL_CONTROLS}, .pen-bar, dialog, [role="dialog"], [role="menu"]`;

export function Cello({ pane, phone, color, onColor, onExit }: {
  pane: HTMLElement | null;
  phone: boolean;
  color: CelloColor;
  onColor: (color: CelloColor) => void;
  onExit: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const exitRef = useRef(onExit);
  useEffect(() => { exitRef.current = onExit; }, [onExit]);

  useEffect(() => {
    const box = layer.current, panel = panelRef.current;
    if (!pane || !box || !panel) return;
    let spot = loadCelloSpot();
    let top = 0, height = 0;
    /** 범위 안 핵심어와 그 줄들(내용 좌표) */
    let words: { el: HTMLElement; lines: Box[] }[] = [];
    let measureRaf = 0;
    /** 판을 끄는 중 (마우스 · 손가락 하나) */
    let drag: { id: number; y0: number; top0: number } | null = null;
    /** 손가락: 판 위를 눌렀지만 아직 스크롤인지 판 끌기인지 모름 */
    let pending: { id: number; x: number; y: number; t: number; timer: number } | null = null;

    // 판을 지금 자리에 그리고, 판 아래 핵심어만 숨긴다
    const place = () => {
      panel.style.top = `${top}px`;
      panel.style.height = `${height}px`;
    };
    const apply = () => {
      const p = pane.getBoundingClientRect(), b = panel.getBoundingClientRect();
      const band: Box = { top: b.top - p.top, bottom: b.bottom - p.top, left: b.left - p.left, right: b.right - p.left };
      const under = underPanel(words.map((w) => w.lines), band, pane.scrollTop);
      words.forEach((w, i) => {
        if (under[i] === w.el.hasAttribute(UNDER)) return;
        if (under[i]) w.el.setAttribute(UNDER, ''); else w.el.removeAttribute(UNDER);
      });
    };
    // 크기 · 글이 바뀌면: 판 폭(글 칸 양옆 조금 더) · 높이 · 자리, 핵심어 줄 자리를 다시 잰다
    const measure = () => {
      measureRaf = 0;
      const p = pane.getBoundingClientRect();
      const read = pane.querySelector<HTMLElement>('.read');
      const pad = phone ? SIDE_PAD.phone : SIDE_PAD.pc;
      const r = read?.getBoundingClientRect();
      const inner = pane.clientWidth; // 스크롤바는 덮지 않는다
      const left = Math.max(0, (r ? r.left - p.left : 0) - pad);
      const right = Math.min(inner, (r ? r.right - p.left : inner) + pad);
      panel.style.left = `${left}px`;
      panel.style.width = `${Math.max(0, right - left)}px`;
      const paneH = pane.clientHeight;
      height = panelHeight(paneH, phone);
      // 끄는 중엔 지금 자리 그대로(칸 안으로만), 아니면 기억한 자리(칸 높이 비율)
      top = drag ? clampTop(top, height, paneH) : topFromSpot(spot, height, paneH);
      place();
      const st = pane.scrollTop;
      words = [...pane.querySelectorAll<HTMLElement>('.ui-blank')].map((el) => ({
        el,
        lines: [...el.getClientRects()].map((q) => ({ top: q.top - p.top + st, bottom: q.bottom - p.top + st, left: q.left - p.left, right: q.right - p.left })),
      }));
      apply();
    };
    const remeasure = () => { if (!measureRaf) measureRaf = requestAnimationFrame(measure); };
    measure();

    const moveTo = (next: number) => {
      top = clampTop(next, height, pane.clientHeight);
      place();
      apply();
    };
    const remember = () => { spot = spotFromTop(top, pane.clientHeight); saveCelloSpot(spot); };

    // ── 누르기: 판 자리에서 시작한 것만 판이 받는다
    const inPanel = (x: number, y: number) => {
      const b = panel.getBoundingClientRect();
      return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
    };
    /** 판이 덮은 개념 글을 눌렀나 — 판보다 위에 뜬 것(사용법 안내 · 펜툴 도구줄 · 대화상자 · 떠 있는 판)은 제 일을 한다 */
    const onPanel = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      return !!el && pane.contains(el) && !el.closest(ABOVE) && inPanel(e.clientX, e.clientY);
    };
    /** 판에서 시작한 누르기 뒤에 오는 클릭은 밑의 글 · 포스트잇에 가지 않게 — 누르는 동안은 끝없이, 떼고 나면 잠깐(손가락 탭은 클릭이 늦게 온다) */
    let swallowUntil = 0;
    const clearPending = () => { if (pending) window.clearTimeout(pending.timer); pending = null; };
    const startDrag = (id: number, y: number) => {
      drag = { id, y0: y, top0: top };
      document.body.classList.add('cello-dragging');
      window.getSelection()?.removeAllRanges();
    };
    const endDrag = () => {
      if (!drag) return;
      drag = null;
      document.body.classList.remove('cello-dragging');
      remember();
    };

    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || drag) return;
      if (!onPanel(e)) { swallowUntil = 0; return; }
      // 판 위 = 판. 밑의 글 · 펜툴 · 포스트잇 · 테마 놀이(window에서 받는다)에 이 누르기를 넘기지 않는다
      e.stopPropagation();
      swallowUntil = Infinity;
      if (e.pointerType === 'touch') {
        // 손가락: 0.18초 멈추면 판 끌기, 그 전에 끌면 그대로 개념 스크롤
        clearPending();
        const id = e.pointerId, x = e.clientX, y = e.clientY;
        // 시각은 이벤트가 생긴 때(timeStamp) — 화면이 바빠 늦게 받아도 손가락이 실제로 멈춘 시간으로 센다
        pending = { id, x, y, t: e.timeStamp, timer: window.setTimeout(() => { if (pending?.id === id) { pending = null; startDrag(id, y); } }, TOUCH_HOLD) };
        return;
      }
      // 마우스 · 펜: 누른 채 끌면 바로 판 (글자 고르기 · 그림 끌기는 막는다)
      e.preventDefault();
      try { pane.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 포인터 */ }
      startDrag(e.pointerId, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (pending && e.pointerId === pending.id) {
        const p = pending;
        const intent = touchIntent(e.timeStamp - p.t, Math.hypot(e.clientX - p.x, e.clientY - p.y));
        if (intent === 'scroll') { clearPending(); swallowUntil = 0; return; }
        if (intent === 'pen') { clearPending(); startDrag(p.id, p.y); }
      }
      if (drag && e.pointerId === drag.id) { moveTo(drag.top0 + e.clientY - drag.y0); return; }
      // 마우스를 판 위에 올리면 잡는 손 모양
      if (e.pointerType === 'mouse') pane.classList.toggle('cello-over', onPanel(e));
    };
    const onUp = (e: PointerEvent) => {
      if (pending && e.pointerId === pending.id) clearPending();
      if (drag && e.pointerId === drag.id) endDrag();
      if (swallowUntil === Infinity) swallowUntil = performance.now() + 450;
    };
    const onClick = (e: MouseEvent) => {
      if (performance.now() >= swallowUntil) return;
      // 판을 옮긴 직후에도 키보드로 판 버튼을 누를 수 있어야 한다.
      if (e.detail === 0 && e.target instanceof Element && e.target.closest(PANEL_CONTROLS)) return;
      swallowUntil = 0;
      e.preventDefault(); e.stopPropagation();
    };
    // 손가락으로 판을 끄는 동안은 개념이 스크롤되지 않게 (pointer 이벤트로는 못 막아 touchmove를 막는다 — 테마 놀이 · 빛 펜과 같다)
    const onTouchMove = (e: TouchEvent) => {
      if (!e.cancelable) return;
      if (drag || (pending && e.timeStamp - pending.t >= TOUCH_HOLD)) e.preventDefault();
    };
    // 판에서 시작한 누르기 동안 글자 고르기 · 길게 누르기 메뉴가 끼어들지 않게
    const onSelect = (e: Event) => { if (drag || pending) e.preventDefault(); };
    const onLeave = () => pane.classList.remove('cello-over');

    // 판 아래 핵심어: 스크롤 때마다 비교만 (재지는 않는다)
    pane.addEventListener('scroll', apply, { passive: true });
    pane.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown, { capture: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    window.addEventListener('click', onClick, { capture: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('selectstart', onSelect);
    document.addEventListener('contextmenu', onSelect);
    // 크기가 바뀌면(창 · 글씨 크기 · 그림이 늦게 뜸 · 범위가 바뀌어 핵심어가 생김) 다시 잰다
    const ro = new ResizeObserver(remeasure);
    ro.observe(pane);
    const read = pane.querySelector('.read');
    if (read) ro.observe(read);
    const mo = new MutationObserver(remeasure);
    mo.observe(pane, { childList: true, subtree: true });
    void document.fonts.ready.then(remeasure);

    // 키보드: 판 손잡이에서 ↑↓로 옮긴다
    const grip = panel.querySelector<HTMLButtonElement>('.cello-grip');
    const onKey = (e: KeyboardEvent) => {
      const step = (e.shiftKey ? 4 : 1) * KEY_STEP;
      if (e.key === 'ArrowUp') moveTo(top - step);
      else if (e.key === 'ArrowDown') moveTo(top + step);
      else return;
      e.preventDefault();
      remember();
    };
    grip?.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(measureRaf);
      clearPending();
      ro.disconnect(); mo.disconnect();
      pane.removeEventListener('scroll', apply);
      pane.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('click', onClick, { capture: true });
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('selectstart', onSelect);
      document.removeEventListener('contextmenu', onSelect);
      grip?.removeEventListener('keydown', onKey);
      document.body.classList.remove('cello-dragging');
      pane.classList.remove('cello-over');
      // 판을 치우면 숨겼던 핵심어도 되돌린다
      pane.querySelectorAll(`[${UNDER}]`).forEach((el) => el.removeAttribute(UNDER));
    };
  }, [pane, phone]);

  return (
    <div className="cello" ref={layer}>
      <div className="cello-panel" ref={panelRef} role="group" aria-label="셀로판지 판">
        <div className="cello-colors" role="group" aria-label="판 색" onPointerDown={(e) => e.stopPropagation()}>
          {CELLO_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className="cello-color"
              aria-label={CELLO_LABEL[c]}
              title={CELLO_LABEL[c]}
              aria-pressed={c === color}
              style={{ '--cello-swatch': `var(--cello-${c})` } as CSSProperties}
              onClick={(e) => { e.stopPropagation(); onColor(c); }}
            />
          ))}
        </div>
        <button type="button" className="cello-grip" aria-label="판 옮기기 (위아래 화살표)" title="꾹 눌러 끌면 판이 옮겨져요" />
        <button type="button" className="cello-close" onClick={() => exitRef.current()} aria-label="빈칸 나가기" title="빈칸 나가기"><Minus size={16} aria-hidden /></button>
      </div>
    </div>
  );
}
