/**
 * ✎ 과목 관리 판 · 그 날 하루: 보강 추가의 기본 시각 = 그 과목 수업 시간 (예전엔 늘 10:30~11:45였다).
 * 그 날 휴강한 수업이 있으면 그 시각 → 같은 요일 시간표 → 시간표의 첫 수업 → 시간표가 비었으면 10:30~11:45.
 */
import type { Session } from '../../core';
import type { ClassSlot } from '../../types/schema';

export type TimeRange = { start: string; end: string };

const FALLBACK: TimeRange = { start: '10:30', end: '11:45' };

export function extraDefault(schedule: readonly ClassSlot[], sessions: readonly Session[], dayOfWeek: number): TimeRange {
  const off = sessions.find((x) => x.cancelled);
  if (off) return { start: off.startTime, end: off.endTime };
  const slots = [...schedule].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  const slot = slots.find((x) => x.dayOfWeek === dayOfWeek) ?? slots[0];
  return slot ? { start: slot.startTime, end: slot.endTime } : FALLBACK;
}

/** 보강을 더할 수 있는 날: 그 날 열리는 수업(휴강 아닌 수업 · 보강)이 없을 때 — 수업이 없는 날도, 휴강한 날도 */
export const canAddExtra = (sessions: readonly Session[]) => sessions.every((x) => x.cancelled);
