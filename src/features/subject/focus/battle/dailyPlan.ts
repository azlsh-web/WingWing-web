/**
 * 오늘 할 일 — 시험 날짜에서 거꾸로 세어 오늘 새로 만날 개념 수를 정하고, 지금 복습할 개념과 오답 노트에 남은 문제를 함께 센다.
 * 시각은 늘 인자로 받는다 (저장소 · 시계를 읽지 않는다). 날짜는 달력 기준이다 (memory.ts의 daysUntil).
 */
import { daysUntil, isDue, type ReviewCandidate } from './memory';
import type { DayRecord } from './dailyLog';

export interface PlanInput extends ReviewCandidate {
  chapterNumber: number;
}

/** learn = 시험 이틀 전까지, wrap-up = 시험 전날(복습하는 날), exam-day = 시험 날, open = 시험 날짜가 없거나 지남 */
export type PlanPhase = 'learn' | 'wrap-up' | 'exam-day' | 'open';

export interface DailyPlan {
  phase: PlanPhase;
  /** 시험까지 남은 날 (달력 기준, 시험 없거나 지났으면 null) */
  daysLeft: number | null;
  /** 오늘 새로 만날 개념 목표 (오늘 이미 만난 것 포함한 하루치) */
  newTarget: number;
  newDone: number;
  /** 아직 한 번도 못 만난 개념 수 (지금) */
  newLeft: number;
  /** 새 개념을 이어서 만날 장 (못 만난 개념이 남은 가장 앞 장) */
  nextChapter?: number;
  /** 지금 복습할 때가 된 개념 수 */
  reviewDue: number;
  /** 오늘 복습으로 다시 겨룬 개념 수 (백지 복습 포함, 중복 없이) */
  reviewDone: number;
  /** 오답 노트에 남은 문제 수 (부르는 쪽이 세어 준다) */
  notes: number;
  notesCleared: number;
  /** 오늘 몫을 다 했다: 새 개념 목표를 채웠고, 지금 복습할 개념과 오답 노트가 없다 */
  done: boolean;
}

/** 시험 날짜가 없을 때 하루에 새로 만날 개념 수 */
const OPEN_DAILY_NEW = 5;

const count = (value: number | undefined) => (value !== undefined && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

export function dailyPlan(entries: readonly PlanInput[], today: DayRecord | undefined, now: number, examAt?: number, notes?: number): DailyPlan {
  // 못 만난 개념: 기억 기록도 없고 몹을 이긴 적도 없다
  const unmet = entries.filter((entry) => !entry.memory && !entry.cleared);
  const newLeft = unmet.length;
  const newDone = today?.met.length ?? 0;
  const total = newLeft + newDone;
  const daysLeft = daysUntil(examAt, now);
  const phase: PlanPhase = daysLeft === null ? 'open' : daysLeft === 0 ? 'exam-day' : daysLeft === 1 ? 'wrap-up' : 'learn';

  // 오늘 만난 것을 더해서 나눈다 — 하루 동안 목표가 줄어들지 않게
  let newTarget: number;
  if (daysLeft === null) newTarget = Math.min(total, OPEN_DAILY_NEW);
  else if (daysLeft === 0) newTarget = newDone; // 시험 날에는 새 개념을 청하지 않는다
  else if (daysLeft === 1) newTarget = total; // 전날에는 남은 것이 모두 오늘 몫이다
  else newTarget = Math.ceil(total / (daysLeft - 1)); // 시험 전날은 복습하는 날로 비워 둔다

  const chapters = unmet.map((entry) => entry.chapterNumber).filter((chapter) => Number.isFinite(chapter));
  const reviewDue = entries.filter((entry) => isDue(entry, now)).length;
  const reviewDone = new Set([...(today?.reviewed ?? []), ...(today?.recalled ?? [])]).size;
  const notesLeft = count(notes);

  return {
    phase,
    daysLeft,
    newTarget,
    newDone,
    newLeft,
    ...(chapters.length ? { nextChapter: Math.min(...chapters) } : {}),
    reviewDue,
    reviewDone,
    notes: notesLeft,
    notesCleared: count(today?.notesCleared),
    done: newDone >= newTarget && reviewDue === 0 && notesLeft === 0,
  };
}
