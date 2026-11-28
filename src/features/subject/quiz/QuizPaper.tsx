import { useEffect, useRef } from 'react';
import type { Id, Quiz, SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown } from '../../../ui';
import { MediaList } from '../images';
import { CloseIcon } from './SolveIcons';
import './QuizPaper.css';

export function QuizPaper({ quizzes, snap, urls, currentId, onOpen, onClose }: {
  quizzes: Quiz[];
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  currentId?: Id;
  onOpen: (index: number) => void;
  onClose?: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (current.current) current.current.focus();
    else heading.current?.focus({ preventScroll: true });
  }, []);
  const resolveAsset = (key: string) => urls.get(key);
  return (
    <section className="quiz-paper qp" aria-label="시험지">
      <header className="qp-head quiz-paper-head">
        <h2 tabIndex={-1} ref={heading}>시험지</h2>
        <span className="muted">{quizzes.length}문제</span>
        {onClose && <Button size="small" variant="ghost" onClick={onClose} aria-label="시험지 닫기" title="시험지 닫기"><CloseIcon /></Button>}
      </header>
      {quizzes.length ? <ol className="quiz-paper-list">
        {quizzes.map((quiz, index) => (
          <li key={quiz.id} className="quiz-paper-question">
            <div className="quiz-paper-question-head">
              <strong>{index + 1}.</strong>
              <button type="button" className="ui-button ghost small" ref={quiz.id === currentId ? current : undefined}
                aria-label={`${index + 1}번 문제 풀기`} onClick={() => onOpen(index)}>풀기</button>
            </div>
            {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} />}
            <Markdown markdown={quiz.question} resolveAsset={resolveAsset} />
            {quiz.format !== 'short' && <ol className="quiz-paper-choices">
              {quiz.choices.map((choice, i) => <li key={i}><Markdown markdown={choice.text} resolveAsset={resolveAsset} /></li>)}
            </ol>}
          </li>
        ))}
      </ol> : <p className="quiz-paper-empty muted">풀 문제가 없어요.</p>}
    </section>
  );
}
