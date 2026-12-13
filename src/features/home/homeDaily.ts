/**
 * 홈 '오늘의 학습' 카드의 셈 (2026-12-14) — 과목마다 오늘 할 것을 한 줄로.
 * 홈은 단원을 모른다(홈 요약 = 문제 id와 내 풀이 줄). 그래서 줄에는 풀이 기록에서 정확히 셀 수 있는 것만 쓴다:
 *   복습할 문제 수(core/daily와 같은 규칙) · 아직 안 푼 문제 수 · 시험 D-day.
 * 오늘 길을 얼마나 걸었는지(단계 수)는 과목 화면이 이 브라우저에 적어 둔 값을 읽는다 — 없으면 숫자 줄만 보인다.
 */
import { dailyGlance, dday, isRecord, localDate, nextExam, storedObject } from '../../core';
import type { HomeStats, Id, IsoDate, SubjectCalendar } from '../../types/schema';

// 과목 화면(features/subject/daily/store.ts)이 쓰는 키 그대로 읽는다 — feature끼리 import하지 않아 글자로 맞춘다
const DAILY = 'wingwing.daily.';

export type HomeDailyRow = {
  subjectId: Id;
  name: string;
  /** 다가오는 시험 이름 · 남은 날 (오늘이면 0). 날짜가 없으면 null */
  examName?: string;
  daysLeft: number | null;
  /** 오늘 복습할 문제 · 그중 남은 것 */
  review: number;
  reviewLeft: number;
  /** 한 번도 안 푼 문제 */
  unsolved: number;
  solvedToday: number;
  /** 오늘 길의 단계 수 · 끝낸 단계 수 (이 브라우저에서 오늘의 학습을 연 적이 있을 때만) */
  steps?: number;
  doneSteps?: number;
  state: 'todo' | 'going' | 'done';
};

/** 과목 화면이 적어 둔 오늘 진행. 오늘 것이 아니거나 깨졌으면 없다 */
export function parseDailySummary(raw: string | null | undefined, today: IsoDate): { steps: number; done: number } | null {
  const summary = storedObject(raw)?.summary;
  if (!isRecord(summary) || summary.date !== today) return null;
  const { steps, done } = summary;
  if (typeof steps !== 'number' || typeof done !== 'number' || !Number.isInteger(steps) || !Number.isInteger(done) || steps < 0 || done < 0 || done > steps) return null;
  return { steps, done };
}
export function loadDailySummary(subjectId: Id, today: IsoDate) {
  try { return parseDailySummary(localStorage.getItem(DAILY + subjectId), today); } catch { return null; }
}

/**
 * 과목들 → 오늘의 학습 줄. 문제가 없는 과목, 오늘 할 것이 없는 과목은 뺀다.
 * 순서: 시험이 가까운 과목 먼저(날짜 없는 과목은 뒤), 그다음 복습이 많은 과목.
 */
export function homeDailyRows(calendars: SubjectCalendar[], stats: HomeStats, now: Date, summaryOf: (subjectId: Id, today: IsoDate) => { steps: number; done: number } | null): HomeDailyRow[] {
  const today = localDate(now);
  const rows = calendars.flatMap((cal): HomeDailyRow[] => {
    const own = stats.subjects.find((x) => x.subjectId === cal.subject.id);
    if (!own?.quizzes.length) return [];
    const exam = nextExam(cal.exams, now);
    const daysLeft = exam ? dday(exam, now) : null;
    const glance = dailyGlance(own.quizzes, own.attempts, now, daysLeft);
    const summary = summaryOf(cal.subject.id, today);
    if (!glance.review && !glance.unsolved && !summary?.steps) return []; // 오늘 할 것이 없다 (열어 봤어도 길이 비어 있었다)
    // 길을 연 적이 있으면 그 진행으로, 없으면 복습이 남았는지로 가린다 (새 단원 몫은 과목을 열어야 정해진다)
    const state = summary && summary.steps > 0
      ? summary.done >= summary.steps ? 'done' : summary.done > 0 ? 'going' : 'todo'
      : glance.review > 0 && glance.reviewLeft < glance.review ? 'going' : 'todo';
    return [{
      subjectId: cal.subject.id, name: cal.subject.name,
      ...(exam && daysLeft != null ? { examName: exam.name } : {}), daysLeft,
      review: glance.review, reviewLeft: glance.reviewLeft, unsolved: glance.unsolved, solvedToday: glance.solvedToday,
      ...(summary ? { steps: summary.steps, doneSteps: summary.done } : {}),
      state,
    }];
  });
  const far = Number.POSITIVE_INFINITY;
  return rows.sort((a, b) => (a.daysLeft ?? far) - (b.daysLeft ?? far) || b.review - a.review);
}

/** 줄 아래 작은 글자: 오늘 할 것 */
export function rowDetail(row: HomeDailyRow): string {
  if (row.state === 'done') return `오늘 몫 끝 · 오늘 푼 문제 ${row.solvedToday}개`;
  const parts: string[] = [];
  if (row.steps != null && row.doneSteps != null && row.steps > 0) parts.push(`${row.doneSteps}/${row.steps}단계`);
  if (row.reviewLeft > 0) parts.push(`복습 ${row.reviewLeft}문제`);
  if (row.unsolved > 0) parts.push(`안 푼 문제 ${row.unsolved}개`);
  return parts.join(' · ') || '오늘의 길 보기';
}
