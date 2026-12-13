import type { ReactNode } from 'react';
import { Gamepad2, X } from 'lucide-react';
import './Rail.css';

/** 목차 아이콘: 점 + 굵은 막대 세 줄(가운데만 짧게). 글자색 한 가지로 칠한다 (사용자 2026-12-01) */
function TocIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx={2.3} cy={6.6} r={1.3} />
      <circle cx={2.3} cy={12} r={1.3} />
      <circle cx={2.3} cy={17.4} r={1.3} />
      <rect x={6.5} y={5.3} width={16.5} height={2.6} rx={1.3} />
      <rect x={6.5} y={10.7} width={11.2} height={2.6} rx={1.3} />
      <rect x={6.5} y={16.1} width={16.5} height={2.6} rx={1.3} />
    </svg>
  );
}

/** 집중모드 켜고 끄기 — 탑뷰 개념 탐험 · 학습 모드 */
export function FocusRailButton({ on, disabled, onToggle }: { on: boolean; disabled?: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`rail-btn rail-focus${on ? ' on' : ''}`} aria-label="탐험 맵" aria-pressed={on} data-tip={on ? '탐험 맵 닫기' : '탐험 맵'} disabled={disabled} onClick={onToggle}>
      <Gamepad2 size={22} aria-hidden />
    </button>
  );
}

export function Rail({ tocOpen, leading, onToc, tools, trailing }: {
  tocOpen: boolean;
  leading?: ReactNode;
  onToc: () => void;
  tools?: ReactNode;
  trailing: ReactNode;
}) {
  return (
    <nav className="subject-rail" aria-label="학습 도구">
      {/* PC: D-n · 🏠 · ☰ · 개념 · 문제집 · 🎮 … 맨 아래 ⚙ — 구분선 없이 같은 간격 (사용자 2026-12-13). 폰 아래 막대: 🏠(위에 D-n) · ☰ · 개념 · 문제집 · 🎮 · ⚙
          버튼 이름은 data-tip — PC에서 마우스를 올리거나 키보드로 오면 바로 옆에 뜬다(Rail.css). title은 늦게 떠서 없는 것처럼 보였다 */}
      {leading}
      <button type="button" data-tour="toc" className={`rail-btn rail-panel-btn rail-toc${tocOpen ? ' on' : ''}`} onClick={onToc} aria-expanded={tocOpen}
        aria-label="목차" data-tip={tocOpen ? '목차 닫기' : '목차 열기'}>
        {tocOpen ? <X size={20} aria-hidden /> : <TocIcon />}
      </button>
      {tools}
      {trailing}
    </nav>
  );
}
