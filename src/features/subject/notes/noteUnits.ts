/**
 * 본문의 단원 상자·본문 블록 자리를 잰다 (본문 층 = .read 좌표). 포스트잇 놓은 자리(NotePlace) ↔ 화면 자리 바꾸기에 쓴다.
 * NoteBoard(그리기·옮기기)와 PenTool(새로 붙이기)이 같은 값을 쓰게 한 곳에서 잰다.
 */
import type { UnitBox } from './noteLayout';

export function measureUnits(el: HTMLElement, base = el.getBoundingClientRect()): UnitBox[] {
  const units: UnitBox[] = [];
  el.querySelectorAll<HTMLElement>('.read-box[data-unit]').forEach((u) => {
    if (!u.dataset.unit || !u.getClientRects().length) return;
    const r = u.getBoundingClientRect();
    const blocks: UnitBox['blocks'] = [];
    u.querySelectorAll<HTMLElement>('[data-mark-block]').forEach((b) => {
      const q = b.getBoundingClientRect();
      // 본문 블록만 (문제 글은 'quizId:part' 열쇠라 자리 기준으로 쓰지 않는다)
      if (b.dataset.markBlock && !b.dataset.markBlock.includes(':') && q.height > 0) blocks.push({ id: b.dataset.markBlock, top: q.top - base.top, bottom: q.bottom - base.top });
    });
    units.push({ id: u.dataset.unit, left: r.left - base.left, top: r.top - base.top, width: r.width, bottom: r.bottom - base.top, blocks });
  });
  return units;
}
