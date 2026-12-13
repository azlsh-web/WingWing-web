import { describe, expect, it } from 'vitest';
import type { Session } from '../../core';
import type { ClassSlot } from '../../types/schema';
import { canAddExtra, extraDefault } from './extraTime';

const session = (over: Partial<Session> = {}): Session => ({ date: '2026-12-14', startTime: '13:30', endTime: '14:45', cancelled: false, extra: false, changed: false, ...over });
const schedule: ClassSlot[] = [
  { dayOfWeek: 3, startTime: '15:00', endTime: '16:15' },
  { dayOfWeek: 1, startTime: '13:30', endTime: '14:45' },
];

describe('보강 추가 기본 시각', () => {
  it('그 날 휴강한 수업이 있으면 그 시각', () => {
    expect(extraDefault(schedule, [session({ cancelled: true, startTime: '09:00', endTime: '10:15' })], 1)).toEqual({ start: '09:00', end: '10:15' });
  });
  it('수업이 없는 날은 같은 요일 시간표', () => {
    expect(extraDefault(schedule, [], 3)).toEqual({ start: '15:00', end: '16:15' });
  });
  it('같은 요일이 없으면 시간표의 첫 수업 (요일 순)', () => {
    expect(extraDefault(schedule, [], 5)).toEqual({ start: '13:30', end: '14:45' });
  });
  it('시간표가 비었으면 예전 기본값', () => {
    expect(extraDefault([], [], 2)).toEqual({ start: '10:30', end: '11:45' });
  });
});

describe('보강을 더할 수 있는 날', () => {
  it('수업이 없는 날 · 휴강한 날', () => {
    expect(canAddExtra([])).toBe(true);
    expect(canAddExtra([session({ cancelled: true })])).toBe(true);
  });
  it('열리는 수업이나 보강이 있으면 아니다', () => {
    expect(canAddExtra([session()])).toBe(false);
    expect(canAddExtra([session({ cancelled: true }), session({ extra: true, startTime: '18:00', endTime: '19:15' })])).toBe(false);
  });
});
