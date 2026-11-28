import { useEffect, useId, useRef } from 'react';
import type { Id, Quiz, SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown } from '../../../ui';
import { MediaList } from '../images';
import { CloseIcon } from './SolveIcons';
import './QuizPaper.css';

export function QuizPaper({ quizzes, snap, urls, currentId, selectedChoices, onChoose, onOpen, onClose }: {
  quizzes: Quiz[];
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  currentId?: Id;
  selectedChoices: ReadonlyMap<Id, number | null | undefined>;
  onChoose: (questionIndex: number, choiceIndex: number) => void;
  onOpen: (index: number) => void;
  onClose?: () => void;
}) {
  const choicePrefix = useId();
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
        {quizzes.map((quiz, index) => {
          const picked = selectedChoices.get(quiz.id);
          const answered = picked != null;
          const ox = quiz.format === 'ox';
          const correctChoice = quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex];
          const correct = quiz.answerIndex == null ? '' : ox ? correctChoice?.text : `${quiz.answerIndex + 1}번`;
          const explanations = answered && picked !== quiz.answerIndex ? [
            { label: '해설', text: quiz.explanation },
            { label: '정답 선지 해설', text: correctChoice?.explanation },
            { label: '고른 선지 해설', text: quiz.choices[picked]?.explanation },
          ].map(({ label, text }) => ({ label, text: text?.trim() ?? '' })) : [];
          return (
            <li key={quiz.id} className="quiz-paper-question">
              <div className="quiz-paper-question-head">
                <strong>{index + 1}.</strong>
                <button type="button" className="ui-button ghost small" ref={quiz.id === currentId ? current : undefined}
                  aria-label={`${index + 1}번 문제 풀기`} onClick={() => onOpen(index)}>풀기</button>
              </div>
              {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} />}
              <Markdown markdown={quiz.question} resolveAsset={resolveAsset} />
              {quiz.format !== 'short' && <>
                <ol className={`quiz-paper-choices ${ox ? 'is-ox' : ''}`} aria-label={`${index + 1}번 문제 선지`}>
                  {quiz.choices.map((choice, i) => {
                    const label = `${choicePrefix}-${index}-${i}`;
                    const tone = answered && i === quiz.answerIndex ? 'is-hit' : picked === i ? 'is-miss' : '';
                    return <li key={i} className={tone}>
                      <div id={label} className="quiz-paper-choice-label" inert>
                        {!ox && <span>{i + 1}.</span>}
                        <Markdown markdown={choice.text} resolveAsset={resolveAsset} />
                      </div>
                      <button type="button" className="quiz-paper-choice"
                        aria-labelledby={label} aria-pressed={picked === i} aria-disabled={answered}
                        onClick={answered ? undefined : () => onChoose(index, i)} />
                    </li>;
                  })}
                </ol>
                <div className="quiz-paper-result" role="status">
                  {answered && (picked === quiz.answerIndex ? '정답이에요.' : `오답이에요.${correct ? ` 정답은 ${correct}입니다.` : ''}`)}
                </div>
                {explanations.filter(({ text }, i) => text && explanations.findIndex((entry) => entry.text === text) === i)
                  .map(({ label, text }) => <div key={label} className="quiz-paper-explanation">
                    <strong>{label}</strong>
                    <Markdown markdown={text} resolveAsset={resolveAsset} />
                  </div>)}
              </>}
            </li>
          );
        })}
      </ol> : <p className="quiz-paper-empty muted">풀 문제가 없어요.</p>}
    </section>
  );
}
