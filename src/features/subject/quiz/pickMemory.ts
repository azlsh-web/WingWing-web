/**
 * 문제 패널에서 고른 값 — 유형마다, 과목마다 이 브라우저에 기억한다 (사용자 2026-11-27).
 * 두 번째부터는 지난 값이 다 펼쳐진 채 떠서 [시작]만 누르면 된다. 계정에 저장해 기기끼리 잇는 건 6단계(이어서).
 */
import type { Id } from '../../../types/schema';
import type { RailFormat } from '../railFormat';
import { isBook, isBucket, type Book, type Bucket } from './books';

export type PickMemory = { scopeIds: Id[]; book?: Book; bucket?: Bucket; openBook?: boolean };

const key = (subjectId: Id, format: RailFormat) => `wingwing.quizPick.${subjectId}.${format}`;

export function loadPick(subjectId: Id, format: RailFormat): PickMemory | null {
  try {
    const raw = localStorage.getItem(key(subjectId, format));
    if (!raw) return null;
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!Array.isArray(v.scopeIds) || !v.scopeIds.every((x) => typeof x === 'string')) return null;
    return {
      scopeIds: v.scopeIds as Id[],
      ...(isBook(v.book) && { book: v.book }),
      ...(isBucket(v.bucket) && { bucket: v.bucket }),
      ...(typeof v.openBook === 'boolean' && { openBook: v.openBook }),
    };
  } catch { return null; }
}

export function savePick(subjectId: Id, format: RailFormat, m: PickMemory) {
  try { localStorage.setItem(key(subjectId, format), JSON.stringify(m)); } catch { /* 기억 못 해도 지금 고른 값은 그대로 */ }
}

/** 📒 오답노트 판에서 고른 범위 — 과목마다 (처음엔 보던 장, 다음부턴 지난 값) */
const notesKey = (subjectId: Id) => `wingwing.notesScope.${subjectId}`;
export function loadNotesScope(subjectId: Id): Id[] | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(notesKey(subjectId)) ?? 'null');
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v as Id[] : null;
  } catch { return null; }
}
export function saveNotesScope(subjectId: Id, scopeIds: Id[]) {
  try { localStorage.setItem(notesKey(subjectId), JSON.stringify(scopeIds)); } catch { /* 기억 못 해도 지금 고른 값은 그대로 */ }
}
