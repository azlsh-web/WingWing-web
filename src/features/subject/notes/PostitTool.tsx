/**
 * 포스트잇 붙이기 — 개념 오른쪽 아래 [포스트잇] 버튼으로만 켠다(셀로판지처럼 개념에서만, 사용자 2026-12-12).
 * 켜 둔 동안 개념 칸 어디든(단원 상자 사이 · 옆 여백 포함) 짧게 누르면 그 점에 새 포스트잇을 펼친다.
 * 버튼은 켜진 채 — 다른 곳을 누르면 지금 것은 저장되고 그 자리에 새 포스트잇. Esc나 버튼을 다시 누르면 끈다.
 * 색은 펜툴에서 마지막에 고른 색.
 */
import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { StickyNote } from 'lucide-react';
import type { Id, NotePlace } from '../../../types/schema';
import { preloadEditor } from '../../../ui';
import { startNoteDraft } from './noteStore';
import { toPlace } from './noteLayout';
import { measureUnits, zoomOf } from './noteUnits';
import { isTap, type Press } from './noteTap';
import { loadPenColor } from './pen';
import { useSubjectView } from './view';

const CONTROLS = 'button, a[href], input, textarea, select, label, summary, [contenteditable], .unit-rail, .note-layer, .unit-edit';
const pressAt = (e: PointerEvent): Press => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });

/** 셀로판지 판 위인가 — 판 위의 누르기 · 끌기는 판이 받는다 */
function onFilm(root: Element, x: number, y: number) {
  const film = root.closest('.subject-grid')?.querySelector('.cello-panel')?.getBoundingClientRect();
  return !!film && x >= film.left && x <= film.right && y >= film.top && y <= film.bottom;
}

export function PostitTool({ root, on, onOff, onPostit }: {
  root: RefObject<HTMLElement | null>;
  on: boolean;
  onOff: () => void;
  onPostit: (nodeId: Id) => void;
}) {
  const { readOnly } = useSubjectView();
  const active = on && !readOnly;
  const cursor = useRef<HTMLSpanElement>(null);

  // 입력칸(편집기)을 미리 받아 둔다 — 처음 누를 때 1초 넘게 늦게 떴다
  useEffect(() => { if (active) preloadEditor(); }, [active]);

  const addPostit = useEffectEvent((place: NotePlace) => {
    startNoteDraft({ nodeId: place.node, color: loadPenColor(), place });
    onPostit(place.node);
  });
  const turnOff = useEffectEvent(() => onOff());

  useEffect(() => {
    const el = root.current;
    const pointer = cursor.current;
    const pane = el?.closest<HTMLElement>('.col-2');
    if (!el || !pointer || !pane || !active) return;
    el.setAttribute('data-pen-mode', 'note');
    let hover: HTMLElement | null = null;
    let down: (Press & { id: number; place?: NotePlace }) | null = null;
    let frame = 0;

    /** 개념 칸 안 · 버튼과 포스트잇 위가 아님 · 스크롤바가 아님 · 셀로판지 판 밖 */
    const zone = (x: number, y: number, target: Element | null) => {
      if (!target || !pane.contains(target) || target.closest(CONTROLS) || onFilm(el, x, y)) return null;
      const r = pane.getBoundingClientRect();
      return x < r.left + pane.clientLeft + pane.clientWidth && y < r.top + pane.clientTop + pane.clientHeight ? pane : null;
    };
    const show = (box: HTMLElement | null, e?: PointerEvent) => {
      if (hover !== box) {
        hover?.removeAttribute('data-pen-hover');
        box?.setAttribute('data-pen-hover', '');
        hover = box;
      }
      pointer.hidden = !box;
      if (box && e) pointer.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    };
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || !(e.target instanceof Element) || !zone(e.clientX, e.clientY, e.target)) return;
      // 누른 점(화면 px)을 본문 px로 — 글자 크기 zoom이 걸린 본문 기준으로 잰 단원 자리와 같은 단위로 맞춘다
      const base = el.getBoundingClientRect();
      const z = zoomOf(el);
      const press = pressAt(e);
      const place = toPlace({ x: (press.x - base.left) / z, y: (press.y - base.top) / z }, measureUnits(el, base, z)) ?? undefined;
      // 본문이 포커스를 받아 스크롤되거나 이미 열어 둔 입력창을 가리지 않게
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      down = { ...press, id: e.pointerId, place };
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || d.id !== e.pointerId || !d.place || !isTap(d, pressAt(e))) return;
      const place = d.place;
      // 터치 뒤에 오는 브라우저 클릭을 마친 다음 입력창을 열고 포커스를 옮긴다
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (el.isConnected) addPostit(place); });
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !e.isPrimary) return;
      show(zone(e.clientX, e.clientY, document.elementFromPoint(e.clientX, e.clientY)), e);
    };
    const hide = () => show(null);
    const cancel = () => { down = null; hide(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]')) return;
      turnOff();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('scroll', hide, { capture: true, passive: true });
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', onKey);
    return () => {
      cancel();
      cancelAnimationFrame(frame);
      el.removeAttribute('data-pen-mode');
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointercancel', cancel);
      document.removeEventListener('scroll', hide, true);
      document.documentElement.removeEventListener('pointerleave', hide);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', onKey);
    };
  }, [active, root]);

  if (!active) return null;
  return createPortal(
    <span ref={cursor} className="pen-cursor" data-pen-color={loadPenColor()} data-pen-tool="note" hidden aria-hidden>
      <StickyNote size={20} strokeWidth={2.5} />
    </span>, document.body);
}
