import { useEffect, useRef, type RefObject } from 'react';
import type { Id } from '../../../types/schema';
import type { Unit } from './content';
import { computeScrollTop, pickActiveUnit } from './readingScroll';

export type ScrollCommand = {
  /** 단원·장·절로 이동할 때의 대상 노드 id (null이면 맨 위로) */
  unitId?: Id | null;
  /** 특정 블록(🔍·문제 항목)으로 이동할 때의 블록 id */
  blockId?: Id;
  align?: 'start' | 'center';
  /** 이 숫자가 바뀔 때만 한 번 순간이동한다 — 화면을 고정하지 않는다 */
  nonce: number;
};

/** 2열을 실제로 스크롤하는 칸. 폰처럼 칸이 펼쳐져 창이 스크롤되면 null */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  const sc = el.closest<HTMLElement>('.col-scroll');
  return sc && getComputedStyle(sc).overflowY !== 'visible' ? sc : null;
}

export function useUnitScroll(root: RefObject<HTMLDivElement | null>, units: Unit[], onActiveUnit: (id: Id) => void, scrollCmd?: ScrollCommand | null, active = true) {
  // 화면 상단에 걸린 개념 Box를 "지금 보는 단원"으로 삼는다 (목차 표시 · 이어 읽기 · 문제 기본 범위)
  useEffect(() => {
    const el = root.current;
    if (!active || !el) return;
    const sc = scrollerOf(el);
    let frame = 0;
    let lastId: Id | null = null;
    const syncActive = () => {
      const boxRect = sc ? sc.getBoundingClientRect() : null;
      const viewTop = boxRect ? boxRect.top : 0;
      const viewHeight = sc ? sc.clientHeight : window.innerHeight;
      if (viewHeight <= 0) return;
      const atTop = (sc ? sc.scrollTop : window.scrollY) <= 2;
      const boxes = [...el.querySelectorAll<HTMLElement>('[data-unit]')].map((n) => {
        const r = n.getBoundingClientRect();
        return { id: n.dataset.unit ?? '', top: r.top, bottom: r.bottom };
      }).filter((b) => b.id && (b.bottom - b.top > 0 || b.top !== 0));
      const next = pickActiveUnit(boxes, viewTop, viewHeight, atTop);
      if (next && next !== lastId) {
        lastId = next;
        onActiveUnit(next);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(syncActive);
    };
    const target: HTMLElement | Window = sc ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    if (sc) ro.observe(sc);
    syncActive();
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener('scroll', schedule);
      ro.disconnect();
    };
  }, [active, root, units, onActiveUnit]);

  // 순간이동 명령(nonce가 바뀔 때만 1회 실행): 스크롤을 잠그거나 되돌리지 않는다
  const lastScrollNonce = useRef<number | null>(null);
  useEffect(() => {
    const rootEl = root.current;
    if (!active || !rootEl || !scrollCmd || lastScrollNonce.current === scrollCmd.nonce) return;
    lastScrollNonce.current = scrollCmd.nonce;
    const sc = scrollerOf(rootEl);
    const jumpTo = () => {
      if (scrollCmd.blockId) {
        const blockEl = rootEl.querySelector<HTMLElement>(`[data-mark-block="${CSS.escape(scrollCmd.blockId)}"]`);
        if (blockEl) {
          const r = blockEl.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return;
          const box = sc ? sc.getBoundingClientRect() : { top: 0, height: window.innerHeight };
          const top = computeScrollTop(sc ? sc.scrollTop : window.scrollY, r.top, r.height, box.top, box.height, 16, scrollCmd.align ?? 'center');
          if (sc) sc.scrollTo({ top });
          else window.scrollTo({ top });
          return;
        }
      }
      if (!scrollCmd.unitId) {
        if (sc) sc.scrollTo({ top: 0 });
        else window.scrollTo({ top: 0 });
        return;
      }
      const targetEl = rootEl.querySelector<HTMLElement>(`[data-unit="${CSS.escape(scrollCmd.unitId)}"], [data-group="${CSS.escape(scrollCmd.unitId)}"]`);
      if (!targetEl) return;
      const r = targetEl.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      const box = sc ? sc.getBoundingClientRect() : { top: 0, height: window.innerHeight };
      const marginTop = parseFloat(getComputedStyle(targetEl).scrollMarginTop) || 16;
      const top = computeScrollTop(sc ? sc.scrollTop : window.scrollY, r.top, r.height, box.top, box.height, marginTop, scrollCmd.align ?? 'start');
      if (sc) sc.scrollTo({ top });
      else window.scrollTo({ top });
    };
    jumpTo();
  }, [active, root, scrollCmd]);

}
