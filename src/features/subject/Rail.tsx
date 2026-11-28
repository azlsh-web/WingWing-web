import type { ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import './Rail.css';

export function Rail({ tocOpen, leading, onToc, trailing }: {
  tocOpen: boolean;
  leading?: ReactNode;
  onToc: () => void;
  trailing: ReactNode;
}) {
  return (
    <nav className="subject-rail" aria-label="학습 도구">
      {leading}
      <button type="button" data-tour="toc" className={`rail-btn ${tocOpen ? 'on' : ''}`} onClick={onToc} aria-expanded={tocOpen}
        aria-label="목차" title={tocOpen ? '목차 닫기' : '목차 열기'}>
        {tocOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
      </button>
      {trailing}
    </nav>
  );
}
