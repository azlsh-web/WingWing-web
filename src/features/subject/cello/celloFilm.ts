/**
 * 빈칸 = 셀로판지 판 계산 (그리기 · 이벤트는 Cello.tsx, 사용자 2026-11-27 · 설계 지도 F8).
 * 핵심어는 판 색 글자, 판 아래로 든 것만 안 보인다. 색 섞기 CSS(브라우저마다 다름) 대신 핵심어 자리를 판 자리와 비교해 숨긴다.
 * 자리는 개념 칸 기준 px: 핵심어 줄은 내용 좌표(스크롤 포함, 잴 때 한 번), 판은 칸에 보이는 자리(스크롤과 상관없음).
 * 고른 색과 판 자리는 이 기기(브라우저)에만 기억한다.
 */
import type { Id } from '../../../types/schema';

export const CELLO_COLORS = ['red', 'green', 'blue', 'orange'] as const;
export type CelloColor = (typeof CELLO_COLORS)[number];
export const CELLO_LABEL: Record<CelloColor, string> = { red: '빨강', green: '초록', blue: '파랑', orange: '주황' };
export const isCelloColor = (v: unknown): v is CelloColor => typeof v === 'string' && (CELLO_COLORS as readonly string[]).includes(v);

/** 판 높이 = 개념 칸 높이의 이만큼 (PC 1/2 · 폰 2/5 — 처음 1/4 · 1/5에서 사용자 2026-11-28 "높이 2배") */
export const PANEL_SHARE = { pc: 1 / 2, phone: 2 / 5 } as const;
/** 판이 너무 작아지지 않게 (px) */
export const PANEL_MIN = 96;
/** 처음 판 자리: 칸 위에서 이만큼 내려온 곳 */
export const DEFAULT_SPOT = 0.25;
/** 핵심어 한 줄이 판에 이만큼(줄 높이 비율) 넘게 덮이면 그 핵심어 전체를 숨긴다 — 답이 반쯤 보이지 않게 */
export const HIDE_SHARE = 1 / 3;

export function panelHeight(paneHeight: number, phone: boolean): number {
  const h = Math.round(paneHeight * (phone ? PANEL_SHARE.phone : PANEL_SHARE.pc));
  return Math.max(0, Math.min(paneHeight, Math.max(PANEL_MIN, h)));
}

/**
 * 판 위쪽 자리를 칸 안으로 (판이 칸 밖으로 나가지 않게).
 * reserve = 판 위에 붙은 도구줄 높이 — 도구줄까지 칸 안에 들게 판은 그만큼 아래에서부터 놓인다
 */
export function clampTop(top: number, height: number, paneHeight: number, reserve = 0): number {
  return Math.min(Math.max(reserve, paneHeight - height), Math.max(reserve, top));
}

/** 판 높이 — 도구줄 자리를 뺀 칸 안에 들게 */
export function fitHeight(height: number, paneHeight: number, reserve = 0): number {
  return Math.max(0, Math.min(height, paneHeight - reserve));
}

/** 기억한 자리(칸 높이 비율) → px. 없으면 처음 자리 */
export function topFromSpot(spot: number | null, height: number, paneHeight: number, reserve = 0): number {
  return clampTop(Math.round((spot ?? DEFAULT_SPOT) * paneHeight), height, paneHeight, reserve);
}
export const spotFromTop = (top: number, paneHeight: number) => (paneHeight > 0 ? top / paneHeight : DEFAULT_SPOT);

/** 개념 칸 기준 네모 (px) */
export type Box = { top: number; bottom: number; left: number; right: number };

/** 핵심어 한 줄(내용 좌표)이 판(보이는 자리) 아래에 드나 — 지금 스크롤 자리에서 */
export function lineUnder(line: Box, panel: Box, scrollTop: number): boolean {
  const top = line.top - scrollTop;
  const bottom = line.bottom - scrollTop;
  const height = bottom - top;
  if (height <= 0) return false;
  const overlapX = Math.min(line.right, panel.right) - Math.max(line.left, panel.left);
  const overlapY = Math.min(bottom, panel.bottom) - Math.max(top, panel.top);
  return overlapX > 0 && overlapY >= height * HIDE_SHARE;
}

/** 핵심어마다(줄 여러 개일 수 있다) 숨길지. 한 줄이라도 판 아래면 그 핵심어 전체를 숨긴다 */
export function underPanel(words: Box[][], panel: Box, scrollTop: number): boolean[] {
  return words.map((lines) => lines.some((l) => lineUnder(l, panel, scrollTop)));
}

/** 판 위 짧은 누르기(탭)인가 — 이만큼(px) 안에서 떨리고, 이만큼(ms) 안에 뗐으면 탭. 판 끌기 · 스크롤과 나눈다 */
export const TAP_SLOP = 6;
export const TAP_MS = 500;
export function isTap(movedPx: number, elapsedMs: number): boolean {
  return movedPx <= TAP_SLOP && elapsedMs <= TAP_MS;
}

// ── 이 기기에 기억: 색(과목마다), 판 자리(기기 하나)
const pickKey = (subjectId: Id) => `wingwing.celloPick.${subjectId}`;

function readPick(subjectId: Id): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(pickKey(subjectId)) ?? 'null');
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch { return null; }
}

export function loadCelloColor(subjectId: Id): CelloColor {
  const color = readPick(subjectId)?.color;
  return isCelloColor(color) ? color : 'red';
}

export function saveCelloColor(subjectId: Id, color: CelloColor): void {
  // 예전 범위 정보가 들어 있는 객체에서도 색만 바꾼다.
  try { localStorage.setItem(pickKey(subjectId), JSON.stringify({ ...readPick(subjectId), color })); } catch { /* 기억 못 해도 지금 고른 색은 그대로 */ }
}

const SPOT_KEY = 'wingwing:cello-spot';
export function loadCelloSpot(): number | null {
  try {
    const v = Number(localStorage.getItem(SPOT_KEY));
    return localStorage.getItem(SPOT_KEY) !== null && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
  } catch { return null; }
}
export function saveCelloSpot(spot: number) {
  try { localStorage.setItem(SPOT_KEY, String(Math.min(1, Math.max(0, spot)))); } catch { /* 기억 못 해도 지금 자리는 그대로 */ }
}
