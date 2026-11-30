/**
 * 학습 화면 버튼 한 줄 — 맨 윗줄 없이 버튼을 한곳에 모은다 (설계 지도 F0, 사용자 2026-11-27).
 * PC = 왼쪽 세로 줄: ⌂ · ☰ │ 🎧 · 빈칸 · OX · 3지 · 5지 │ 📒 … 맨 아래 ⚙
 * 폰 = 아래 막대:   ☰ │ 🎧 · 빈칸 · OX · 3지 · 5지 │ 📒   (⌂ · ⚙는 ☰ 목차 판 맨 위 줄)
 * 가운데 다섯은 공부 순서대로 놓았을 뿐, 아무거나 골라도 된다.
 */
import type { CSSProperties, ReactNode } from 'react';
import { Headphones, Home, Menu, X } from 'lucide-react';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { FormatIcon } from './quiz/FormatIcon';
import { RAIL_FORMATS, type RailFormat } from './railFormat';
import './Rail.css';

export function Rail({ phone, tocOpen, blank, notes, format, progress, quizReady, onHome, onToc, onBlank, onFormat, onNotes, listenSlot, settings }: {
  phone: boolean;
  tocOpen: boolean;
  blank: boolean;
  notes: boolean;
  /** 지금 고르거나 푸는 유형 — 그 버튼이 켜진다 */
  format: RailFormat | null;
  /** 유형마다 진행 점: 그 유형 패널 범위에서 풀어 본 문제 / 전체 (0~1, 문제가 없으면 null = 점 없음). 듣기 · 빈칸은 끝이 없어 점이 없다 */
  progress: Record<RailFormat, { share: number | null; solved: number; total: number }>;
  /** 목차가 있어야 문제를 고른다 */
  quizReady: boolean;
  onHome: () => void;
  onToc: () => void;
  onBlank: () => void;
  onFormat: (f: RailFormat) => void;
  onNotes: () => void;
  /** 🎧 자리: 듣기(Listen)가 여기에 버튼을 그린다. 듣는 중엔 조작 막대가 떠 있고 이 자리는 켜진 🎧만 */
  listenSlot: (el: HTMLElement | null) => void;
  /** ⚙ 버튼 — PC만 (폰은 ☰ 판 안) */
  settings: ReactNode;
}) {
  const TocIcon = phone && tocOpen ? X : Menu;
  return (
    <nav className="subject-rail" aria-label="학습 도구">
      {!phone && <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" title="홈으로"><Home size={20} aria-hidden /></button>}
      <button type="button" data-tour="toc" className={`rail-btn rail-toc${!phone && tocOpen ? ' on' : ''}`} onClick={onToc} aria-expanded={tocOpen} aria-label="목차" title="목차: 누르면 그 자리로">
        <TocIcon size={20} aria-hidden />
      </button>
      <i className="rail-sep" aria-hidden />
      <span className="rail-listen">
        <span className="listen-host" ref={listenSlot} />
        <span className="rail-btn on rail-listen-mark" aria-hidden><Headphones size={18} /></span>
      </span>
      <button type="button" data-tour="blank" className={`rail-btn ${blank ? 'on' : ''}`} aria-pressed={blank} onClick={onBlank}
        aria-label="빈칸" title={blank ? '빈칸 끄기' : '빈칸: 개념의 핵심어를 가려요 (눌러서 확인)'}>
        <img className="rail-img" src={blank ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" />
      </button>
      <span className="rail-group" data-tour="quiz">
        {RAIL_FORMATS.map((f) => {
          const p = progress[f];
          return <button key={f} type="button" className={`rail-btn ${format === f ? 'on' : ''}`} aria-pressed={format === f} disabled={!quizReady}
            onClick={() => onFormat(f)} aria-label={`${QUIZ_FORMAT_LABEL[f]} 문제${p.share !== null ? ` (${p.total}문제 중 ${p.solved}문제 풀어 봄)` : ''}`} title={quizReady ? `${QUIZ_FORMAT_LABEL[f]} 문제 풀기` : '목차가 생기면 문제를 풀 수 있어요'}>
            <FormatIcon format={f} size={20} />
            {/* 귀퉁이 작은 원: 초록이 차오른다 (다 풀어 보면 꽉 참) */}
            {p.share !== null && <i className="rail-pg" style={{ '--p': `${Math.round(p.share * 100)}%` } as CSSProperties} aria-hidden />}
          </button>;
        })}
      </span>
      <i className="rail-sep" aria-hidden />
      {/* 📒 개념 ↔ 오답노트 (켜지면 오답노트). 지금 보는 쪽 책이 앞 */}
      <button type="button" data-tour="notes" className={`rail-btn ${notes ? 'on notes-on' : ''}`} aria-pressed={notes} onClick={onNotes}
        aria-label={notes ? '개념으로 돌아가기' : '오답노트'} title={notes ? '📖 개념으로 돌아가기' : '📒 오답노트'}>
        <img className="rail-img" src={notes ? '/icons/books-wrong.svg' : '/icons/books-concept.svg'} alt="" />
      </button>
      {!phone && <><span className="rail-space" />{settings}</>}
    </nav>
  );
}
