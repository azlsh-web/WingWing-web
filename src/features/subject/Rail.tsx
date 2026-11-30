/** 학습 도구 줄. 좁은 화면에서는 아래에 고정한다. */
import type { ReactNode } from 'react';
import { Headphones, Home, Menu, X } from 'lucide-react';
import './Rail.css';

export function Rail({ phone, tocOpen, blank, notes, onHome, onToc, onBlank, onNotes, listenSlot, settings }: {
  phone: boolean;
  tocOpen: boolean;
  blank: boolean;
  notes: boolean;
  onHome: () => void;
  onToc: () => void;
  onBlank: () => void;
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
      <i className="rail-sep" aria-hidden />
      {/* 📒 개념 ↔ 문제집 (켜지면 문제집). 지금 보는 쪽 책이 앞 */}
      <button type="button" data-tour="notes" className={`rail-btn ${notes ? 'on notes-on' : ''}`} aria-pressed={notes} onClick={onNotes}
        aria-label={notes ? '개념으로 돌아가기' : '문제집'} title={notes ? '📖 개념으로 돌아가기' : '📒 문제집'}>
        <img className="rail-img" src={notes ? '/icons/books-wrong.svg' : '/icons/books-concept.svg'} alt="" />
      </button>
      {!phone && <><span className="rail-space" />{settings}</>}
    </nav>
  );
}
