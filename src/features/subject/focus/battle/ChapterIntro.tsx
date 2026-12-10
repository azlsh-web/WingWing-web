import { useEffect, useId, useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { GameChapterText } from '../../../../core/workflow/game';
import { GameAvatar } from './GameAvatar';
import type { ChapterGuideNpc } from './mapLayout';
import './ChapterIntro.css';

export function ChapterIntro({ game, guide, portraitUrl, onClose, onStart = onClose }: {
  game: GameChapterText;
  guide?: ChapterGuideNpc;
  portraitUrl?: string;
  onClose: () => void;
  onStart?: () => void;
}) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);

  return <section
    ref={panel}
    className="mm-chapter-intro"
    aria-labelledby={titleId}
    tabIndex={-1}
    onPointerDown={(event) => event.stopPropagation()}
  >
    <header className="mm-chapter-intro-head">
      <span className="mm-vn-avatar">
        <GameAvatar url={portraitUrl} fallback={guide?.avatarEmoji ?? '🧭'} />
      </span>
      <strong>{guide?.name ?? '탐험 안내원'}</strong>
      <button type="button" className="mm-vn-close" aria-label="장 안내 닫기" onClick={onClose}><X size={17} aria-hidden /></button>
    </header>
    <h2 id={titleId}>{game.bigQuestion || '장 안내'}</h2>
    {game.bigPicture && <p className="mm-chapter-big-picture">{game.bigPicture}</p>}
    <div className="mm-chapter-intro-details">
      {game.flow.length > 0 && <section>
        <h3>탐험 흐름</h3>
        <ol>{game.flow.map((step, index) => <li key={index}>{step}</li>)}</ol>
      </section>}
      {(game.caseTitle || game.caseSteps.length > 0) && <section>
        <h3>{game.caseTitle || '사례'}</h3>
        {game.caseSteps.length > 0 && <ul>{game.caseSteps.map((step, index) => <li key={index}>{step}</li>)}</ul>}
      </section>}
    </div>
    <footer><button type="button" className="fb-primary-btn" onClick={onStart}>탐험 시작 <ArrowRight size={16} aria-hidden /></button></footer>
  </section>;
}
