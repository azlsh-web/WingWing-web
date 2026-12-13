/**
 * 용어 퀴즈 창 — 개념의 뜻을 보고, 헷갈리기 쉬운 용어 넷 가운데 맞는 것을 고른다.
 * 틀리면 정답 개념과 고른 개념의 뜻을 나란히 보여 주고(가려 보기), 다 풀면 헷갈린 짝을 모아 보여 준다 (뽑기 · 채점 규칙은 termQuiz.ts).
 * 답을 고를 때마다 부르는 쪽에 넘긴다. 기억 단계와 헷갈린 짝 저장은 부르는 쪽이 한다.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { BookOpen, X } from 'lucide-react';
import { Button, Markdown, Modal } from '../../../../ui';
import { pairKey, type Confusion } from './confusions';
import type { ReviewEntry } from './review';
import { gradeTerm, pickTermRound, termCard, type TermAnswer, type TermCard, type TermQuestion } from './termQuiz';
import './TermQuiz.css';

type Step = 'quiz' | 'done';

/** 창을 열 때 정해 두는 이번 판 */
interface Quiz {
  round: readonly TermQuestion[];
  /** 보기에 나오는 개념의 용어와 뜻 (가리지 않은 것) */
  cards: ReadonlyMap<string, TermCard>;
}

/** 숫자 글쇠 → 보기 자리 (0부터). 숫자 줄에 다른 글자가 놓인 자판에서도 자리로 받는다 */
function choiceIndexOf(event: KeyboardEvent<HTMLElement>): number | null {
  const digit = /^[1-9]$/.test(event.key) ? event.key : /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
  return digit ? Number(digit) - 1 : null;
}

/** 문제 화면의 내용 — 뜻, 보기 넷, 고른 뒤의 설명과 다음 버튼. 상태와 글쇠는 TermQuiz가 맡는다 */
export function TermQuizPaper({ question, index, total, answer, cards, actionsRef, onChoose, onNext, onOpenBoard }: {
  question: TermQuestion;
  /** 지금 문제 자리 (0부터) */
  index: number;
  total: number;
  /** 이 문제에 고른 답 (아직 안 골랐으면 없다) */
  answer?: TermAnswer;
  cards: ReadonlyMap<string, TermCard>;
  actionsRef?: RefObject<HTMLDivElement | null>;
  onChoose: (nodeId: string) => void;
  onNext: () => void;
  /** 틀린 뒤 정답 개념의 게시판 열기 (열 수 없는 개념이면 넘기지 않는다) */
  onOpenBoard?: (nodeId: string) => void;
}) {
  const labelId = useId();
  const termOf = (nodeId: string) => cards.get(nodeId)?.term ?? question.choices.find((choice) => choice.nodeId === nodeId)?.term ?? '';
  const rightCard = cards.get(question.nodeId);
  const pickedCard = answer && cards.get(answer.pickedId);

  return <>
    <p className="mm-term-progress">
      <span aria-hidden>{index + 1}/{total}</span>
      <span className="sr-only">{total}문제 중 {index + 1}번째</span>
    </p>
    <p id={labelId} className="mm-term-label">이 뜻에 맞는 용어는?</p>
    <p className="mm-term-meaning" aria-live="polite" aria-atomic="true"><Markdown inline markdown={question.meaning} /></p>
    {/* 고른 뒤에도 버튼을 끄지 않는다 (누르던 버튼이 꺼지면 글쇠 자리를 잃는다) */}
    <div className="mm-term-choices" role="group" aria-labelledby={labelId}>
      {question.choices.map((choice, at) => {
        const right = Boolean(answer) && choice.nodeId === question.nodeId;
        const wrong = Boolean(answer) && !right && choice.nodeId === answer?.pickedId;
        // 다음 버튼을 두 번 누른 둘째 누름이 새 문제의 보기에 닿아도 받지 않는다 (event.detail = 이어 누른 횟수)
        return <button key={choice.nodeId} type="button" className={`mm-term-choice${right ? ' is-right' : ''}${wrong ? ' is-wrong' : ''}`}
          aria-disabled={answer ? true : undefined} onClick={(event) => { if (event.detail <= 1) onChoose(choice.nodeId); }}>
          <span className="mm-term-key">{at + 1}</span>
          <span className="mm-term-choice-text"><Markdown inline markdown={choice.term} /></span>
          {(right || wrong) && <span className="mm-term-mark">{right ? '정답' : '내 답'}</span>}
        </button>;
      })}
    </div>
    <div className="mm-term-feedback" aria-live="polite">
      {answer?.correct && <>
        <p className="mm-term-verdict">맞았어요.</p>
        {rightCard && <p className="mm-term-line">
          <strong><Markdown inline markdown={rightCard.term} /></strong>: <Markdown inline markdown={rightCard.meaning} />
        </p>}
      </>}
      {answer && !answer.correct && <>
        <h3 className="mm-term-heading">가려 보기</h3>
        <div className="mm-term-compare">
          <div className="mm-term-card is-right">
            <p className="mm-term-card-label">정답</p>
            <p className="mm-term-card-term"><Markdown inline markdown={termOf(question.nodeId)} /></p>
            {rightCard && <p className="mm-term-card-meaning"><Markdown inline markdown={rightCard.meaning} /></p>}
          </div>
          <div className="mm-term-card is-mine">
            <p className="mm-term-card-label">내가 고른 것</p>
            <p className="mm-term-card-term"><Markdown inline markdown={termOf(answer.pickedId)} /></p>
            {pickedCard && <p className="mm-term-card-meaning"><Markdown inline markdown={pickedCard.meaning} /></p>}
          </div>
        </div>
        {onOpenBoard && <Button className="mm-term-board" aria-label={`${rightCard?.title ?? termOf(question.nodeId)} 게시판 열기`} onClick={() => onOpenBoard(question.nodeId)}>
          <BookOpen size={15} aria-hidden />게시판 열기
        </Button>}
      </>}
    </div>
    {answer && <div ref={actionsRef} className="mm-term-actions">
      <Button variant="primary" onClick={onNext}>{index + 1 >= total ? '결과 보기' : '다음'}</Button>
    </div>}
  </>;
}

/** 결과 화면의 내용 — 맞힌 수와 헷갈린 짝 */
export function TermQuizResult({ answers, cards, onClose }: {
  answers: readonly TermAnswer[];
  cards: ReadonlyMap<string, TermCard>;
  onClose: () => void;
}) {
  const rightCount = answers.filter((answer) => answer.correct).length;
  // 헷갈린 짝: 묻는 개념과 고른 개념. 같은 짝은 한 번만 적는다
  const pairs = answers.filter((answer) => !answer.correct)
    .filter((answer, at, list) => list.findIndex((other) => pairKey(other.nodeId, other.pickedId) === pairKey(answer.nodeId, answer.pickedId)) === at);
  const termOf = (nodeId: string) => cards.get(nodeId)?.term ?? '';

  return <>
    <p className="mm-term-score">{answers.length}문제 중 {rightCount}문제를 맞혔어요.</p>
    {pairs.length > 0 ? <>
      <h3 className="mm-term-heading">헷갈린 짝</h3>
      <ul className="mm-term-pairs">{pairs.map((answer) => <li key={pairKey(answer.nodeId, answer.pickedId)} className="mm-term-pair">
        <span className="mm-term-pair-term"><Markdown inline markdown={termOf(answer.nodeId)} /></span>
        <span className="mm-term-pair-arrow">↔</span>
        <span className="mm-term-pair-term"><Markdown inline markdown={termOf(answer.pickedId)} /></span>
      </li>)}</ul>
      <p className="mm-term-closing">다음 용어 퀴즈에서 이 짝이 먼저 나와요.</p>
    </> : <p className="mm-term-closing">모두 가려냈어요.</p>}
    <div className="mm-term-actions">
      <Button variant="primary" onClick={onClose}>닫기</Button>
    </div>
  </>;
}

export function TermQuiz({ entries, now, confusions, onAnswer, onOpenBoard, readableNodeIds, onClose, random }: {
  entries: readonly ReviewEntry[];
  /** 창을 열 때의 시각 (ms) */
  now: number;
  /** 열 때의 헷갈린 짝 */
  confusions?: readonly Confusion[];
  /** 문제 하나를 답할 때마다 부른다 (저장은 부르는 쪽 몫) */
  onAnswer: (answer: TermAnswer) => void;
  /** 틀린 뒤 '게시판 열기' (readableNodeIds에 든 개념에만 버튼을 둔다) */
  onOpenBoard?: (nodeId: string) => void;
  readableNodeIds?: ReadonlySet<string>;
  onClose: () => void;
  /** 테스트용 (없으면 Math.random) */
  random?: () => number;
}) {
  // 이번 판은 창을 열 때 정한다 — 답할 때마다 기억과 헷갈린 짝이 바뀌어도 남은 문제가 달라지지 않게
  const [quiz] = useState<Quiz>(() => {
    const round = pickTermRound(entries, now, random ?? Math.random, confusions);
    const shown = new Set(round.flatMap((question) => question.choices.map((choice) => choice.nodeId)));
    const cards = new Map<string, TermCard>();
    for (const entry of entries) {
      if (!shown.has(entry.nodeId) || cards.has(entry.nodeId)) continue;
      const card = termCard(entry);
      if (card) cards.set(entry.nodeId, card);
    }
    return { round, cards };
  });
  const { round, cards } = quiz;
  const [step, setStep] = useState<Step>('quiz');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<readonly TermAnswer[]>([]);
  const stepRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  // 답을 넘긴 마지막 문제 자리 — 빠르게 두 번 눌러도 한 문제에 한 번만 답한다
  const answeredRef = useRef(-1);

  const question = round[index];
  const answer = answers[index];

  // 문제가 바뀌면 그 문제 맨 위로, 답을 고르면 다음 버튼으로 간다
  useEffect(() => {
    if (step === 'quiz' && answer) actionsRef.current?.querySelector('button')?.focus();
    else stepRef.current?.focus();
  }, [index, step, answer]);

  const choose = (pickedId: string) => {
    if (!question || answeredRef.current >= index) return;
    answeredRef.current = index;
    const graded = gradeTerm(question, pickedId);
    setAnswers((prev) => [...prev, graded]);
    onAnswer(graded);
  };
  const next = () => {
    if (!answer) return;
    if (index + 1 >= round.length) setStep('done');
    else setIndex(index + 1);
  };

  const onQuizKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.repeat) {
      // 글쇠를 누르고 있어도 한 번만 받는다 (새로 뜬 다음 버튼이 이어서 눌려 가려 보기를 건너뛰지 않게)
      if (event.key === 'Enter') event.preventDefault();
      return;
    }
    const at = choiceIndexOf(event);
    const choice = at === null ? undefined : question?.choices[at];
    if (!choice) return;
    event.preventDefault();
    choose(choice.nodeId);
  };

  return <Modal open title="용어 퀴즈" onClose={onClose} aside={
    <button type="button" className="mm-term-close" aria-label="용어 퀴즈 닫기" title="닫기" onClick={onClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-term">
      {!round.length && <section ref={stepRef} tabIndex={-1} className="mm-term-step" aria-label="안내">
        <p className="mm-term-empty">아직 낼 문제가 없어요. 몹을 이기면 그 개념의 용어가 여기에 나와요.</p>
        <div className="mm-term-actions">
          <Button variant="primary" onClick={onClose}>닫기</Button>
        </div>
      </section>}

      {question && step === 'quiz' && <section ref={stepRef} tabIndex={-1} className="mm-term-step" aria-label="문제" onKeyDown={onQuizKey}>
        <TermQuizPaper question={question} index={index} total={round.length} answer={answer} cards={cards} actionsRef={actionsRef}
          onChoose={choose} onNext={next} onOpenBoard={readableNodeIds?.has(question.nodeId) ? onOpenBoard : undefined} />
      </section>}

      {round.length > 0 && step === 'done' && <section ref={stepRef} tabIndex={-1} className="mm-term-step" aria-label="결과">
        <TermQuizResult answers={answers} cards={cards} onClose={onClose} />
      </section>}
    </div>
  </Modal>;
}
