/**
 * 떠 있는 ▶ 이어서 (설계 지도 F10, 6단계): 개념을 읽을 때 개념 칸 오른쪽 아래 모서리에 하나 — 이 과목에서 가장 최근에 풀던 것.
 * 유형 아이콘 + 범위 · n/N. 누르면 묻지 않고 그 유형 · 범위 · 풀던 자리로 바로(풀이 방식은 지난번 그대로).
 * 🎧와 같은 모서리를 위아래로 나눠 쓴다(▶가 위). 이어 갈 것이 없거나 풀이 · 판이 떠 있으면 부모(index)가 그리지 않는다.
 */
import { Play } from 'lucide-react';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import type { RailFormat } from '../railFormat';
import { FormatIcon } from './FormatIcon';
import './ResumeFloat.css';

export function ResumeFloat({ format, where, at, total, onGo }: {
  format: RailFormat;
  /** 범위 이름 (과목 전체면 과목 이름) */
  where: string;
  /** 몇 번째(1부터) / 모두 */
  at: number;
  total: number;
  onGo: () => void;
}) {
  return (
    <button type="button" className="resume-float" onClick={onGo} title="이어 풀기"
      aria-label={`이어 풀기: ${QUIZ_FORMAT_LABEL[format]} · ${where} · ${total}문제 중 ${at}번째부터`}>
      <Play size={16} aria-hidden className="resume-float-play" />
      <FormatIcon format={format} size={20} />
      <span className="resume-float-where" aria-hidden>{where}</span>
      <b aria-hidden>{at}/{total}</b>
    </button>
  );
}
