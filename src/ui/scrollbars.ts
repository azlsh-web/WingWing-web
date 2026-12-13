// 스크롤바는 마우스를 그 스크롤바 자리(오른쪽·아래 가장자리)에 갖다 댈 때만 보인다.
// CSS의 :hover 는 상자 전체에 걸려 페이지 스크롤바가 늘 보이게 되므로, 가장자리만 따로 잡는다.
// 색은 tokens.css 의 [data-scroll-show] 규칙이 정한다. 새 화면은 따로 할 일 없음.

const ZONE = 16; // 가장자리에서 이만큼(px) 안이면 "갖다 댐"

function canScroll(el: Element, axis: 'x' | 'y'): boolean {
  const isRoot = el === document.documentElement;
  const more = axis === 'y' ? el.scrollHeight > el.clientHeight : el.scrollWidth > el.clientWidth;
  if (!more) return false;
  if (isRoot) return true;
  const o = getComputedStyle(el)[axis === 'y' ? 'overflowY' : 'overflowX'];
  return o === 'auto' || o === 'scroll';
}

// 포인터 아래에서 위로 올라가며, 포인터가 스크롤바 자리에 있는 첫 스크롤 상자를 찾는다
function scrollerAt(x: number, y: number): Element | null {
  let el: Element | null = document.elementFromPoint(x, y) ?? document.documentElement;
  if (el.closest('.smap-rail')) return null; // 진행 눈금 위에서는 스크롤바를 겹쳐 띄우지 않는다
  while (el) {
    const r = el === document.documentElement
      ? { right: window.innerWidth, bottom: window.innerHeight, left: 0, top: 0 }
      : el.getBoundingClientRect();
    const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    if (inside) {
      if (x >= r.right - ZONE && canScroll(el, 'y')) return el;
      if (y >= r.bottom - ZONE && canScroll(el, 'x')) return el;
    }
    el = el.parentElement;
  }
  return null;
}

export function watchScrollbars(): void {
  let shown: Element | null = null;
  const set = (next: Element | null) => {
    if (next === shown) return;
    shown?.removeAttribute('data-scroll-show');
    next?.setAttribute('data-scroll-show', '');
    shown = next;
  };
  // 마우스 움직임마다 요소를 거슬러 올라가며 재면 펜으로 끌 때 버벅였다(2026-12-01) — 화면 한 장마다 마지막 자리만 잰다
  let last: PointerEvent | null = null;
  let frame = 0;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return; // 터치는 브라우저 기본(스크롤할 때만 잠깐 보임)
    last = e;
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const p = last!;
      if (p.buttons !== 0 && shown) return; // 스크롤바를 끌어 옮기는 동안 가장자리를 벗어나도 사라지지 않게
      set(scrollerAt(p.clientX, p.clientY));
    });
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => set(null));
}
