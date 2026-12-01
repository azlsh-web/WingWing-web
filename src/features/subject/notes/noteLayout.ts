/**
 * 포스트잇 자리 계산 (DOM 없이 숫자만 — 테스트할 수 있게).
 * 예전 문구 포스트잇의 아이콘: 문구 첫 글자 왼쪽. 같은 줄에서 아이콘끼리 겹치면 오른쪽으로 비켜 놓는다.
 * 한 아이콘에 여러 장이면 펼칠 때 겹치지 않게 아래로 비켜 쌓는다.
 */
import type { NotePlace } from '../../../types/schema';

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
 * ── 포스트잇 자리는 하나(P) — 2026-11-30 사용자 규칙
 * 접힌 아이콘의 왼쪽 위 = 펼친 종이의 왼쪽 위 = P. 아이콘·종이를 끌어 놓으면 놓은 왼쪽 위가 새 P.
 * 무엇이든 칸 가장자리에서 ROOM만큼 띄운다(딱 붙으면 답답하다). 못 들어가면 그만큼만 안쪽으로 밀어 보여 준다.
 * 아래 함수를 아이콘·종이·끌기·새로 붙이기가 모두 같이 쓴다 — 따로 계산하지 않는다.
 */
export const ROOM = 16;
/** 접힌 아이콘의 보이는 종이 크기 (NotePin.css: 32px 누르는 칸 안쪽 8px씩) */
export const PIN_SIZE = 16;
export type Point = { x: number; y: number };
/** 아이콘·종이가 들어갈 칸 (본문 층 좌표). 가로는 개념 칸의 보이는 폭, 세로는 본문 전체(스크롤하면 같이 움직인다) */
export type Bounds = { left: number; top: number; right: number; bottom: number };

/** 한 축: [lo + room, hi - room] 안에 size만큼 들어가게. 칸보다 크면 앞쪽(lo + room)에 둔다 */
const fit = (v: number, size: number, lo: number, hi: number, room: number) => Math.max(lo + room, Math.min(v, hi - room - size));

/**
 * 왼쪽 위가 (x, y)이고 크기가 w×h인 것을 여유를 지켜 칸 안에 넣은 왼쪽 위.
 * room: 본문 px로 친 여유 — 글자 크기(zoom)가 걸려 있으면 화면에서 16px이 되게 ROOM / 배율을 넘긴다
 */
export function fitBox(x: number, y: number, w: number, h: number, b: Bounds, room = ROOM): Point {
  return { x: fit(x, w, b.left, b.right, room), y: fit(y, h, b.top, b.bottom, room) };
}

/** 펼친 종이 폭: 기본 폭, 좁은 화면은 양쪽 여유를 뺀 만큼 */
export const cardWidth = (max: number, b: Bounds, room = ROOM) => Math.max(0, Math.min(max, b.right - b.left - 2 * room));

/** (x, y)를 기준으로 삼을 단원 상자: 그 높이에 걸친 상자, 없으면 위아래로 가장 가까운 상자 */
export function nearestUnit<T extends { top: number; bottom: number }>(y: number, units: T[]): T | null {
  let best: T | null = null;
  let gap = Infinity;
  for (const u of units) {
    const d = y < u.top ? u.top - y : y > u.bottom ? y - u.bottom : 0;
    if (d < gap) { best = u; gap = d; }
  }
  return best;
}

/** 단원 상자와 그 안 본문 블록의 자리 (본문 층 좌표) — 놓은 자리(NotePlace)를 화면 자리로 바꿀 때 쓴다 */
export type UnitBox = { id: string; left: number; top: number; width: number; bottom: number; blocks: { id: string; top: number; bottom: number }[] };

/** 비율은 소수 6자리 — 긴 단원(수천 px)에서도 자리가 1px 넘게 어긋나지 않게 (서버도 같은 자리수) */
const ratio = (v: number, size: number) => (size > 0 ? Math.round((v / size) * 1e6) / 1e6 : 0);

/**
 * 화면 자리(P) → 놓은 자리: 가장 가까운 단원 상자의 비율 + 가장 가까운 본문 블록 안 세로 비율.
 * 비율로 적어 두면 PC·폰처럼 폭이 달라 글줄이 다시 접혀도 같은 문단 옆에 온다.
 */
export function toPlace(p: Point, units: UnitBox[]): NotePlace | null {
  const u = nearestUnit(p.y, units);
  if (!u) return null;
  const place: NotePlace = { node: u.id, x: ratio(p.x - u.left, u.width), y: ratio(p.y - u.top, u.bottom - u.top) };
  const b = nearestUnit(p.y, u.blocks);
  return b && b.bottom > b.top ? { ...place, block: b.id, by: ratio(p.y - b.top, b.bottom - b.top) } : place;
}

/** 놓은 자리 → 화면 자리(P). 블록이 없어졌으면 상자 비율로, 상자가 없으면 null(단원 제목 쪽으로) */
export function fromPlace(place: NotePlace, units: UnitBox[]): Point | null {
  const u = units.find((x) => x.id === place.node);
  if (!u || !Number.isFinite(place.x) || !Number.isFinite(place.y)) return null;
  const b = place.block && place.by != null && Number.isFinite(place.by) ? u.blocks.find((x) => x.id === place.block) : undefined;
  return {
    x: u.left + place.x * u.width,
    y: b ? b.top + place.by! * (b.bottom - b.top) : u.top + place.y * (u.bottom - u.top),
  };
}

/** 펼친 종이(top~bottom)가 보이는 칸(viewTop~viewBottom) 안에 여유 있게 들어오려면 스크롤할 거리 (+면 아래로) */
export function revealDelta(top: number, bottom: number, viewTop: number, viewBottom: number): number {
  const lo = viewTop + ROOM;
  const hi = viewBottom - ROOM;
  if (top < lo || bottom - top > hi - lo) return top - lo; // 종이가 칸보다 크면 위를 맞춘다(쓰는 칸이 보이게)
  if (bottom > hi) return bottom - hi;
  return 0;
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

/**
 * 개념 · 문제집 양옆 보기(PC): 개념 칸이 반으로 좁아져 아이콘이 글을 덮지 않게 왼쪽 바깥 여백 한 줄로 모은다 (사용자 2026-12-02).
 * 높이는 원래 자리 그대로, 겹치는 것만 아래로 민다(위에서부터). 놓은 자리(place)는 바꾸지 않는다 — 양옆을 끄면 제자리.
 */
export function stackInLane(pins: { key: string; y: number }[], gap = 4): Map<string, number> {
  const out = new Map<string, number>();
  let bottom = -Infinity;
  for (const p of [...pins].sort((a, b) => a.y - b.y || a.key.localeCompare(b.key))) {
    const y = Math.max(p.y, bottom + gap);
    out.set(p.key, y);
    bottom = y + PIN_SIZE;
  }
  return out;
}
