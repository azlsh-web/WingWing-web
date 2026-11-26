/**
 * 포스트잇 자리 계산 (DOM 없이 숫자만 — 테스트할 수 있게).
 * 깃발: 상자 오른쪽 가장자리에 문구 줄 높이로. 같은 상자 안에서 겹치면 아래로 비켜 쌓는다.
 * 펼친 포스트잇: 깃발 바로 왼쪽(상자 위)에 붙고, 끌어 옮긴 만큼(dx·dy) 움직인다. 본문 칸 밖으로는 나가지 않는다.
 * 끌지 않은 포스트잇끼리는 겹치지 않게 아래로 비켜 쌓는다.
 */

export const FLAG_W = 14;
export const FLAG_H = 20;
const FLAG_GAP = 3;
/** 깃발이 상자 밖으로 삐져나오는 폭 (나머지는 상자 위에 걸친다) */
export const FLAG_OUT = 6;

export type FlagSpot = { id: string; group: string; y: number };

/** 같은 group(상자) 안에서 위에서부터 차례로, 앞 깃발과 겹치면 아래로 민다. 입력 순서와 상관없이 y가 작은 것부터 */
export function stackFlags(spots: FlagSpot[]): Map<string, number> {
  const out = new Map<string, number>();
  const groups = new Map<string, FlagSpot[]>();
  for (const s of spots) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  for (const list of groups.values()) {
    let next = -Infinity;
    for (const s of [...list].sort((a, b) => a.y - b.y || a.id.localeCompare(b.id))) {
      const top = Math.max(s.y, next);
      out.set(s.id, top);
      next = top + FLAG_H + FLAG_GAP;
    }
  }
  return out;
}

/**
 * 펼친 포스트잇의 왼쪽 위 자리 (본문 칸 기준).
 * flagX: 깃발 왼쪽 끝(포스트잇은 그 바로 왼쪽), homeTop: 끌지 않았을 때의 위 끝, width: 포스트잇 폭, area: 본문 칸 폭.
 */
export function cardSpot(flagX: number, homeTop: number, width: number, area: number, dx = 0, dy = 0): { left: number; top: number } {
  const left = flagX - 4 - width + dx;
  return { left: Math.min(Math.max(left, 0), Math.max(area - width, 0)), top: Math.max(homeTop + dy, 0) };
}

/** 펼친 포스트잇끼리 겹치지 않게: 같은 상자에서 위 포스트잇 아래 끝보다 위면 그 아래로 민다 (끌어 옮긴 것은 넣지 않는다) */
export function cascadeCards(cards: { id: string; group: string; top: number; height: number }[], gap = 6): Map<string, number> {
  const out = new Map<string, number>();
  const groups = new Map<string, typeof cards>();
  for (const c of cards) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  for (const list of groups.values()) {
    let bottom = -Infinity;
    for (const c of list) { // 들어온 순서(위에서부터 정렬해 넘긴다)
      const top = Math.max(c.top, bottom + gap);
      out.set(c.id, top);
      bottom = top + c.height;
    }
  }
  return out;
}
