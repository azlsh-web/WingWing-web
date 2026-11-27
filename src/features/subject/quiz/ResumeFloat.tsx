/**
 * 떠 있는 ▶ 이어서 (설계 지도 F10, 6단계): 개념을 읽을 때 🎧와 같은 줄 왼쪽 끝에 뜨는 알림 — 이 과목에서 가장 최근에 풀던 것.
 * 유형 아이콘 + 범위 · n/N. 누르면 묻지 않고 그 유형 · 범위 · 풀던 자리로 바로(풀이 방식은 지난번 그대로).
 * × 로 닫을 수 있다(사용자 2026-11-28: 이어 풀기는 문제 고르기 맨 위 ▶에서도 된다). 닫은 자리는 이 브라우저에 기억하고,
 * 그 뒤에 더 풀어 풀던 자리가 바뀌면 다시 뜬다. 이어 갈 것이 없거나 풀이 · 판이 떠 있으면 부모(index)가 그리지 않는다.
 */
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
