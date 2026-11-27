/**
 * 스크롤 지킴이(개념 칸 · 풀이 칸) — 보던 자리는 손(터치·휠·키·스크롤바)이나 사용자가 누른 이동만 바꾼다.
 * 태블릿(갤럭시탭 크롬)에서 올려 둔 자리가 1~2초 뒤 저절로 되돌아갔다(사용자 2026-11-27). 원인을 하나씩 쫓지 않고 한곳에서 막는다:
 *  1) 앱이 스스로 옮기는 곳(☰ 목차 · 풀이 문제 단원 · 듣기 따라가기 · 나가면 읽던 자리)은 allowScroll()을 부르고 옮긴다
 *  2) 터치 기기에서 그 밖의 무엇이 옮기면 보던 블록으로 바로 되돌린다. PC는 찾기(Ctrl+F) 같은 브라우저 이동이 있어 그대로 둔다
 *  3) 그림이 늦게 뜨거나 글이 다시 흘러(확대·축소) 높이가 바뀌면 보던 블록을 같은 높이에 붙잡는다
 * 글을 쓰는 중(입력칸에 초점)에는 키보드가 칸을 보여 줘야 하니 비켜 준다.
 */

// 손을 뗀 뒤 얼마 동안 스크롤을 손이 한 것으로 보나 — 시간이 아니라 그려진 프레임 수로 센다.
// 큰 과목을 다시 그리느라 화면이 잠깐 멈추면 손으로 튕긴 스크롤의 이벤트가 늦게 오는데, 그걸 남의 이동으로 잘못 보지 않게
const AFTER_TOUCH = 24; // 약 0.4초
const AFTER_WHEEL = 18;
const AFTER_KEY = 60;
const AFTER_SCROLL = 15; // 튕긴 스크롤(관성)이 이어지는 동안은 매 프레임 다시 채워진다
const ALLOWED = 60; // 앱이 옮길 때 (부드럽게 옮기는 동안은 스크롤이 다시 채운다)

let touching = false;
let held = false; // 마우스·펜 단추를 누른 채 (스크롤바 끌기 · 글자 고르며 끌기)
let handFrames = 0; // 남은 프레임 동안 생기는 스크롤은 손이 한 것
let moveFrames = 0; // 손으로 한 스크롤이 지금 이어지는 중 (방금 탭한 것과 나눈다)
let loop = 0;

function run() {
  if (loop) return;
  const tick = () => {
    if (handFrames > 0) handFrames--;
    if (moveFrames > 0) moveFrames--;
    loop = handFrames > 0 || moveFrames > 0 ? requestAnimationFrame(tick) : 0;
  };
  loop = requestAnimationFrame(tick);
}
function bump(frames: number) { handFrames = Math.max(handFrames, frames); run(); }
function moved() { moveFrames = Math.max(moveFrames, 4); run(); }

/** 사용자가 누른 이동이다 — 이어지는 스크롤은 되돌리지 않는다. 개념 칸을 코드로 옮기기 직전에 부른다 */
export function allowScroll(frames = ALLOWED) { bump(frames); }

let watching = false;
function watchHands() {
  if (watching) return;
  watching = true;
  // 화면 어디를 만지든 손이다 — 투어 [다음] · 버튼을 누른 뒤 따라오는 이동도 사용자가 시킨 것
  const opts = { capture: true, passive: true } as const;
  window.addEventListener('touchstart', () => { touching = true; }, opts);
  const lift = (e: TouchEvent) => { if (e.touches.length === 0) { touching = false; bump(AFTER_TOUCH); } };
  window.addEventListener('touchend', lift, opts);
  window.addEventListener('touchcancel', lift, opts);
  window.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') held = true; }, opts);
  const up = (e: PointerEvent) => { if (e.pointerType !== 'touch' && held) { held = false; bump(AFTER_WHEEL); } };
  window.addEventListener('pointerup', up, opts);
  window.addEventListener('pointercancel', up, opts);
  window.addEventListener('wheel', () => bump(AFTER_WHEEL), opts);
  window.addEventListener('keydown', () => bump(AFTER_KEY), opts);
}

const byHand = () => touching || held || handFrames > 0;

function writing() {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement || (a instanceof HTMLElement && a.isContentEditable);
}

const scrolls = (el: Element) => /^(auto|scroll)$/.test(getComputedStyle(el).overflowY);
/** 개념을 실제로 스크롤하는 상자. 폰처럼 칸이 펼쳐져 창이 스크롤되면 문서 */
function conceptBox(root: HTMLElement): HTMLElement {
  const sc = root.closest<HTMLElement>('.col-scroll');
  return sc && scrolls(sc) ? sc : (document.scrollingElement as HTMLElement);
}
/** root 자신이나 가장 가까운 스크롤 상자 (풀이 칸처럼 칸 안의 칸이 스크롤될 때) */
export function nearestBox(root: HTMLElement): HTMLElement {
  for (let el: HTMLElement | null = root; el; el = el.parentElement) if (scrolls(el)) return el;
  return document.scrollingElement as HTMLElement;
}
const topOf = (sc: HTMLElement) => (sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top);

type Anchor = { node: Element | null; offset: number; top: number };

/** 화면 맨 위에 걸린 블록과 그 높이. 포스트잇·떠 있는 단추가 위에 있어도 그 밑의 블록을 찾는다 */
function measure(root: HTMLElement, sc: HTMLElement, block: string): Anchor {
  const top = topOf(sc);
  const at = (node: Element): Anchor => ({ node, offset: node.getBoundingClientRect().top - top, top: sc.scrollTop });
  // 풀이 중 비춘 항목(컨닝 · 오픈북 · 채점 뒤)이 화면에 있으면 그 항목을 붙잡는다 — 위 그림이 늦게 떠도 그 항목이 화면에서 밀려나지 않게.
  // 컨닝 중 나머지는 흐리고 눌리지 않게(pointer-events: none) 해 둬서 아래 elementsFromPoint로는 못 찾는다 (사용자 2026-11-27: 컨닝 때 전부 뿌옇게만 보임)
  const lit = root.querySelector('.quiz-peek-item');
  if (lit) {
    const q = lit.getBoundingClientRect();
    if (q.bottom > top && q.top < top + sc.clientHeight) return at(lit);
  }
  const r = root.getBoundingClientRect();
  const x = r.left + r.width / 2;
  for (let dy = 2; dy < 240; dy += 24) {
    for (const hit of document.elementsFromPoint(x, top + dy)) {
      const node = hit.closest(block);
      if (node && node !== root && root.contains(node)) return at(node);
    }
  }
  // 못 찾으면(누를 수 없게 흐린 블록뿐) 자리로 찾는다 — 스크롤 숫자만 붙잡으면 위가 길어질 때 보던 글이 밀려난다
  if (block !== '*') for (const node of root.querySelectorAll(block)) if (node.getBoundingClientRect().bottom > top + 1) return at(node);
  return { node: null, offset: 0, top: sc.scrollTop };
}

type Opts = {
  /** root를 스크롤하는 상자 (처음 값: 개념 칸, 폰은 문서) */
  box?: (root: HTMLElement) => HTMLElement;
  /** 붙잡을 블록 (처음 값: 펜을 칠하는 개념 블록). '*'면 맨 위에 보이는 아무 요소 */
  block?: string;
};

/** root(개념 본문 · 풀이 칸)의 스크롤을 지킨다. 돌려주는 함수로 멈춘다 */
export function keepScroll(root: HTMLElement, { box: boxOf = conceptBox, block = '[data-mark-block]' }: Opts = {}): () => void {
  watchHands();
  const touchFirst = window.matchMedia('(hover: none)');
  let anchor: Anchor | null = null;
  let mine: number | null = null; // 지킴이가 맞춰 놓은 자리 — 그 결과로 오는 스크롤 이벤트는 넘긴다

  const remember = () => { anchor = measure(root, boxOf(root), block); };
  const restore = () => {
    const sc = boxOf(root);
    if (!anchor) return remember();
    const to = anchor.node?.isConnected ? sc.scrollTop + anchor.node.getBoundingClientRect().top - topOf(sc) - anchor.offset : anchor.top;
    if (Math.abs(to - sc.scrollTop) < 1) return;
    mine = to;
    sc.scrollTop = to;
  };

  const onScroll = (e: Event) => {
    const sc = boxOf(root);
    if (e.target !== sc && !(sc === document.scrollingElement && e.target === document)) return;
    if (mine !== null && Math.abs(sc.scrollTop - mine) < 2) { mine = null; return; }
    mine = null;
    if (writing()) return remember();
    if (byHand()) {
      if (!touching && !held) bump(AFTER_SCROLL);
      moved();
      return remember();
    }
    // 손도 누른 이동도 아닌데 움직였다 — 터치 기기는 보던 블록으로 되돌린다
    if (touchFirst.matches) return restore();
    remember();
  };

  // 본문 높이가 바뀌면(그림이 뜸 · 펫쌤 켜고 끔 · 확대·축소로 글이 다시 흐름) 보던 블록을 같은 높이에.
  // 손으로 스크롤하는 동안은 브라우저에 맡긴다(관성을 끊지 않게). 바뀌면서 블록이 새로 그려졌으면 새 블록으로 다시 잰다
  const ro = new ResizeObserver(() => {
    if (touching || held || moveFrames > 0 || writing()) return remember();
    if (anchor?.node && !anchor.node.isConnected) return remember();
    restore();
  });

  // root가 스크롤 상자 자신이면(풀이 칸) 크기가 그대로라, 안에 든 것들의 높이를 본다 — 문제가 바뀌어 새로 들어온 것도
  const watchKids = () => { for (const kid of root.children) ro.observe(kid); };
  const mo = new MutationObserver(watchKids);
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  ro.observe(root);
  watchKids();
  mo.observe(root, { childList: true });
  remember();
  return () => {
    document.removeEventListener('scroll', onScroll, { capture: true });
    ro.disconnect();
    mo.disconnect();
  };
}
