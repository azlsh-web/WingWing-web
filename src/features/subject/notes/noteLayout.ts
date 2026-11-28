/**
 * 포스트잇 자리 계산 (DOM 없이 숫자만 — 테스트할 수 있게).
 * 아이콘: 포스트잇을 단 문구 첫 글자의 왼쪽 위. 같은 줄에서 아이콘끼리 겹치면 오른쪽으로 비켜 놓는다.
 * 펼친 포스트잇: 문구 바로 아래, 첫 글자 쪽에서 시작하고, 끌어 옮긴 만큼(dx·dy) 움직인다. 본문 칸 밖으로는 나가지 않는다.
 * 끌지 않은 포스트잇끼리는 겹치지 않게 아래로 비켜 쌓는다.
 */

/** 아이콘을 누르는 자리 (그림은 13px) */
export const PIN = 22;

/** 같은 줄(세로로 PIN보다 가까움)에서 앞 아이콘과 가로로 겹치면 그 오른쪽으로 민다. 위에서부터, 왼쪽부터 */
export function spreadPins(pins: { key: string; x: number; y: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  const placed: { x: number; y: number }[] = [];
  const step = PIN - 4;
  for (const p of [...pins].sort((a, b) => a.y - b.y || a.x - b.x || a.key.localeCompare(b.key))) {
    let x = p.x;
    for (let moved = true; moved;) {
      moved = false;
      for (const q of placed) {
        if (Math.abs(q.y - p.y) < PIN && Math.abs(q.x - x) < step) { x = q.x + step; moved = true; }
      }
    }
    placed.push({ x, y: p.y });
    out.set(p.key, x);
  }
  return out;
}

/**
 * 펼친 포스트잇의 왼쪽 위 자리 (본문 칸 기준).
 * anchorX: 끌지 않았을 때의 왼쪽 끝(문구 첫 글자 쪽), homeTop: 끌지 않았을 때의 위 끝, width: 포스트잇 폭, area: 본문 칸 폭.
 */
export function cardSpot(anchorX: number, homeTop: number, width: number, area: number, dx = 0, dy = 0): { left: number; top: number } {
  return { left: Math.min(Math.max(anchorX + dx, 0), Math.max(area - width, 0)), top: Math.max(homeTop + dy, 0) };
}

/** 눌린 자리에서 오른쪽으로 펴고, 공간이 부족하면 왼쪽이나 양쪽으로 펼친다. */
export function pinnedCardLeft(x: number, width: number, left: number, right: number): number {
  if (x + width <= right) return Math.max(x, left);
  if (x - width >= left) return Math.min(x, right) - width;
  return Math.max(left, Math.min(x - width / 2, right - width));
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
