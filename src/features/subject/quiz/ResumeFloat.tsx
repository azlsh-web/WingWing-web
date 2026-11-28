/** 이 과목에서 가장 최근에 풀던 순서와 위치를 오른쪽 위에 표시한다. */
import { useState } from 'react';
import { Play, X } from 'lucide-react';
import { QUIZ_FORMAT_LABEL, type Id } from '../../../types/schema';
import type { RailFormat } from '../railFormat';
import { FormatIcon } from './FormatIcon';
import './ResumeFloat.css';

const closedKey = (subjectId: Id) => `wingwing.resumeClosed.${subjectId}`;
function loadClosed(subjectId: Id): string | null {
  try { return localStorage.getItem(closedKey(subjectId)); } catch { return null; }
}
function saveClosed(subjectId: Id, spot: string) {
  try { localStorage.setItem(closedKey(subjectId), spot); } catch { /* 기억 못 해도 이번엔 닫힌다 */ }
}

export function ResumeFloat({ subjectId, format, quizId, where, at, total, onGo }: {
  subjectId: Id;
  format: RailFormat;
  /** 풀던 문제 — 닫은 뒤 이게 바뀌면 다시 뜬다 */
  quizId: Id;
  /** 범위 이름 (과목 전체면 과목 이름) */
  where: string;
  /** 몇 번째(1부터) / 모두 */
  at: number;
  total: number;
  onGo: () => void;
}) {
  const spot = `${format}:${quizId}`;
  const [closed, setClosed] = useState(() => loadClosed(subjectId));
  if (closed === spot) return null;
  const close = () => { saveClosed(subjectId, spot); setClosed(spot); };
  return (
    <div className="resume-float" role="status">
      <button type="button" className="resume-float-go" onClick={onGo} title="이어 풀기"
        aria-label={`이어 풀기: ${QUIZ_FORMAT_LABEL[format]} · ${where} · ${total}문제 중 ${at}번째부터`}>
        <Play size={16} aria-hidden className="resume-float-play" />
        <FormatIcon format={format} size={20} />
        <span className="resume-float-where" aria-hidden>{where}</span>
        <b aria-hidden>{at}/{total}</b>
      </button>
      <button type="button" className="resume-float-close" onClick={close} aria-label="이어 풀기 알림 닫기" title="닫기">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
