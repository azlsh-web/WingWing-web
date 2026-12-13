/**
 * 오늘의 학습이 이 브라우저에만 적어 두는 것 (과목마다 한 줄, localStorage).
 * 풀이 기록은 서버에 있다 — 여기에는 서버에 자리가 없는 세 가지만:
 *   reads   = 단원을 "다 읽었어요"라고 누른 날 (읽기는 풀이처럼 기록이 남지 않는다)
 *   extra   = 오늘 [하나 더 하기]를 누른 횟수
 *   summary = 오늘 길의 단계 수 · 끝낸 단계 수 — 홈 '오늘의 학습' 카드가 읽는다 (홈은 단원을 모른다)
 * 다른 기기에서는 읽기 표시가 없을 뿐, 문제를 풀면 그 단원은 읽은 것으로 본다(core/daily).
 */
import { isRecord, storedObject } from '../../../core';
import type { Id, IsoDate } from '../../../types/schema';

/** 홈(features/home/homeDaily.ts)이 같은 글자로 읽는다 — feature끼리 import하지 않아 글자로 맞춘다 */
export const dailyKey = (subjectId: Id) => `wingwing.daily.${subjectId}`;

export type DailyMemo = {
  reads: Record<Id, IsoDate>;
  extra?: { date: IsoDate; n: number };
  summary?: { date: IsoDate; steps: number; done: number };
};

const isDate = (v: unknown): v is IsoDate => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** 저장된 글자 → 기록. 없거나 깨진 칸은 버린다 */
export function parseDaily(raw: string | null | undefined): DailyMemo {
  const obj = storedObject(raw);
  const memo: DailyMemo = { reads: {} };
  if (!obj) return memo;
  if (isRecord(obj.reads)) for (const [id, date] of Object.entries(obj.reads)) if (isDate(date)) memo.reads[id] = date;
  if (isRecord(obj.extra) && isDate(obj.extra.date) && isCount(obj.extra.n)) memo.extra = { date: obj.extra.date, n: obj.extra.n };
  if (isRecord(obj.summary) && isDate(obj.summary.date) && isCount(obj.summary.steps) && isCount(obj.summary.done)) {
    memo.summary = { date: obj.summary.date, steps: obj.summary.steps, done: obj.summary.done };
  }
  return memo;
}

export function loadDaily(subjectId: Id): DailyMemo {
  try { return parseDaily(localStorage.getItem(dailyKey(subjectId))); } catch { return { reads: {} }; }
}
export function saveDaily(subjectId: Id, memo: DailyMemo) {
  try { localStorage.setItem(dailyKey(subjectId), JSON.stringify(memo)); } catch { /* 적지 못해도 공부는 그대로 */ }
}

/** 오늘 더 하기로 한 단원 수 (다른 날 누른 것은 세지 않는다) */
export const extraToday = (memo: DailyMemo, today: IsoDate) => (memo.extra?.date === today ? memo.extra.n : 0);
