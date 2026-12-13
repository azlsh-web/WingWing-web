/**
 * 공부 기록 — 하루 기록(dailyLog.ts)을 읽어 최근 며칠 동안 날마다 한 일을 센다. 읽기만 한다.
 * 날짜는 쓰는 사람 시간대의 달력 날짜로 센다 (하루 길이가 다른 서머타임 날이 끼어도 하루씩 넘어간다).
 */
import type { DailyLog } from './dailyLog';

/** 막대로 보여 주는 날 수 */
export const ACTIVITY_DAYS = 14;
/** 합계를 내는 날 수 */
const SUMMARY_DAYS = 7;
/** 한 번에 세는 날 수의 위 끝 (기록은 30일까지만 남는다) */
const MAX_DAYS = 366;
const WEEKDAYS: readonly string[] = ['일', '월', '화', '수', '목', '금', '토'];

export interface ActivityDay {
  /** 'YYYY-MM-DD' */
  key: string;
  /** 요일 한 글자 (일 월 화 수 목 금 토) */
  weekday: string;
  /** 달의 날짜 (1~31) */
  date: number;
  isToday: boolean;
  met: number;
  reviewed: number;
  recalled: number;
  notesCleared: number;
  /** 그날 한 일의 합 (새로 만난 개념 + 복습한 개념(백지 복습 포함, 중복 없이) + 뗀 문제) */
  total: number;
  /** 막대 높이 단계 0~4 (0 = 한 일 없음). 기간 안에서 가장 많이 한 날을 4로 본다 */
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ActivitySummary {
  /** 한 일이 하나라도 있는 날 수 */
  activeDays: number;
  met: number;
  reviewed: number;
  recalled: number;
  notesCleared: number;
  /** 가장 많이 한 날 (같으면 더 가까운 날). 한 일이 없으면 없다 */
  best?: { key: string; total: number };
}

const pad = (value: number) => String(value).padStart(2, '0');
/** dailyLog.ts의 dayKey와 같은 모양 */
const keyOf = (date: Date) => `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** 글자로 된 id만 겹치지 않게 모은다. 목록이 아니면 빈 묶음 */
function idsOf(value: unknown): Set<string> {
  const ids = new Set<string>();
  if (!Array.isArray(value)) return ids;
  for (const id of value) {
    if (typeof id === 'string' && id.length > 0) ids.add(id);
  }
  return ids;
}

const countOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** 셀 날 수: 1 이상의 정수로 맞춘다. 숫자가 아니면 기본값 */
const daysOf = (days: number, fallback: number) => (Number.isFinite(days) ? Math.min(MAX_DAYS, Math.max(1, Math.floor(days))) : fallback);

/** 그날 기록에서 센 수. 기록이 없거나 이상하면 모두 0 */
function countsOf(record: unknown): Pick<ActivityDay, 'met' | 'reviewed' | 'recalled' | 'notesCleared' | 'total'> {
  if (typeof record !== 'object' || record === null) return { met: 0, reviewed: 0, recalled: 0, notesCleared: 0, total: 0 };
  const met = idsOf('met' in record ? record.met : undefined);
  const reviewed = idsOf('reviewed' in record ? record.reviewed : undefined);
  const recalled = idsOf('recalled' in record ? record.recalled : undefined);
  const notesCleared = countOf('notesCleared' in record ? record.notesCleared : undefined);
  // 같은 개념을 복습도 하고 백지 복습도 했으면 합에는 한 번만 넣는다
  const reviewedAny = new Set([...reviewed, ...recalled]);
  return { met: met.size, reviewed: reviewed.size, recalled: recalled.size, notesCleared, total: met.size + reviewedAny.size + notesCleared };
}

/** 가장 많이 한 날(max)을 4로 본 단계 */
function levelOf(total: number, max: number): ActivityDay['level'] {
  if (total <= 0 || max <= 0) return 0;
  const step = Math.ceil((total / max) * 4);
  return step <= 1 ? 1 : step === 2 ? 2 : step === 3 ? 3 : 4;
}

/** 오늘을 마지막으로 하는 최근 days일 (오래된 날부터) */
export function activityDays(log: DailyLog, now: number, days: number = ACTIVITY_DAYS): ActivityDay[] {
  const today = new Date(now);
  // 날짜로 읽을 수 없는 시각이면 보여 줄 날이 없다
  if (Number.isNaN(today.getTime())) return [];
  const length = daysOf(days, ACTIVITY_DAYS);
  const counted = Array.from({ length }, (_, index) => {
    const back = length - 1 - index;
    // 24시간씩 빼지 않고 달력 날짜를 하루씩 옮긴다
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const key = keyOf(date);
    return { key, weekday: WEEKDAYS[date.getDay()] ?? '', date: date.getDate(), isToday: back === 0, ...countsOf(log[key]) };
  });
  const max = counted.reduce((most, day) => Math.max(most, day.total), 0);
  return counted.map((day) => ({ ...day, level: levelOf(day.total, max) }));
}

/** 최근 days일(기본 7일)의 합계 */
export function activitySummary(log: DailyLog, now: number, days: number = SUMMARY_DAYS): ActivitySummary {
  const summary: ActivitySummary = { activeDays: 0, met: 0, reviewed: 0, recalled: 0, notesCleared: 0 };
  for (const day of activityDays(log, now, daysOf(days, SUMMARY_DAYS))) {
    if (day.total <= 0) continue;
    summary.activeDays += 1;
    summary.met += day.met;
    summary.reviewed += day.reviewed;
    summary.recalled += day.recalled;
    summary.notesCleared += day.notesCleared;
    // 오래된 날부터 보므로 같은 수면 뒤에 온(더 가까운) 날이 남는다
    if (!summary.best || day.total >= summary.best.total) summary.best = { key: day.key, total: day.total };
  }
  return summary;
}
