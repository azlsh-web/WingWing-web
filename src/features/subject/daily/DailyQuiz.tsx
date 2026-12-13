/**
 * 오늘의 학습 — 문제 단계 (복습 · 단원 문제 · 틀린 문제 다시). 한 문제씩 풀고 [다음 문제].
 * 문제 카드 · 저장은 문제집과 같은 것을 쓴다(QuizCard · useSaveQuizAttempt) — 풀이는 문제집에서 푼 것과 똑같이 기록된다.
 * 문제 목록은 단계를 시작할 때 정해 넘겨받는다 (풀면서 목록이 줄어들면 몇 번째인지 흔들린다).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { resultOf } from '../../../core';
import { QUIZ_FORMAT_LABEL, type Id, type QuizAttempt, type SubjectSnapshot } from '../../../types/schema';
import { NodeLabel } from '../../../ui';
import { CardTools, QuizCard } from '../quiz/QuizCard';
import { useSaveQuizAttempt } from '../quiz/useSaveQuizAttempt';

type Props = {
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  /** 이 단계의 문제 (순서대로) */
  quizIds: Id[];
  /** 단계 이름 ("복습" · "문제 풀기") */
  title: string;
  /** 다 풀었거나 그만할 때 → 길로 */
  onDone: () => void;
};

export function DailyQuiz({ snap, urls, quizIds, title, onDone }: Props) {
  const byId = useMemo(() => new Map(snap.quizzes.map((q) => [q.id, q])), [snap.quizzes]);
  const labelOf = useMemo(() => new Map(snap.nodes.map((n) => [n.id, n.label])), [snap.nodes]);
  // 도중에 내려간 문제는 건너뛴다
  const list = quizIds.flatMap((id) => byId.get(id) ?? []);
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [right, setRight] = useState(0);
  const save = useSaveQuizAttempt();
  const picked = useRef<Id | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const quiz = list[index];
  const answered = !!attempt;
  // 답을 고르면 [다음 문제]로 초점을 옮긴다 — Enter로 넘어간다
  useEffect(() => { if (answered) nextButton.current?.focus({ preventScroll: true }); }, [answered]);

  if (!quiz) {
    return (
      <div className="dy-run">
        <p className="dy-run-empty">이 단계의 문제를 찾지 못했어요.</p>
        <div className="dy-run-nav"><button type="button" className="ui-button primary" onClick={onDone}>길로 돌아가기</button></div>
      </div>
    );
  }

  function choose(choice: number | null, correct: boolean) {
    // 한 문제에 답은 한 번 — 저장이 끝나기 전에 [다음 문제]로 넘어가도 다음 문제를 막지 않게, 어느 문제에 답했는지로 가린다
    if (!quiz || picked.current === quiz.id) return;
    const id = quiz.id;
    picked.current = id;
    void save(quiz, crypto.randomUUID(), choice, correct, false, (_id, row) => {
      // 맞힌 수: 고른 순간 세고, 저장에 실패하면 되돌린다
      if (correct && row?.id.startsWith('tmp-')) setRight((n) => n + 1);
      if (correct && !row) setRight((n) => n - 1);
      if (picked.current !== id) return; // 이미 다음 문제로 넘어갔다
      setAttempt(row);
      if (!row) picked.current = null; // 저장 실패 → 다시 고를 수 있게
    });
  }
  const last = index === list.length - 1;
  function next() {
    if (last) { onDone(); return; }
    picked.current = null;
    setAttempt(null);
    setIndex(index + 1);
  }

  const formatLabel = quiz.format === 'mc5' && quiz.choices.length === 4 ? '4지선다' : QUIZ_FORMAT_LABEL[quiz.format];
  const unit = labelOf.get(quiz.nodeId);
  const doneCount = index + (answered ? 1 : 0);
  return (
    <div className="dy-run">
      <header className="dy-run-head">
        <span className="dy-run-title">{title}</span>
        {right > 0 && <span className="dy-run-right">맞힌 문제 {right}개</span>}
        <span className="dy-run-count" aria-label={`${list.length}문제 중 ${index + 1}번째`}>{index + 1} / {list.length}</span>
      </header>
      <div className="dy-bar" role="progressbar" aria-label="이 단계에서 푼 문제" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={doneCount}>
        <i style={{ width: `${Math.round((doneCount / list.length) * 100)}%` }} />
      </div>
      <div className="read-box dy-card" data-result={attempt ? resultOf(attempt) : undefined}>
        <QuizCard key={quiz.id} quiz={quiz} snap={snap} urls={urls} rows={attempt ? [attempt] : []} result={attempt ? resultOf(attempt) : undefined}
          showAll={answered} answer="" revealed={false} onAnswer={() => {}} onReveal={() => {}} choose={choose}
          header={<header className="dy-q-head">
            <span className="dy-q-label">{formatLabel}{unit && <span className="dy-q-unit"> · <NodeLabel label={unit} /></span>}</span>
            <CardTools quiz={quiz} snap={snap} />
          </header>} />
      </div>
      <div className="dy-run-nav">
        {answered
          ? <button type="button" ref={nextButton} className="ui-button primary" onClick={next}>{last ? '이 단계 끝내기' : '다음 문제'}</button>
          : <button type="button" className="ui-button ghost" onClick={next}>{last ? '건너뛰고 끝내기' : '건너뛰기'}</button>}
      </div>
    </div>
  );
}
