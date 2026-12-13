/**
 * 진행 눈금(ScrollMap) 계산 — DOM 없이 테스트할 수 있게 숫자만 다룬다.
 * 눈금 자리는 "그 상자가 화면 위에 오도록 스크롤했을 때의 위치"로 잡는다.
 * 그래야 지나온 만큼 채운 선(here)과 눈금이 어긋나지 않고, 끝까지 내리면 모든 눈금을 지난다.
 */

/** 화면 위쪽 기준선 — 상자 머리가 이만큼 내려와 있으면 "지금 보는 상자" (readingScroll의 refY와 같은 셈) */
export const refLine = (viewHeight: number) => Math.min(96, Math.max(24, viewHeight * 0.2));

export type MapLayout = {
  /** 눈금마다 0~1 자리 */
  at: number[];
  /** 지나온 만큼 0~1 */
  here: number;
  /** 지금 보는 눈금 번호 (없으면 -1) */
  cur: number;
};

/**
 * @param tops 상자마다 스크롤 내용 맨 위에서 잰 머리 위치(px)
 * @param scrollTop 지금 스크롤 위치
 * @param maxScroll 끝까지 내렸을 때의 스크롤 위치 (0 이하면 스크롤할 게 없다)
 * @param viewHeight 보이는 칸 높이
 */
export function layoutMap(tops: readonly number[], scrollTop: number, maxScroll: number, viewHeight: number): MapLayout | null {
  if (maxScroll <= 0 || tops.length < 2) return null;
  const ref = refLine(viewHeight);
  const reach = (top: number) => Math.min(maxScroll, Math.max(0, top - ref));
  const at = tops.map((top) => reach(top) / maxScroll);
  const here = Math.min(1, Math.max(0, scrollTop / maxScroll));
  let cur = 0;
  // 같은 자리에 몰린 끝쪽 상자들(마지막 화면에 다 들어오는 짧은 단원들)도 끝까지 내리면 마지막 것이 지금 것
  for (let i = 0; i < tops.length; i++) if (reach(tops[i]!) <= scrollTop + 1) cur = i;
  return { at, here, cur };
}
