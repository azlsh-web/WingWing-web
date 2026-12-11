/**
 * 과목 폼의 시험 줄 · 수업 줄 — "이 행동이면 줄이 이렇게 바뀐다"를 한 곳에 (SubjectForm이 useReducer로 쓴다).
 * 예전엔 규칙이 입력 칸마다 onChange 안에 흩어져 있었다: 시작 시간을 바꾸면 끝이 따라가고, 끝이 시작보다 앞서면 비우고,
 * 시험을 더하면 중간 → 기말 순서로 다시 줄 세우고… 화면을 그려 봐야만 확인할 수 있어 테스트가 없었다.
 * 여기 모아 두면 화면 없이 테스트하고(formRows.test.ts), 줄을 더하고 지울 때 그리던 순간의 옛 목록이 아니라 늘 최신 목록에서 계산한다.
 */
import type { ClassSlot, ExamType, Id } from '../../types/schema';

/** 시험은 중간·기말 두 개만. 지웠다가 [+]로 다시 넣는다 */
export const PRESET_NAMES = ['중간', '기말'];

// 입력 줄마다 고유 key. 숫자 카운터는 개발 중 코드가 다시 불러와지면 0부터 다시 세서 줄끼리 key가 겹쳤다
export const rowKey = () => crypto.randomUUID();

/** date = 'YYYY-MM-DDTHH:mm'(시작, 로컬), end = 'HH:mm'(끝), tbd = 시간 미정 */
export type ExamDraft = { key: string; id?: Id; name: string; custom: boolean; date: string; end: string; tbd: boolean; location: string; examType: ExamType; scopeNodeIds: Id[] };
/** 수업 한 줄 = 같은 시간에 하는 요일들. 저장할 때는 요일마다 ClassSlot 하나로 푼다 */
export type SlotDraft = { key: string; days: ClassSlot['dayOfWeek'][]; startTime: string; endTime: string };

export const addMinutes = (v: string, add: number) => { const [h = 0, m = 0] = v.split(':').map(Number); const t = Math.min(h * 60 + m + add, 23 * 60 + 45); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export const minutesOf = (v: string) => { const [h = 0, m = 0] = v.split(':').map(Number); return h * 60 + m; };

/** 새 시험 줄: 아직 없는 쪽(중간 → 기말) */
export function newExam(rows: { name: string }[]): ExamDraft {
  const name = PRESET_NAMES.find((n) => !rows.some((r) => r.name === n)) ?? '중간';
  return { key: rowKey(), name, custom: false, date: '', end: '', tbd: false, location: '', examType: 'undecided', scopeNodeIds: [] };
}

/** 중간 → 기말 → 그 밖(예전에 직접 넣은 이름) 순서 */
export const sortExams = <T extends { name: string }>(rows: T[]) => [...rows].sort((a, b) => (PRESET_NAMES.indexOf(a.name) + 3) % 3 - (PRESET_NAMES.indexOf(b.name) + 3) % 3);

export const newSlot = (startTime = '09:00', endTime = '10:15'): SlotDraft => ({ key: rowKey(), days: [], startTime, endTime });

export type ExamAction =
  | { type: 'add' }
  | { type: 'remove'; key: string }
  /** 날짜만 바꾼다 — 시간은 그대로(없으면 09:00). 날짜를 비우면 일시 미정 */
  | { type: 'day'; key: string; day: string }
  /** 시작 시간 — 끝이 시작보다 앞서면 끝을 비운다(화면이 시작 + 1시간으로 보여 준다) */
  | { type: 'start'; key: string; time: string }
  | { type: 'patch'; key: string; patch: Partial<Pick<ExamDraft, 'end' | 'tbd' | 'examType' | 'scopeNodeIds' | 'location'>> };

export function examsReducer(rows: ExamDraft[], action: ExamAction): ExamDraft[] {
  if (action.type === 'add') return sortExams([...rows, newExam(rows)]);
  if (action.type === 'remove') return rows.filter((r) => r.key !== action.key);
  return rows.map((r) => {
    if (r.key !== action.key) return r;
    if (action.type === 'day') return { ...r, date: action.day ? `${action.day}T${r.date.slice(11, 16) || '09:00'}` : '' };
    if (action.type === 'start') return { ...r, date: `${r.date.slice(0, 10)}T${action.time}`, end: r.end && r.end <= action.time ? '' : r.end };
    return { ...r, ...action.patch };
  });
}

export type SlotAction =
  | { type: 'add' }
  | { type: 'remove'; key: string }
  | { type: 'day'; key: string; day: ClassSlot['dayOfWeek'] }
  /** 시작 시간 — 수업 길이(적어도 15분)를 지킨 채 끝도 같이 옮긴다 */
  | { type: 'start'; key: string; time: string }
  | { type: 'end'; key: string; time: string };

export function slotsReducer(rows: SlotDraft[], action: SlotAction): SlotDraft[] {
  if (action.type === 'add') return [...rows, newSlot()];
  if (action.type === 'remove') return rows.filter((r) => r.key !== action.key);
  return rows.map((r) => {
    if (r.key !== action.key) return r;
    if (action.type === 'day') return { ...r, days: r.days.includes(action.day) ? r.days.filter((x) => x !== action.day) : [...r.days, action.day] };
    if (action.type === 'start') return { ...r, startTime: action.time, endTime: addMinutes(action.time, Math.max(15, minutesOf(r.endTime) - minutesOf(r.startTime))) };
    return { ...r, endTime: action.time };
  });
}
