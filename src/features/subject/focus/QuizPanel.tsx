/** 집중모드 문제 드로어 — 마인드맵 위 오른쪽에서 열린다. 카드 · 풀이 저장은 문제집과 같은 것을 쓴다 */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { quizBlockIds, resultOf } from '../../../core';
import type { Id, Quiz, QuizAttempt, SubjectSnapshot } from '../../../types/schema';
import { Button } from '../../../ui';
import { CardTools, QuizCard } from '../quiz/QuizCard';
import { useSaveQuizAttempt } from '../quiz/useSaveQuizAttempt';

function Question({ quiz, number, snap, urls, onLook }: { quiz: Quiz; number: number; snap: SubjectSnapshot; urls: Map<string, string>; onLook: (blockId: Id) => void }) {
  const save = useSaveQuizAttempt();
  const busy = useRef(false);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [round, setRound] = useState(0);
  async function choose(index: number | null, correct: boolean) {
    if (attempt || busy.current) return;
    busy.current = true;
    try { await save(quiz, crypto.randomUUID(), index, correct, false, (_id, row) => setAttempt(row)); }
    finally { busy.current = false; }
  }
  return (
    <div className="wb-question">
      <QuizCard quiz={quiz} snap={snap} urls={urls} asked={quizBlockIds(quiz, snap.blocks)[0]} rows={attempt ? [attempt] : []} result={attempt ? resultOf(attempt) : undefined}
        showAll={!!attempt || revealed} round={round} onLook={onLook} answer={answer} revealed={revealed} onAnswer={setAnswer} onReveal={() => setRevealed(true)} choose={choose}
        header={<header className="wb-question-head"><span>{number}.</span><div className="wb-question-tools"><CardTools quiz={quiz} snap={snap} /></div></header>} />
      {attempt && !attempt.id.startsWith('tmp-') && <div className="wb-question-actions">
        <Button size="small" variant="ghost" onClick={() => { setAttempt(null); setAnswer(''); setRevealed(false); setRound(round + 1); }}>다시 답하기</Button>
      </div>}
    </div>
  );
}

export function QuizPanel({ stopKey, title, quizzes, snap, urls, onPrev, onNext, onClose, onLook }: {
  /** 지금 개념 — 바뀌면 새로 풀기 */
  stopKey: string;
  title: string;
  quizzes: Quiz[];
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  onLook: (blockId: Id) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  // 다른 개념으로 넘어가면 맨 위부터, 화면 읽기도 새 제목부터
  useEffect(() => { if (body.current) body.current.scrollTop = 0; heading.current?.focus({ preventScroll: true }); }, [stopKey]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .toc-open, .set-float')) return;
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      close.current();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  return (
    <aside className="fm-drawer" role="dialog" aria-label="문제 풀기">
      <header className="fm-drawer-head">
        <div className="fm-drawer-nav">
          <Button size="small" variant="ghost" disabled={!onPrev} onClick={onPrev}><ArrowLeft size={15} aria-hidden /> 이전 개념</Button>
          <Button size="small" variant="ghost" disabled={!onNext} onClick={onNext}>다음 개념 <ArrowRight size={15} aria-hidden /></Button>
          <Button size="small" variant="ghost" className="fm-drawer-close" onClick={onClose}>닫기 <X size={15} aria-hidden /></Button>
        </div>
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
      </header>
      <div className="fm-drawer-body" ref={body}>
        {quizzes.map((q, i) => <Question key={`${stopKey}:${q.id}:${q.contentHash}`} quiz={q} number={i + 1} snap={snap} urls={urls} onLook={onLook} />)}
      </div>
    </aside>
  );
}
