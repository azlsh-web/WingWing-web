/**
 * 하루 한 줄 — 공부를 마무리하며 남긴 '오늘 가장 헷갈린 것 한 줄'을 날짜별로 이 브라우저에만 남긴다.
 * 다음에 공부를 시작할 때 가장 최근 한 줄을 먼저 보여 줘서 떠올려 보게 한다.
 * 날짜는 하루 기록(dailyLog.ts)과 같게 쓰는 사람 시간대의 달력 날짜로 가른다.
 */
import { storedObject } from '../../../../core';
import { dayKey } from './dailyLog';

export const DAY_NOTES_STORAGE_KEY = 'wingwing:focus-maple:day-notes:v1';
/** 한 줄의 글자 수 */
export const DAY_NOTE_MAX = 200;
/** 남겨 두는 날 수 (한 줄을 남긴 날 가운데 최근 것부터) */
export const DAY_NOTES_KEEP = 30;

/** 키는 그 사람 시간대의 날짜 'YYYY-MM-DD', 값은 그날 남긴 한 줄 */
export type DayNotes = Readonly<Record<string, string>>;

const KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 날짜 키의 연 · 월 · 일. 없는 날짜('2026-02-31')나 다른 모양이면 null */
function dateOf(key: string): { year: number; month: number; day: number } | null {
  const match = KEY_PATTERN.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return dayKey(new Date(year, month - 1, day).getTime()) === key ? { year, month, day } : null;
}

/** 달력 날짜를 하루 단위 숫자로 (시간대 · 서머타임과 상관없이 하루에 1씩 는다) */
const dayNumber = (date: { year: number; month: number; day: number }) => Math.round(Date.UTC(date.year, date.month - 1, date.day) / 86_400_000);

/** 한 줄로 다듬기: 줄바꿈과 이어진 공백은 한 칸으로, 앞뒤 공백은 떼고, DAY_NOTE_MAX자에서 자른다 */
export function tidyDayNote(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= DAY_NOTE_MAX) return line;
  // 두 칸짜리 글자(이모지)의 가운데에서 자르지 않는다
  const last = line.charCodeAt(DAY_NOTE_MAX - 1);
  const end = last >= 0xd800 && last <= 0xdbff ? DAY_NOTE_MAX - 1 : DAY_NOTE_MAX;
  return line.slice(0, end).trimEnd();
}

/** 최근 날부터 DAY_NOTES_KEEP일 치만 남긴다 (날짜 순서로 다시 적는다) */
function recent(notes: Readonly<Record<string, string>>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const key of Object.keys(notes).sort().slice(-DAY_NOTES_KEEP)) {
    const text = notes[key];
    if (text !== undefined) next[key] = text;
  }
  return next;
}

/** 잘못된 값은 버리고 살릴 것만 살린다. 던지지 않는다 */
export function loadDayNotes(): DayNotes {
  try {
    const parsed = storedObject(window.localStorage.getItem(DAY_NOTES_STORAGE_KEY));
    if (!parsed) return {};
    const notes: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== 'string' || !dateOf(key)) continue;
      const text = tidyDayNote(value);
      if (text) notes[key] = text;
    }
    return recent(notes);
  } catch {
    return {};
  }
}

/**
 * 오늘 한 줄을 적는다 (이미 있으면 덮어쓴다). 빈 글이면 오늘 것을 지운다. 오래된 날은 버린다.
 * 저장을 못 해도 던지지 않고 이번 결과를 그대로 돌려준다.
 */
export function saveDayNote(text: string, now: number): DayNotes {
  const today = dayKey(now);
  const line = tidyDayNote(text);
  const rest: Record<string, string> = {};
  for (const [key, value] of Object.entries(loadDayNotes())) {
    if (key !== today) rest[key] = value;
  }
  const next = recent(line ? { ...rest, [today]: line } : rest);
  try {
    if (Object.keys(next).length > 0) window.localStorage.setItem(DAY_NOTES_STORAGE_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(DAY_NOTES_STORAGE_KEY);
  } catch {
    // 저장 못 하면 이번에 연 동안만 보여 준다
  }
  return next;
}

/** 오늘보다 앞선 날 가운데 가장 최근에 남긴 한 줄 (없으면 undefined) */
export function lastNoteBefore(notes: DayNotes, now: number): { key: string; text: string; daysAgo: number } | undefined {
  const todayKey = dayKey(now);
  const today = dateOf(todayKey);
  if (!today) return undefined;
  let found: { key: string; text: string; daysAgo: number } | undefined;
  for (const [key, text] of Object.entries(notes)) {
    if (key >= todayKey || typeof text !== 'string' || !text.trim()) continue;
    if (found && key <= found.key) continue;
    const date = dateOf(key);
    if (date) found = { key, text, daysAgo: dayNumber(today) - dayNumber(date) };
  }
  return found;
}

export function resetDayNotes(): void {
  try {
    window.localStorage.removeItem(DAY_NOTES_STORAGE_KEY);
  } catch {
    // 저장소를 못 쓰는 곳이면 지울 것도 없다
  }
}
