/**
 * 문제집 카드는 화면 근처에 올 때 그린다 (2026-12-14 "또 느려졌다").
 * 왜: 문제가 1,300~1,700개로 늘자 문제집을 열 때 카드를 한꺼번에 만드느라 PC 6초 · 폰 12초 멈췄다(로컬 측정, 그중 계산 4.9초).
 * 아직 안 그린 자리는 그 유형 카드의 평균 높이만큼 빈 칸으로 둬 스크롤 길이 · 진행 눈금이 크게 어긋나지 않게 한다.
 * 스크롤 칸마다 IntersectionObserver 하나를 같이 쓴다 (카드마다 하나씩 만들지 않게).
 */

/** 위로는 조금, 아래로는 넉넉히 미리 그린다 — 위쪽 카드가 그려지며 높이가 바뀌면 보던 자리가 밀릴 수 있어서 */
const MARGIN = '800px 0px 1600px 0px';

type Watch = { io: IntersectionObserver; calls: Map<Element, () => void> };
const watches = new Map<Element | null, Watch>();

/** 실제로 스크롤하는 칸. 폰처럼 칸이 펼쳐져 창이 스크롤되면 null (ScrollMap과 같은 셈) */
function scrollRootOf(el: HTMLElement): HTMLElement | null {
  const sc = el.closest<HTMLElement>('.col-scroll');
  return sc && getComputedStyle(sc).overflowY !== 'visible' ? sc : null;
}

/** el이 화면 근처에 오면 onNear를 한 번 부른다. 돌려준 함수로 그만 본다 */
export function watchNear(el: HTMLElement, onNear: () => void): () => void {
  const root = scrollRootOf(el);
  let watch = watches.get(root);
  if (!watch) {
    const calls = new Map<Element, () => void>();
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const call = entry.isIntersecting ? calls.get(entry.target) : undefined;
        if (!call) continue;
        calls.delete(entry.target);
        io.unobserve(entry.target);
        call();
      }
    }, { root, rootMargin: MARGIN });
    watch = { io, calls };
    watches.set(root, watch);
  }
  const { io, calls } = watch;
  calls.set(el, onNear);
  io.observe(el);
  return () => {
    if (calls.delete(el)) io.unobserve(el);
    if (!calls.size) {
      io.disconnect();
      watches.delete(root);
    }
  };
}

/** 유형마다 처음 짐작 (PC 문제집 칸 너비 425px에서 잰 중간값, 2026-12-14) */
const FIRST_GUESS: Record<string, number> = { ox: 390, mc3: 410, mc4: 520, mc5: 590, short: 360 };
const sizes = new Map<string, { sum: number; n: number }>();

/** 그린 카드의 높이를 적어 둔다 — 아직 안 그린 같은 유형 카드의 빈 칸 높이로 쓴다 */
export function noteHeight(kind: string, height: number) {
  if (height <= 0) return;
  const size = sizes.get(kind) ?? { sum: 0, n: 0 };
  size.sum += height;
  size.n += 1;
  sizes.set(kind, size);
}

export function guessHeight(kind: string): number {
  const size = sizes.get(kind);
  return size ? Math.round(size.sum / size.n) : FIRST_GUESS[kind] ?? 450;
}
