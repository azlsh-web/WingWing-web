import type { ExamType } from '../../types/schema';

export const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export const EXAM_TYPE_LABEL: Record<ExamType, string> = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' };

/** 같은 시간 수업은 요일을 묶어 "화·목 10:30–11:45" */
export function scheduleText(schedule: { dayOfWeek: number; startTime: string; endTime: string }[]) {
  const groups = new Map<string, string[]>();
  for (const x of schedule) groups.set(`${x.startTime}–${x.endTime}`, [...(groups.get(`${x.startTime}–${x.endTime}`) ?? []), DAYS[x.dayOfWeek]!]);
  return [...groups].map(([time, days]) => `${days.join('·')} ${time}`).join(', ');
}
