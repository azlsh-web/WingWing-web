import type { ReactNode } from 'react';
import { X } from 'lucide-react';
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

export function Rail({ tocOpen, leading, onToc, tools, trailing }: {
  tocOpen: boolean;
  leading?: ReactNode;
  onToc: () => void;
  tools?: ReactNode;
  trailing: ReactNode;
}) {
  return (
    <nav className="subject-rail" aria-label="학습 도구">
      {leading}
      {tools}
      {/* PC는 ☰ 목차부터 맨 아래로 붙는다 (☰ ⚙) — 폰은 tools가 없어 ☰가 맨 앞 */}
      <button type="button" data-tour="toc" className={`rail-btn rail-panel-btn rail-toc${tocOpen ? ' on' : ''}`} onClick={onToc} aria-expanded={tocOpen}
        aria-label="목차" title={tocOpen ? '목차 닫기' : '목차 열기'}>
        {tocOpen ? <X size={20} aria-hidden /> : <TocIcon />}
      </button>
      {trailing}
    </nav>
  );
}
