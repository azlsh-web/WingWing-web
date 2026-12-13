/**
 * 그림 크게 보기의 배율 (2026-12-13: Git 그림처럼 작은 원본은 크게 봐도 원본 크기 그대로라 폰에서 글씨가 안 읽혔다).
 * - 자리가 넉넉하면 화면에 맞춰 키운다(최대 ZOOM_MAX_UP배 — 더 키우면 캡처가 흐려진다).
 * - 작은 원본(폭 SMALL_FIG 이하)은 원본보다 작게 줄이지 않는다 — 화면을 넘으면 창 안에서 밀어 본다.
 * - 큰 원본(쪽 전체 캡처)은 화면에 맞추되 ZOOM_MIN배 아래로는 줄이지 않는다.
 */
export const ZOOM_MAX_UP = 2;
export const SMALL_FIG = 900;
export const ZOOM_MIN = 0.5;

export function zoomScale(width: number, height: number, boxWidth: number, boxHeight: number): number {
  if (!(width > 0 && height > 0 && boxWidth > 0 && boxHeight > 0)) return 1;
  const fit = Math.min(boxWidth / width, boxHeight / height);
  const floor = width <= SMALL_FIG ? 1 : ZOOM_MIN;
  return Math.max(floor, Math.min(fit, ZOOM_MAX_UP));
}
