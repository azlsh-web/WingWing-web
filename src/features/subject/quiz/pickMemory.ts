/**
 * 문제 패널에서 고른 값 — 유형마다, 과목마다 (사용자 2026-11-27).
 * 두 번째부터는 지난 값이 다 펼쳐진 채 떠서 [시작]만 누르면 된다. 6단계부터 계정에 둔다(quiz/resume.ts의 useQuizResume) —
 * 여기 남은 브라우저 저장값(wingwing.quizPick.*)은 옛 값이라 처음 한 번 읽어 계정으로 옮기고 지운다.
 */
import type { Id } from '../../../types/schema';
import type { RailFormat } from '../railFormat';
import { isBook, isBucket, type Book, type Bucket } from './books';

export type PickMemory = { scopeIds: Id[]; book?: Book; bucket?: Bucket; openBook?: boolean };

/** 저장된 값(브라우저 · 계정) → 고른 값. 모양이 틀린 칸은 버리고, 범위가 틀리면 없는 것으로 */
export function toPickMemory(raw: unknown): PickMemory | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  if (!Array.isArray(v.scopeIds) || !v.scopeIds.every((x) => typeof x === 'string')) return null;
  return {
    scopeIds: v.scopeIds as Id[],
    ...(isBook(v.book) && { book: v.book }),
    ...(isBucket(v.bucket) && { bucket: v.bucket }),
    ...(typeof v.openBook === 'boolean' && { openBook: v.openBook }),
  };
}

const key = (subjectId: Id, format: RailFormat) => `wingwing.quizPick.${subjectId}.${format}`;

/** 옛 브라우저 저장값 (5단계까지) — 계정으로 옮길 때만 읽는다 */
export function loadLegacyPick(subjectId: Id, format: RailFormat): PickMemory | null {
  try {
    const raw = localStorage.getItem(key(subjectId, format));
    return raw ? toPickMemory(JSON.parse(raw)) : null;
  } catch { return null; }
}
export function dropLegacyPick(subjectId: Id, format: RailFormat) {
  try { localStorage.removeItem(key(subjectId, format)); } catch { /* 못 지워도 다음에 또 옮기지 않는다(계정 줄이 있으면 버림) */ }
}

const roundKey = (subjectId: Id, format: RailFormat) => 'wingwing.quizRound.' + subjectId + '.' + format;

/** 계정의 문제 범위와 풀던 문항은 서버에, 고른 차수 표시는 이 브라우저에 기억한다. */
export function loadBookRound(subjectId: Id, format: RailFormat): Book | undefined {
  try {
    const book = localStorage.getItem(roundKey(subjectId, format));
    return isBook(book) && book.startsWith('author:') ? book : undefined;
  } catch { return undefined; }
}

export function saveBookRound(subjectId: Id, format: RailFormat, book?: Book) {
  try {
    if (book?.startsWith('author:')) localStorage.setItem(roundKey(subjectId, format), book);
    else localStorage.removeItem(roundKey(subjectId, format));
  } catch { /* 저장하지 못해도 열린 화면은 그대로 */ }
}

/** 📒 오답노트 판에서 고른 범위 — 과목마다 이 브라우저에 (처음엔 보던 장, 다음부턴 지난 값). 처음 값일 뿐이라 계정에 두지 않는다(Lead 2026-11-27) */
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

/** 📒 풀이 방식 [클로즈북 | 오픈북] — 과목마다 이 브라우저에. 고른 적 없으면 null(= 다가오는 시험 설정, C9 제안 7 · 2026-11-28) */
const notesBookKey = (subjectId: Id) => `wingwing.notesOpenBook.${subjectId}`;
export function loadNotesOpenBook(subjectId: Id): boolean | null {
  try {
    const v = localStorage.getItem(notesBookKey(subjectId));
    return v === '1' ? true : v === '0' ? false : null;
  } catch { return null; }
}
export function saveNotesOpenBook(subjectId: Id, openBook: boolean) {
  try { localStorage.setItem(notesBookKey(subjectId), openBook ? '1' : '0'); } catch { /* 기억 못 해도 지금 고른 값은 그대로 */ }
}

const PAPER_KEY = 'wingwing.quizPaper';

export function loadQuizPaper() {
  try { return localStorage.getItem(PAPER_KEY) !== 'cards'; } catch { return true; }
}

export function saveQuizPaper(on: boolean) {
  try { localStorage.setItem(PAPER_KEY, on ? 'paper' : 'cards'); } catch { /* 저장이 막혀도 지금 화면에는 적용한다. */ }
}
