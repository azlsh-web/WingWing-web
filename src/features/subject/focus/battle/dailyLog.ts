/**
 * 하루 기록 — 오늘 새로 만난 개념 · 복습한 개념 · 백지 복습한 개념 · 오답 노트에서 뗀 문제 수를 날짜별로 남긴다.
 * '오늘 할 일'의 진행 표시와 연속으로 공부한 날 수에 쓴다. 이 브라우저에만 남긴다 (기억 기록과 같은 자리).
 * 날짜는 쓰는 사람 시간대의 달력 날짜로 가른다 (밤 12시에 하루가 바뀐다).
 */
import { isRecord, storedObject } from '../../../../core';

export const DAILY_STORAGE_KEY = 'wingwing:focus-maple:daily:v1';

export interface DayRecord {
  /** 오늘 처음 겨뤄 본 개념 id */
  met: readonly string[];
  /** 복습으로 다시 겨룬 개념 id */
  reviewed: readonly string[];
  /** 백지 복습을 한 개념 id */
  recalled: readonly string[];
  /** 오답 노트에서 뗀 문제 수 */
  notesCleared: number;
}

/** 키는 그 사람 시간대의 날짜 'YYYY-MM-DD' */
export type DailyLog = Readonly<Record<string, DayRecord>>;

export const EMPTY_DAY: DayRecord = { met: [], reviewed: [], recalled: [], notesCleared: 0 };

export type DailyEvent = { kind: 'met' | 'reviewed' | 'recalled'; nodeId: string } | { kind: 'note-cleared'; count: number };

/** 하루에 남기는 개념 id 수 (목록마다) */
const ID_LIMIT = 500;
/** 이만큼 지난 날까지 남긴다 */
const KEEP_DAYS = 30;
const KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number) => String(value).padStart(2, '0');
const keyOf = (date: Date) => `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** 그 사람 시간대의 날짜 키 */
export function dayKey(ms: number): string {
  return keyOf(new Date(ms));
}

/** 그날에서 달력으로 며칠 앞(음수면 뒤) 날의 키 — 하루 길이가 다른 날(서머타임)이 끼어도 달력 날짜로 센다 */
function shiftedKey(ms: number, days: number): string {
  const date = new Date(ms);
  return keyOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

/** 글자로 된 id만, 겹치지 않게, 많아야 ID_LIMIT개 */
function readIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  for (const id of value) {
    if (typeof id === 'string' && id.length > 0) ids.add(id);
    if (ids.size >= ID_LIMIT) break;
  }
  return [...ids];
}

/** 진짜 있는 날짜인가 ('2026-02-31' 같은 값은 버린다) */
function isDayKey(key: string): boolean {
  const match = KEY_PATTERN.exec(key);
  if (!match) return false;
  return keyOf(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) === key;
}

/** 한 일이 하나라도 있는 날인가 */
const isActive = (day: DayRecord | undefined) => day !== undefined && day.met.length + day.reviewed.length + day.recalled.length + day.notesCleared > 0;

/** 칸을 하나씩 따져 살릴 것만 살린다. 한 일이 없는 날은 남기지 않는다 */
function readDay(value: unknown): DayRecord | null {
  if (!isRecord(value)) return null;
  const met = readIds(value.met);
  const reviewed = readIds(value.reviewed).filter((id) => !met.includes(id));
  const day: DayRecord = { met, reviewed, recalled: readIds(value.recalled), notesCleared: count(value.notesCleared) };
  return isActive(day) ? day : null;
}

/** 잘못된 값은 버리고 살릴 것만 살린다 */
export function loadDailyLog(): DailyLog {
  try {
    const parsed = storedObject(window.localStorage.getItem(DAILY_STORAGE_KEY));
    if (!parsed) return {};
    const log: Record<string, DayRecord> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!isDayKey(key)) continue;
      const day = readDay(value);
      if (day) log[key] = day;
    }
    return log;
  } catch {
    return {};
  }
}

/** 목록에 없고 자리가 남았으면 뒤에 붙인다. 바뀐 게 없으면 받은 목록을 그대로 돌려준다 */
const withId = (ids: readonly string[], id: string) => (ids.includes(id) || ids.length >= ID_LIMIT ? ids : [...ids, id]);

/**
 * 순수 함수: 기록에 사건을 더한 새 기록 (저장하지 않는다).
 * - 같은 개념은 목록마다 한 번만 적는다.
 * - 오늘 처음 만난 개념은 복습 목록에 넣지 않는다 (처음 만난 것과 10분 뒤 다시 보는 것은 한 가지 일이다). 백지 복습은 따로 센다.
 * - KEEP_DAYS일이 넘은 날은 지운다.
 * 바뀐 게 없으면 받은 기록을 그대로 돌려준다.
 */
export function withDailyEvents(log: DailyLog, events: readonly DailyEvent[], now: number): DailyLog {
  const today = dayKey(now);
  const before = log[today] ?? EMPTY_DAY;
  let { met, reviewed, recalled, notesCleared } = before;
  for (const event of events) {
    if (event.kind === 'note-cleared') {
      notesCleared += count(event.count);
      continue;
    }
    if (typeof event.nodeId !== 'string' || !event.nodeId) continue;
    if (event.kind === 'met') met = withId(met, event.nodeId);
    else if (event.kind === 'reviewed') { if (!met.includes(event.nodeId)) reviewed = withId(reviewed, event.nodeId); }
    else recalled = withId(recalled, event.nodeId);
  }
  const touched = met !== before.met || reviewed !== before.reviewed || recalled !== before.recalled || notesCleared !== before.notesCleared;
  const oldest = shiftedKey(now, -KEEP_DAYS);
  const stale = Object.keys(log).some((key) => key < oldest);
  if (!touched && !stale) return log;
  const next: Record<string, DayRecord> = {};
  for (const [key, day] of Object.entries(log)) {
    if (key >= oldest) next[key] = day;
  }
  if (touched) next[today] = { met, reviewed, recalled, notesCleared };
  return next;
}

/** 오늘 한 일을 적는다 (같은 개념은 한 번만). 30일이 넘은 날은 지운다. 저장을 못 해도 던지지 않는다 */
export function recordDaily(events: readonly DailyEvent[], now: number): DailyLog {
  const before = loadDailyLog();
  const next = withDailyEvents(before, events, now);
  if (next === before) return next;
  try {
    window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 못 하면 이번에 연 동안만 센다
  }
  return next;
}

export function resetDailyLog(): void {
  try {
    window.localStorage.removeItem(DAILY_STORAGE_KEY);
  } catch {
    // 저장소를 못 쓰는 곳이면 지울 것도 없다
  }
}

/** 오늘(오늘 아직 안 했으면 어제)까지 하루도 빠지지 않고 공부한 날 수. 한 일이 하나라도 있는 날만 센다 */
export function studyStreak(log: DailyLog, now: number): number {
  const limit = Object.keys(log).length;
  let back = isActive(log[dayKey(now)]) ? 0 : 1;
  let streak = 0;
  while (streak < limit && isActive(log[shiftedKey(now, -back)])) {
    streak += 1;
    back += 1;
  }
  return streak;
}
