import { useEffect, useState } from 'react';
import { Home } from 'lucide-react';
import { clockNow, dday, nextExam } from '../../core';
import type { Exam } from '../../types/schema';
import './SubjectHome.css';

export function SubjectHome({ exams, onHome }: { exams: Exam[]; onHome: () => void }) {
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clockNow()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const exam = nextExam(exams, now);
  const days = exam ? dday(exam, now) : null;
  const label = days === null ? '날짜 미정' : days === 0 ? 'D-DAY' : `D-${days}`;
  const description = days === null ? '날짜 미정' : days === 0 ? '오늘' : `${days}일 남음`;

  return (
    <div className="subject-home">
      {/* 디데이는 맨 위에 글씨만 — 그 아래 홈 (사용자 2026-12-13) */}
      {exam && (
        <span className="subject-exam-countdown" title={`${exam.name} · ${description}`}>
          <span aria-hidden>{label}</span>
          <span className="sr-only">{exam.name} · {description}</span>
        </span>
      )}
      <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" title="홈으로">
        <Home size={20} aria-hidden />
      </button>
    </div>
  );
}
