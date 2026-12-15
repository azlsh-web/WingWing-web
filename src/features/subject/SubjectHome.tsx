import { useEffect, useState, type CSSProperties } from 'react';
import { Home } from 'lucide-react';
import { clockNow, dday, examsDone, nextExam } from '../../core';
import { ExamHeart } from '../../ui';
import { useRecapLoader } from '../../data/DataProvider';
import type { Exam } from '../../types/schema';
import './SubjectHome.css';

export function SubjectHome({ exams, subject, subjectId, onHome }: { exams: Exam[]; subject?: string; subjectId?: string; onHome: () => void }) {
  const loadRecap = useRecapLoader();
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clockNow()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const exam = nextExam(exams, now);
  const done = examsDone(exams, now);
  const days = exam ? dday(exam, now) : null;
  const label = days === null ? '날짜 미정' : days === 0 ? 'D-DAY' : `D-${days}`;
  const heat = days === null ? undefined : ddayHeat(days);
  const description = days === null ? '날짜 미정' : days === 0 ? '오늘' : `${days}일 남음`;

  return (
    <div className="subject-home">
      {/* 디데이는 맨 위에 글씨만 — 그 아래 홈 (사용자 2026-12-13) */}
      {/* 시험이 다 끝나면 D-day 대신 ♥ — 누르면 축하 (사용자 2026-12-15) */}
      {done && <ExamHeart subject={subject} exam={done.name} loadRecap={subjectId ? () => loadRecap(subjectId, done) : undefined} />}
      {exam && (
        <span className="subject-exam-countdown" style={heat} title={`${exam.name} · ${description}`}>
          <span aria-hidden>{label}</span>
          <span className="sr-only">{exam.name} · {description}</span>
        </span>
      )}
      <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" data-tip="홈으로">
        <Home size={20} aria-hidden />
      </button>
    </div>
  );
}

/** 시험이 다가올수록 글자색이 평소색 → 노랑 → 빨강으로 조금씩 바뀐다 (사용자 2026-12-13).
 *  30일 이상은 평소색, 30→10일은 노랑으로, 10→0일은 빨강으로 섞는다. */
function ddayHeat(days: number) {
  const warm = Math.round(Math.min(1, Math.max(0, (30 - days) / 20)) * 100);
  const hot = Math.round(Math.min(1, Math.max(0, (10 - days) / 10)) * 100);
  return { '--dday-warm': `${warm}%`, '--dday-hot': `${hot}%` } as CSSProperties;
}
