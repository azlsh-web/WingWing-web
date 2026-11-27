import { liveSession, pendingTranscripts, sessionTodo } from '../../core';
import type { ExamType, SubjectSnapshot } from '../../types/schema';

export const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export const EXAM_TYPE_LABEL: Record<ExamType, string> = { 'open-book': '오픈북', 'closed-book': '클로즈북', undecided: '방식 미정' };

/** 같은 시간 수업은 요일을 묶어 "화·목 10:30–11:45" */
export function scheduleText(schedule: { dayOfWeek: number; startTime: string; endTime: string }[]) {
  const groups = new Map<string, string[]>();
  for (const x of schedule) groups.set(`${x.startTime}–${x.endTime}`, [...(groups.get(`${x.startTime}–${x.endTime}`) ?? []), DAYS[x.dayOfWeek]!]);
  return [...groups].map(([time, days]) => `${days.join('·')} ${time}`).join(', ');
}

/** 홈 ✎ 점: 녹음 시작을 눌러야 하거나 넣을 전사본이 남았다 (예전 1열 주황 점) */
export function hasTodo(snap: SubjectSnapshot, now: Date): boolean {
  const live = liveSession(snap, now);
  return pendingTranscripts(snap, now).length > 0 || (!!live && sessionTodo(snap, live, now) === 'start-recording');
}
