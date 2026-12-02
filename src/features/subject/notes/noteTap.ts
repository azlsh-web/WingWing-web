/**
 * 포스트잇 누르기 — 아이콘 · 점선 밑줄 · 종이가 모두 이 한 길로 판정한다 (2026-11-27 C11, 사용자: "애초에 그런 일이 생기지 않게").
 * - 짧게 누름 = 누른 자리에서 5px 미만으로 움직이고 600ms 안에 뗀 것. pointerdown · pointerup만 본다.
 *   글자 고르기 상태(selection)는 보지 않는다 — 남은 고르기 · 보라빛 강조가 있어도 짧게 누르면 반응한다.
 *   끌기 · 길게 누르기는 짧게 누름이 아니다 → 펜툴 · 글자 고르기 차례.
 * - 밑줄은 본문 요소가 아니라 document에 한 번 달고(watchTaps), 누를 때마다 지금의 본문 · 지금의 범위를 다시 찾는다.
 * - 판정(isTap · hitUnderline · clampPin)은 DOM 없이 숫자만 — 테스트할 수 있게.
 */
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { NoteAnchor } from '../../../types/schema';
import { rangeFor, spanOf, textNodes } from './pen';

export const TAP_MOVE = 5;
export const TAP_MS = 600;
export type Press = { x: number; y: number; t: number };

/** 짧게 누름인가 (움직임 5px 미만 · 600ms 안) */
export const isTap = (down: Press, up: Press) =>
  up.t >= down.t && up.t - down.t < TAP_MS && Math.hypot(up.x - down.x, up.y - down.y) < TAP_MOVE;

export type Rect = { left: number; top: number; right: number; bottom: number };

/** 점선 밑줄을 맞혔나: 그 문구 글자 줄 + 아래 점선 자리(4px), 위로 2px */
export function onUnderline(rects: ArrayLike<Rect>, x: number, y: number): boolean {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]!;
    if (x >= r.left && x <= r.right && y >= r.top - 2 && y <= r.bottom + 4) return true;
  }
  return false;
}

/** 누른 자리의 포스트잇 문구 (겹치면 먼저 붙인 것 — 같은 문구의 포스트잇은 어차피 한꺼번에 펴고 접는다) */
export function hitUnderline<T>(list: { id: T; rects: ArrayLike<Rect> }[], x: number, y: number): T | null {
  for (const p of list) if (onUnderline(p.rects, x, y)) return p.id;
  return null;
}

/** 아이콘 누르는 자리 폭 (CSS .note-pin 20px — 종이는 그 안 왼쪽 9px부터) */
export const PIN_W = 20;
/**
 * 아이콘 왼쪽 끝을 본문 칸 안으로: 문구가 칸 왼쪽 끝에 붙어 있어도 종이(9~19px)가 칸 밖으로 잘려 나가지 않게,
 * 오른쪽 끝을 넘지도 않게. area = 본문 칸 폭
 */
export const clampPin = (x: number, area: number) => Math.min(Math.max(x, -8), Math.max(area - PIN_W, -8));

/** 본문(el)에서 그 문구의 지금 범위. 못 찾으면 null — 누를 때 · 칠할 때 · 잴 때 모두 이걸로 다시 찾는다 */
export function anchorRange(el: HTMLElement, a: NoteAnchor): Range | null {
  const b = el.querySelector<HTMLElement>(`[data-mark-block="${CSS.escape(a.blockId)}"]`);
  const nodes = b ? textNodes(b) : [];
  if (!nodes.length) return null;
  const span = spanOf(nodes.map((t) => t.data).join(''), a);
  return (span && rangeFor(nodes, span.start, span.end)) ?? null;
}

/**
 * 문서 전체의 짧게 누름을 지켜본다 — 붙인 요소가 다시 그려져도 끊기지 않게 document에 한 번만(capture: 안쪽에서 전파를 막아도 본다).
 * onTap은 누르기를 시작한 요소와 자리를 받는다. 끄는 함수를 돌려준다
 */
export function watchTaps(onTap: (at: { x: number; y: number; target: Element }) => void): () => void {
  let down: (Press & { id: number; target: Element }) | null = null;
  const onDown = (e: PointerEvent) => {
    down = e.isPrimary && e.button === 0 && e.target instanceof Element ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, target: e.target } : null;
  };
  const onUp = (e: PointerEvent) => {
    const d = down;
    down = null;
    if (d && d.id === e.pointerId && isTap(d, { x: e.clientX, y: e.clientY, t: e.timeStamp })) onTap({ x: d.x, y: d.y, target: d.target });
  };
  const onCancel = () => { down = null; };
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', onCancel, true);
  return () => {
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', onCancel, true);
  };
}

/**
 * 눌러 펼친 뒤 브라우저가 이어 보내는 click 하나를 삼킨다 — 펼친 종이(가장자리에서 안쪽으로 밀린 종이의 − 접기 버튼 등)가
 * 손가락·마우스 자리에 오면 그 click이 방금 편 종이를 바로 접어 버린다(폰 오른쪽 끝에서 실제로 일어남).
 * 윗띠 버튼을 잡고 종이를 끌었을 때도 쓴다 — 놓을 때 그 버튼이 눌리지 않게.
 */
export function swallowNextClick() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); done(); };
  // click이 안 오는 경우(누른 버튼이 사라짐 등)엔 다음 누르기부터는 그대로 둔다
  const done = () => {
    document.removeEventListener('click', stop, true);
    document.removeEventListener('pointerdown', done, true);
    window.clearTimeout(timer);
  };
  const timer = window.setTimeout(done, 600);
  document.addEventListener('click', stop, true);
  document.addEventListener('pointerdown', done, true);
}

type Down = Press & { id: number };
const downs = new WeakMap<Element, Down>();
const tapped = new WeakMap<Element, number>();

/**
 * 요소 하나(아이콘 · 종이)에 거는 누르기. 짧게 누름은 pointer로 판정하고, 키보드(Enter · Space — click.detail 0)는 click으로 받는다.
 * when 'up' = 떼는 순간 바로(아이콘), 'click' = 판정은 pointer로 하되 뒤따르는 click에서(종이 — 고치기 칸이 열리는 사이
 * 폰이 뒤늦게 보내는 mousedown이 막 연 칸을 벗어나게 하지 않도록)
 */
export function tapHandlers<E extends Element>(onTap: () => void, when: 'up' | 'click' = 'up') {
  return {
    onPointerDown: (e: ReactPointerEvent<E>) => {
      if (e.isPrimary && e.button === 0) downs.set(e.currentTarget, { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId });
      else downs.delete(e.currentTarget);
    },
    onPointerUp: (e: ReactPointerEvent<E>) => {
      const d = downs.get(e.currentTarget);
      downs.delete(e.currentTarget);
      if (!d || d.id !== e.pointerId || !isTap(d, { x: e.clientX, y: e.clientY, t: e.timeStamp })) { tapped.delete(e.currentTarget); return; }
      if (when === 'up') onTap();
      else tapped.set(e.currentTarget, e.timeStamp);
    },
    onPointerCancel: (e: ReactPointerEvent<E>) => { downs.delete(e.currentTarget); tapped.delete(e.currentTarget); },
    onClick: (e: ReactMouseEvent<E>) => {
      if (e.detail === 0) { onTap(); return; } // 키보드 · 보조 기기
      const t = tapped.get(e.currentTarget);
      tapped.delete(e.currentTarget);
      if (when === 'click' && t != null && e.timeStamp - t < 1000) onTap();
    },
  };
}
