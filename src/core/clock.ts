/**
 * 앱 시계. 보드(board.html)가 "화요일 10:40 수업 중" 같은 장면을 재현하려고 시각을 옮길 수 있게 한 곳에 둔다.
 */
let offsetMs = 0;

/** 지금 시각을 iso로 옮긴다 (보드·개발용) */
export function setClock(iso: string) {
  const t = Date.parse(iso);
  if (!Number.isNaN(t)) offsetMs = t - Date.now();
}

export const clockNow = () => new Date(Date.now() + offsetMs);
