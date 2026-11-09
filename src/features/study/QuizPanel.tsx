/**
 * 문제 도전 패널. 오픈북이면 3열(개념 옆), 클로즈북·미정이면 2열 전체(시험지).
 * 선지별 해설과 내 오답 메모는 채점 직후에 함께 열린다. 연습장은 문제마다 따로.
 */
import { useState } from 'react';
import { ArrowLeft, Star, X } from 'lucide-react';
import type { QuizFilter } from '../../app/contracts';
import { quizBuckets, type QuizGenMode } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { Id, Quiz, SubjectSnapshot } from '../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { Button, Markdown, useToast } from '../../ui';
import { MediaList } from './images';

const FILTERS: { id: Exclude<QuizFilter, 'auto'>; label: string }[] = [
  { id: 'unsolved', label: '안 푼' },
  { id: 'wrong', label: '틀린' },
  { id: 'bookmarked', label: '별표' },
  { id: 'all', label: '전부' },
];

type Props = {
  snap: SubjectSnapshot;
  unitIds?: Set<Id>;
  scopeTitle: string;
  initialFilter: QuizFilter;
  openBook: boolean;
  layoutNote: string;
  onToggleLayout: () => void;
  onClose: () => void;
  /** ⚔️ 새 문제 만들기 (미생성만 / 피해서 추가 / 덮어쓰기) */
  onGenerate: (mode: QuizGenMode) => void;
  /** 이 범위에서 문제가 0개인 단원 수 */
  emptyUnits: number;
  urls: Map<string, string>; // 그림 key → URL (빈 자리는 없음)
};

type Grade = { picked: number | null; correct: boolean | null };

export function QuizPanel({ snap, unitIds, scopeTitle, initialFilter, openBook, layoutNote, onToggleLayout, onClose, onGenerate, emptyUnits, urls }: Props) {
  const buckets = quizBuckets(snap, unitIds);
  const pick = (f: QuizFilter): Exclude<QuizFilter, 'auto'> =>
    f !== 'auto' ? f : buckets.unsolved.length ? 'unsolved' : buckets.wrong.length ? 'wrong' : 'all';
  const listOf = (f: Exclude<QuizFilter, 'auto'>): Quiz[] =>
    f === 'all' ? [...buckets.unsolved, ...buckets.wrong, ...buckets.correct] : buckets[f];

  // 문제 도전으로 열면 먼저 "어떻게 풀지" 고른다. 홈 단축키처럼 묶음이 정해져 오면 바로 푼다
  const [stage, setStage] = useState<'choose' | 'solve'>(initialFilter === 'auto' ? 'choose' : 'solve');
  const [filter, setFilter] = useState(() => pick(initialFilter));
  // 푸는 동안 목록이 바뀌지 않게 열 때의 순서를 고정한다
  const [order, setOrder] = useState<Id[]>(() => listOf(pick(initialFilter)).map((q) => q.id));
  const [at, setAt] = useState(0);
  const [pads, setPads] = useState<Record<Id, string>>({});
  const [grades, setGrades] = useState<Record<Id, Grade>>({});

  const byId = new Map(snap.quizzes.map((q) => [q.id, q]));
  const quizzes = order.flatMap((id) => { const q = byId.get(id); return q && !q.retired ? [q] : []; });
  const total = buckets.unsolved.length + buckets.wrong.length + buckets.correct.length;
  const quiz = quizzes[Math.min(at, quizzes.length - 1)];

  function choose(f: Exclude<QuizFilter, 'auto'>) {
    setFilter(f);
    setOrder(listOf(f).map((q) => q.id));
    setAt(0);
    setStage('solve');
  }
  const suggest = pick('auto');

  return (
    <section className={`qp ${openBook ? 'open-book' : 'closed-book'}`} aria-label="문제 풀이">
      <header className="qp-head">
        {stage === 'solve' && <Button size="small" variant="ghost" aria-label="어떻게 풀지 다시 고르기" onClick={() => setStage('choose')}><ArrowLeft size={16} aria-hidden /></Button>}
        <div className="qp-title">
          <strong>문제 도전</strong>
          <span className="muted">{scopeTitle}</span>
        </div>
        <Button size="small" variant="ghost" onClick={onToggleLayout} title={layoutNote}>{openBook ? '시험지로 보기' : '개념 옆에 펴기'}</Button>
        <Button size="small" variant="ghost" aria-label="문제 닫기" onClick={onClose}><X size={16} aria-hidden /></Button>
      </header>

      {stage === 'choose' ? (
        <div className="qp-choose">
          <h3>어떻게 풀까요?</h3>
          {total > 0 ? (
            <div className="qp-choose-grid">
              {FILTERS.map((f) => {
                const n = listOf(f.id).length;
                const label = { unsolved: '✍️ 안 푼 문제', wrong: '❗ 틀린 문제 다시', bookmarked: '⭐ 별표한 문제', all: '🔁 전부 다시' }[f.id];
                return (
                  <button key={f.id} className={`qp-pick ${suggest === f.id ? 'suggest' : ''}`} disabled={!n} onClick={() => choose(f.id)}>
                    <strong>{label}</strong><span>{n}문제</span>
                  </button>
                );
              })}
            </div>
          ) : <p className="muted">이 범위에는 아직 문제가 없어요. 아래에서 AI로 만들어요.</p>}
          <h3>⚔️ 새 문제 만들기</h3>
          <div className="qp-choose-grid">
            <button className={`qp-pick ${total === 0 || emptyUnits > 0 ? 'suggest' : ''}`} disabled={emptyUnits === 0} onClick={() => onGenerate('empty')}>
              <strong>⚡ 미생성 단원만 채우기</strong><span>문제 없는 단원 {emptyUnits}개</span>
            </button>
            <button className="qp-pick" disabled={total === 0} onClick={() => onGenerate('append')}>
              <strong>➕ 기존 문제 피해서 추가</strong><span>지금 {total}문제와 겹치지 않게</span>
            </button>
            <button className="qp-pick" disabled={total === 0} onClick={() => onGenerate('overwrite')}>
              <strong>🔄 새로 덮어쓰기</strong><span>기존 문제는 숨김(기록 보존)</span>
            </button>
          </div>
        </div>
      ) : total === 0 ? (
        <div className="qp-empty">
          <p>이 범위에는 아직 문제가 없어요.</p>
          <Button variant="primary" onClick={() => onGenerate('empty')}>⚔️ 새 문제 만들기</Button>
        </div>
      ) : (
        <>
          <div className="qp-filters" role="tablist" aria-label="문제 묶음">
            {FILTERS.map((f) => {
              const n = listOf(f.id).length;
              return <button key={f.id} role="tab" aria-selected={filter === f.id} disabled={!n} onClick={() => choose(f.id)}>{f.label} <b>{n}</b></button>;
            })}
            <span className="qp-note muted">{layoutNote}</span>
          </div>

          {!quiz ? (
            <div className="qp-empty">
              <p>이 묶음은 다 풀었어요.</p>
              <div className="qp-row">
                {buckets.wrong.length > 0 && <Button variant="primary" onClick={() => choose('wrong')}>틀린 문제 {buckets.wrong.length}개 다시</Button>}
                <Button onClick={() => setStage('choose')}>다른 방법 고르기</Button>
              </div>
            </div>
          ) : (
            <>
              <nav className="qp-dots" aria-label="문제 번호">
                {quizzes.map((q, i) => {
                  const g = grades[q.id];
                  return <button key={q.id} aria-current={i === at ? 'step' : undefined} className={g?.correct === true ? 'ok' : g?.correct === false ? 'bad' : ''} onClick={() => setAt(i)}>{i + 1}</button>;
                })}
              </nav>
              <QuizCard
                key={quiz.id + (grades[quiz.id] ? 'g' : '')}
                quiz={quiz}
                snap={snap}
                urls={urls}
                grade={grades[quiz.id]}
                pad={pads[quiz.id] ?? ''}
                onPad={(text) => setPads((p) => ({ ...p, [quiz.id]: text }))}
                onGraded={(g) => setGrades((p) => ({ ...p, [quiz.id]: g }))}
                onRetry={() => { setGrades((p) => { const n = { ...p }; delete n[quiz.id]; return n; }); setPads((p) => ({ ...p, [quiz.id]: '' })); }}
                onNext={at < quizzes.length - 1 ? () => setAt(at + 1) : undefined}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}

function QuizCard({ quiz, snap, urls, grade, pad, onPad, onGraded, onRetry, onNext }: {
  quiz: Quiz; snap: SubjectSnapshot; urls: Map<string, string>; grade?: Grade; pad: string;
  onPad: (t: string) => void; onGraded: (g: Grade) => void; onRetry: () => void; onNext?: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const state = snap.quizStates.find((s) => s.quizId === quiz.id);
  const [picked, setPicked] = useState<number | null>(grade?.picked ?? null);
  const [shortAnswer, setShortAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [memo, setMemo] = useState(state?.feedbackMemo ?? '');
  const [busy, setBusy] = useState(false);
  const resolve = (k: string) => urls.get(k);
  const done = !!grade;
  const nodeLabel = snap.nodes.find((n) => n.id === quiz.nodeId)?.label;

  async function mutate(fn: () => Promise<unknown>) {
    if (busy) return false;
    setBusy(true);
    try { await fn(); await refresh(quiz.subjectId); return true; }
    catch { toast('저장하지 못했어요. 다시 시도해 주세요.', 'error'); return false; }
    finally { setBusy(false); }
  }

  async function submit(correct: boolean) {
    const ok = await mutate(() => port.addAttempt({ quizId: quiz.id, selectedChoice: picked, isCorrect: correct, contentHash: quiz.contentHash }));
    if (ok) onGraded({ picked, correct });
  }

  return (
    <article className="qc-card">
      <header className="qc-card-meta">
        <span>{QUIZ_FORMAT_LABEL[quiz.format]} · {quiz.source === 'ai' ? 'AI' : `기출 ${quiz.pastExamLabel ?? ''}`}{nodeLabel && ` · ${nodeLabel}`}</span>
        <button className={`qc-star ${state?.bookmarked ? 'on' : ''}`} aria-pressed={state?.bookmarked ?? false} aria-label="별표" disabled={busy}
          onClick={() => void mutate(() => port.saveQuizUserState({ quizId: quiz.id, bookmarked: !state?.bookmarked }))}><Star size={16} aria-hidden /></button>
      </header>
      {/* 문제 그림: 비어 있으면 [IMAGE_SLOT]처럼 캡처를 붙일 수 있다 */}
      {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} subjectId={snap.subject.id} />}
      <div className="qc-q"><Markdown markdown={quiz.question} resolveAsset={resolve} /></div>

      {quiz.format === 'short' ? (
        <div className="qc-short">
          <input className="ui-input" placeholder="내 답" value={shortAnswer} disabled={done || revealed} onChange={(e) => setShortAnswer(e.target.value)} />
          {!revealed && !done && <Button onClick={() => setRevealed(true)}>정답 보기</Button>}
          {(revealed || done) && <p className="qc-answer">정답 예시: <strong>{quiz.acceptedAnswers?.join(', ') || '해설 참고'}</strong></p>}
          {revealed && !done && <div className="qp-row"><Button variant="primary" disabled={busy} onClick={() => void submit(true)}>맞았어요</Button><Button disabled={busy} onClick={() => void submit(false)}>틀렸어요</Button></div>}
        </div>
      ) : (
        <ol className="qc-choices">
          {quiz.choices.map((c, i) => {
            const cls = done ? (i === quiz.answerIndex ? 'right' : i === grade.picked ? 'wrong' : 'dim') : picked === i ? 'picked' : '';
            return (
              <li key={i}>
                <button className={cls} disabled={done || busy} aria-pressed={picked === i} onClick={() => setPicked(i)}>
                  <span className="qc-num">{quiz.format === 'ox' ? '' : `${i + 1}`}</span>
                  <span>{c.text}</span>
                </button>
                {done && c.explanation && <div className="qc-expl"><Markdown markdown={c.explanation} resolveAsset={resolve} /></div>}
              </li>
            );
          })}
        </ol>
      )}

      {!done && quiz.format !== 'short' && (
        <Button variant="primary" disabled={picked === null || busy} onClick={() => void submit(picked === quiz.answerIndex)}>채점하기</Button>
      )}

      {done && (
        <section className={`qc-result ${grade.correct ? 'ok' : 'bad'}`} aria-live="polite">
          <strong>{grade.correct ? '정답이에요' : '틀렸어요'}</strong>
          {quiz.explanation && <Markdown markdown={quiz.explanation} resolveAsset={resolve} />}
          <label className="ui-field">내 오답 메모
            <textarea className="ui-input" rows={2} value={memo} placeholder="왜 헷갈렸는지 한 줄" onChange={(e) => setMemo(e.target.value)}
              onBlur={() => { if (memo !== (state?.feedbackMemo ?? '')) void mutate(() => port.saveQuizUserState({ quizId: quiz.id, feedbackMemo: memo })); }} />
          </label>
          <div className="qp-row">
            {onNext && <Button variant="primary" onClick={onNext}>다음 문제 →</Button>}
            <Button onClick={onRetry}>다시 풀기</Button>
          </div>
        </section>
      )}

      <label className="qc-pad">
        <span>연습장 <em className="muted">이 문제 전용 · 다시 풀면 비워져요</em></span>
        <textarea className="ui-input" rows={4} value={pad} onChange={(e) => onPad(e.target.value)} placeholder="계산·메모를 자유롭게" />
      </label>
    </article>
  );
}
