/**
 * 본문의 단원 상자·본문 블록 자리를 잰다 (본문 층 = .read 좌표). 포스트잇 놓은 자리(NotePlace) ↔ 화면 자리 바꾸기에 쓴다.
 * NoteBoard(그리기·옮기기)와 PenTool(새로 붙이기)이 같은 값을 쓰게 한 곳에서 잰다.
 *
 * 글자 크기 설정은 개념 칸 본문에 CSS zoom으로 걸린다(settings.css). 화면에서 잰 값(getBoundingClientRect·마우스 좌표)은
 * 확대된 px이고, 본문 안 포스트잇의 left·top·translate는 확대 전 px이다 → 화면 값은 zoomOf로 나눠 본문 px로 바꿔 쓴다.
 * (안 나누면 글자를 줄였을 때 포스트잇이 가장자리까지 못 가고 일찍 멈췄다 — 사용자 2026-11-30)
 */
import type { UnitBox } from './noteLayout';

/** 요소에 걸린 확대 배율 (조상의 zoom까지 곱한 값) */
export function zoomOf(el: Element | null): number {
  if (!el) return 1;
  const z = (el as Element & { currentCSSZoom?: number }).currentCSSZoom;
  return typeof z === 'number' && z > 0 ? z : 1;
}

/** 화면 상자 → 본문 층(base 왼쪽 위) 기준 본문 px */
export const local = (r: { left: number; top: number; right: number; bottom: number }, base: DOMRect, z: number) =>
  ({ left: (r.left - base.left) / z, top: (r.top - base.top) / z, right: (r.right - base.left) / z, bottom: (r.bottom - base.top) / z });

export function measureUnits(el: HTMLElement, base = el.getBoundingClientRect(), z = zoomOf(el)): UnitBox[] {
  const units: UnitBox[] = [];
  el.querySelectorAll<HTMLElement>('.read-box[data-unit]').forEach((u) => {
    if (!u.dataset.unit || !u.getClientRects().length) return;
    const r = u.getBoundingClientRect();
    const blocks: UnitBox['blocks'] = [];
    u.querySelectorAll<HTMLElement>('[data-mark-block]').forEach((b) => {
      const q = b.getBoundingClientRect();
      // 본문 블록만 (문제 글은 'quizId:part' 열쇠라 자리 기준으로 쓰지 않는다)
      if (b.dataset.markBlock && !b.dataset.markBlock.includes(':') && q.height > 0) {
        const at = local(q, base, z);
        blocks.push({ id: b.dataset.markBlock, top: at.top, bottom: at.bottom });
      }
    });
    const at = local(r, base, z);
    units.push({ id: u.dataset.unit, left: at.left, top: at.top, width: at.right - at.left, bottom: at.bottom, blocks });
  });
  return units;
}
