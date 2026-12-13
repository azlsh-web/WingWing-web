/**
 * 공부 기록 — 최근 2주 동안 날마다 한 만큼을 막대로, 최근 7일의 합계를 한 줄로 보여 준다 (세는 규칙은 activity.ts).
 * 창 안의 탭에서 '오늘 할 일' 아래에 들어가는 내용만 그린다. 창은 부르는 쪽이 띄운다.
 */
import { activityDays, activitySummary, type ActivityDay } from './activity';
import type { DailyLog } from './dailyLog';
import './ActivityStrip.css';

/** 0인 항목은 빼고 한 일만 적는다 */
function partsOf({ met, reviewed, recalled, notesCleared }: Pick<ActivityDay, 'met' | 'reviewed' | 'recalled' | 'notesCleared'>): string[] {
  const parts: string[] = [];
  if (met > 0) parts.push(`새 개념 ${met}개`);
  if (reviewed > 0) parts.push(`복습 ${reviewed}개`);
  if (recalled > 0) parts.push(`백지 복습 ${recalled}개`);
  if (notesCleared > 0) parts.push(`오답 노트 ${notesCleared}문제`);
  return parts;
}

/** 화면 읽기 프로그램에 읽어 줄 하루: '12월 13일 토요일: 새 개념 3개, 복습 5개' */
function dayLabel(day: ActivityDay): string {
  const parts = partsOf(day);
  return `${Number(day.key.slice(5, 7))}월 ${day.date}일 ${day.weekday}요일: ${parts.length > 0 ? parts.join(', ') : '한 일 없음'}`;
}

export function ActivityStrip({ log, now }: {
  log: DailyLog;
  /** 지금 시각 (ms). 오늘이 맨 오른쪽 칸이 된다 */
  now: number;
}) {
  const days = activityDays(log, now);
  const week = activitySummary(log, now);
  const summary = week.activeDays > 0
    ? `최근 7일: ${[`${week.activeDays}일 공부`, ...partsOf(week)].join(' · ')}`
    : '최근 7일 동안 남은 기록이 없어요.';

  return (
    <section className="mm-act" aria-label="공부 기록">
      <h3 className="mm-act-heading">최근 2주</h3>
      <ol className="mm-act-days">
        {days.map((day, index) => {
          // 날짜 숫자는 첫 칸 · 매달 1일 · 오늘에만 적는다
          const showDate = index === 0 || day.date === 1 || day.isToday;
          return (
            <li key={day.key} className={`mm-act-day is-l${day.level}${day.isToday ? ' is-today' : ''}`} aria-label={dayLabel(day)} aria-current={day.isToday ? 'date' : undefined}>
              <span className="mm-act-track" aria-hidden><span className="mm-act-bar" /></span>
              <span className="mm-act-weekday" aria-hidden>{day.weekday}</span>
              <span className="mm-act-date" aria-hidden>{showDate ? day.date : ''}</span>
            </li>
          );
        })}
      </ol>
      <p className="mm-act-summary">{summary}</p>
    </section>
  );
}
