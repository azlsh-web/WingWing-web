/**
 * 포스트잇 화면 상태 — 여는 곳(밑줄·펜툴·단원 제목 📝＋)과 그리는 곳(NoteBoard)이 서로 다른 컴포넌트라 작은 저장소로 잇는다.
 * - 펼침·끌어 옮긴 자리: 포스트잇마다 이 기기에 기억한다(브라우저 저장소). 처음 보는 포스트잇은 접힌 채.
 * - 새로 쓰는 포스트잇(draft): 적기 전에는 저장하지 않는다. 다 적고 벗어나면 저장되고, 펼친 채·같은 자리로 이어진다.
 * - 앞뒤 순서: 마지막에 만진 포스트잇이 맨 위.
 */
import { useSyncExternalStore } from 'react';
import type { Id, MarkColor, NoteAnchor } from '../../../types/schema';
import { PEN_COLORS } from './pen';

const store = <T,>(initial: T) => {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  return {
    get: () => value,
    set: (next: T) => { value = next; listeners.forEach((l) => l()); },
    use: () => useSyncExternalStore(subscribe, () => value),
  };
};

// ── 펼침·자리 (포스트잇 id → 상태). dx·dy는 기본 자리에서 끌어 옮긴 만큼
/** 박스 왼쪽 위에서 누른 거리. 이전에 저장한 좌표는 unit 없이 박스 크기에 대한 비율로 들어 있다. */
export type NotePosition = { x: number; y: number; unit?: 'px' };
export type NoteUi = {
  open?: boolean;
  dx?: number;
  dy?: number;
  position?: NotePosition;
  pinOffset?: { x: number; y: number };
};
const UI_KEY = 'wingwing:postit-ui';
const loadUi = (): Record<string, NoteUi> => {
  try { return JSON.parse(localStorage.getItem(UI_KEY) ?? '{}') as Record<string, NoteUi>; } catch { return {}; }
};
const ui = store<Record<string, NoteUi>>(loadUi());
const saveUi = (next: Record<string, NoteUi>) => {
  ui.set(next);
  try { localStorage.setItem(UI_KEY, JSON.stringify(next)); } catch { /* 저장 못 해도 이번에는 쓴다 */ }
};
export const useNoteUi = ui.use;
export const getNoteUi = ui.get;
export const setNoteUi = (id: string, patch: NoteUi) => saveUi({ ...ui.get(), [id]: { ...ui.get()[id], ...patch } });
/** 접힌 자리부터 다시 펼칠 수 있게 종이를 따로 끌었던 거리는 지운다. */
export function moveNotePins(ids: string[], x: number, y: number) {
  const next = { ...ui.get() };
  for (const id of ids) next[id] = { ...next[id], dx: undefined, dy: undefined, pinOffset: { x, y } };
  saveUi(next);
}
/** 여러 장을 한꺼번에 접거나 편다 (단원 📝, 밑줄 누르기) */
export const setNotesOpen = (ids: string[], open: boolean) => {
  const next = { ...ui.get() };
  for (const id of ids) next[id] = { ...next[id], open };
  saveUi(next);
};
/**
 * 접기·펴기를 눈에 보이게: 펼 때는 종이가 아이콘 자리에서 커져 나오고, 접을 때는 아이콘 쪽으로 줄어들어 들어간 뒤 접힌다.
 * 'in'·'out'은 그 움직임이 도는 동안만 붙는다(처음 열 때 기억된 펼침은 움직이지 않는다). 움직임 줄이기면 바로 바뀐다
 */
export const NOTE_MOTION_MS = 300;
const motion = store<Record<string, 'in' | 'out'>>({});
export const useNoteMotion = motion.use;
const timers = new Map<string, number>();
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const setMotion = (ids: string[], m: 'in' | 'out' | null) => {
  const next = { ...motion.get() };
  for (const id of ids) { if (m) next[id] = m; else delete next[id]; }
  motion.set(next);
};
/** 펴기·접기는 모두 여기로 (아이콘·— 접기·단원 📝·밑줄 누르기) */
export function toggleNotes(ids: string[], open: boolean) {
  for (const id of ids) { window.clearTimeout(timers.get(id)); timers.delete(id); }
  if (reduceMotion()) { setMotion(ids, null); setNotesOpen(ids, open); return; }
  if (open) {
    setNotesOpen(ids, true);
    setMotion(ids, 'in');
  } else {
    const shown = ids.filter((id) => ui.get()[id]?.open);
    if (!shown.length) { setNotesOpen(ids, false); return; }
    setMotion(shown, 'out');
  }
  // 움직임이 끝나면: 접기는 그때 실제로 접고, 둘 다 표시를 뗀다
  const t = window.setTimeout(() => {
    if (!open) setNotesOpen(ids, false);
    setMotion(ids, null);
    for (const id of ids) timers.delete(id);
  }, NOTE_MOTION_MS);
  for (const id of ids) timers.set(id, t);
}
export const forgetNoteUi = (id: string) => {
  const next = { ...ui.get() };
  delete next[id];
  saveUi(next);
};

// ── 새로 쓰는 포스트잇 (한 번에 하나)
/** token: 새 칸마다 다른 번호 — 앞 칸을 저장하는 사이 새 칸이 열려도 앞 칸이 새 칸을 닫지 않게 */
export type NoteDraft = { token: number; nodeId: Id; position?: NotePosition; color: MarkColor; dx?: number; dy?: number };
const draft = store<NoteDraft | null>(null);
let tokens = 0;
export const useNoteDraft = draft.use;
export const getNoteDraft = draft.get;
/** color: 펜툴에서 고른 색으로 열 때. 없으면 마지막에 쓴 포스트잇 색 */
export const startNoteDraft = (at: { nodeId: Id; position?: NotePosition; color?: MarkColor }) => {
  // 쓰던 포스트잇이 있으면 먼저 벗어나 저장시킨다 (새 칸이 그 칸을 지우기 전에)
  const a = document.activeElement;
  if (a instanceof HTMLElement && a.closest('.note-layer')) a.blur();
  draft.set({ ...at, token: ++tokens, color: at.color ?? lastColor() });
};
export const patchNoteDraft = (patch: Partial<NoteDraft>) => { const d = draft.get(); if (d) draft.set({ ...d, ...patch }); };
/** token을 주면 그 칸일 때만 닫는다 */
export const endNoteDraft = (token?: number) => { if (token === undefined || draft.get()?.token === token) draft.set(null); };
/** 새 포스트잇 칸의 id 대신 쓰는 열쇠 (앞뒤 순서·끌기) */
export const DRAFT_ID = 'draft';

// ── 마지막에 고른 종이 색: 다음 새 포스트잇도 그 색으로
const COLOR_KEY = 'wingwing:postit-color';
export const lastColor = (): MarkColor => {
  try {
    const c = localStorage.getItem(COLOR_KEY);
    return PEN_COLORS.includes(c as MarkColor) ? (c as MarkColor) : 'yellow';
  } catch { return 'yellow'; }
};
export const rememberColor = (c: MarkColor) => { try { localStorage.setItem(COLOR_KEY, c); } catch { /* 이번에만 */ } };

// ── 앞뒤 순서: 뒤에 있을수록 위
const front = store<string[]>([]);
export const useNoteFront = front.use;
export const bringNoteToFront = (id: string) => {
  const list = front.get();
  if (list[list.length - 1] === id) return;
  front.set([...list.filter((x) => x !== id), id]);
};

// ── 지금 보는 포스트잇: 마우스를 올린 것(쉼표로 이은 id — 아이콘 하나에 여러 장)·고치는 것.
//    그 문구를 진하게 칠하고(NoteAnchors), 그 문구를 덮은 다른 포스트잇은 흐려져 비켜 준다(NoteBoard)
const hot = store('');
export const useNoteHot = hot.use;
export const setNoteHot = (ids: string) => { if (hot.get() !== ids) hot.set(ids); };
const editing = store<string | null>(null);
export const useNoteEditing = editing.use;
export const setNoteEditing = (id: string) => editing.set(id);
export const clearNoteEditing = (id: string) => { if (editing.get() === id) editing.set(null); };

export const sameAnchor = (a: NoteAnchor, b: { blockId?: Id; quote?: string; occurrence?: number }) =>
  a.blockId === b.blockId && a.quote === b.quote && a.occurrence === b.occurrence;
