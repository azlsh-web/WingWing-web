/**
 * 문제 도전 패널. 오픈북이면 3열(개념 옆), 클로즈북·미정이면 2열 전체(시험지).
 * 선지별 해설과 내 오답 메모는 채점 직후에 함께 열린다. 연습장은 문제마다 따로.
 */
import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import type { QuizFilter } from '../../../app/contracts';
import { quizBuckets, type QuizSet } from '../../../core';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { Id, Quiz, QuizFormat, SubjectSnapshot } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, Markdown, useToast } from '../../../ui';
import { MediaList } from '../images';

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
  /** 풀이 방식 안내 한 줄 (예: "기말(클로즈북) — 5지선다는 개념을 가리고 풀어요") */
  layoutNote?: string;
  /** 지금 보는 문제가 바뀔 때 (오픈북이면 2열을 그 단원으로, 클로즈북 5지선다면 2열을 흐리게) */
  onCurrent?: (quiz: Quiz | undefined, graded: boolean) => void;
  onClose?: () => void; // 없으면 닫기 버튼을 그리지 않는다 (📒 오답노트 탭)
  /** 방금 만든 문제만 풀 때 (⚔️ 도전 직후). 없으면 오답노트처럼 묶음으로 */
  onlyIds?: Id[];
  title?: string;
  /** ⚔️ 새 문제 만들기로 가기 */
  onMore?: () => void;
  urls: Map<string, string>; // 그림 key → URL (빈 자리는 없음)
  /** ⚔️에서 고른 유형만 */
  format?: QuizFormat | null;
  /** ⚔️에서 고른 문제집만 (공식 · 친구 id) */
  set?: QuizSet;
};

type Grade = { picked: number | null; correct: boolean | null };

export function QuizPanel({ snap, unitIds, scopeTitle, initialFilter, layoutNote, onCurrent, onClose, onlyIds, title, onMore, urls, format, set }: Props) {
  const buckets = quizBuckets(snap, unitIds, format, set);
  const pick = (f: QuizFilter): Exclude<QuizFilter, 'auto'> =>
    f !== 'auto' ? f : buckets.unsolved.length ? 'unsolved' : buckets.wrong.length ? 'wrong' : 'all';
  const listOf = (f: Exclude<QuizFilter, 'auto'>): Quiz[] =>
    f === 'all' ? [...buckets.unsolved, ...buckets.wrong, ...buckets.correct] : buckets[f];

  const [filter, setFilter] = useState(() => pick(initialFilter));
  // 푸는 동안 목록이 바뀌지 않게 열 때의 순서를 고정한다
  const [order, setOrder] = useState<Id[]>(() => onlyIds ?? listOf(pick(initialFilter)).map((q) => q.id));
  const [at, setAt] = useState(0);
  const [pads, setPads] = useState<Record<Id, string>>({});
  const [grades, setGrades] = useState<Record<Id, Grade>>({});

  const byId = new Map(snap.quizzes.map((q) => [q.id, q]));
  const quizzes = order.flatMap((id) => { const q = byId.get(id); return q && !q.retired ? [q] : []; });
  const total = buckets.unsolved.length + buckets.wrong.length + buckets.correct.length;
  const quiz = quizzes[Math.min(at, quizzes.length - 1)];

  const currentId = quiz?.id;
  const graded = !!(currentId && grades[currentId]);
  useEffect(() => { onCurrent?.(currentId ? byId.get(currentId) : undefined, graded); }, [currentId, graded]); // eslint-disable-line react-hooks/exhaustive-deps -- 문제·채점이 바뀔 때만 알린다
  useEffect(() => () => onCurrent?.(undefined, false), []); // eslint-disable-line react-hooks/exhaustive-deps -- 닫으면 2열을 원래대로

  function choose(f: Exclude<QuizFilter, 'auto'>) {
    setFilter(f);
    setOrder(listOf(f).map((q) => q.id));
    setAt(0);
  }

  return (
    <section className="qp" aria-label="문제 풀이">
      <header className="qp-head">
        <div className="qp-title">
          <strong>{title ?? '📒 오답노트'}</strong>
          <span className="muted">{scopeTitle}</span>
        </div>
        {onClose && <Button size="small" variant="ghost" aria-label="문제 닫기" onClick={onClose}><X size={16} aria-hidden /></Button>}
      </header>

      {!onlyIds && total === 0 ? (
        <div className="qp-empty">
          <p>이 범위에는 아직 문제가 없어요.</p>
          {onMore && <Button variant="primary" onClick={onMore}>⚔️ 새 문제 만들기</Button>}
        </div>
      ) : (
        <>
          {onlyIds ? <p className="qp-note muted">문제 {quizzes.length}개{layoutNote ? ` · ${layoutNote}` : ''}</p> : <div className="qp-filters" role="tablist" aria-label="문제 묶음">
            {FILTERS.map((f) => {
              const n = listOf(f.id).length;
              return <button key={f.id} role="tab" aria-selected={filter === f.id} disabled={!n} onClick={() => choose(f.id)}>{f.label} <b>{n}</b></button>;
            })}
            {layoutNote && <span className="qp-note muted">{layoutNote}</span>}
          </div>}

          {!quiz ? (
            <div className="qp-empty">
              <p>이 묶음은 다 풀었어요.</p>
              <div className="qp-row">
                {buckets.wrong.length > 0 && <Button variant="primary" onClick={() => choose('wrong')}>틀린 문제 {buckets.wrong.length}개 다시</Button>}
                {onMore && <Button onClick={onMore}>⚔️ 새 문제 더 만들기</Button>}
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
                hide={{ format: !!format, author: !!set, node: (snap.nodes.find((n) => n.id === quiz.nodeId)?.label ?? '') === scopeTitle }}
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

function QuizCard({ quiz, snap, urls, grade, pad, onPad, onGraded, onRetry, onNext, hide }: {
  /** 패널 제목에 이미 있는 정보는 카드 머리에서 뺀다 (유형·문제집·단원) */
  hide?: { format?: boolean; author?: boolean; node?: boolean };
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
    const ok = await mutate(() => port.addAttempt({ quizId: quiz.id, solveId: crypto.randomUUID(), peeked: false, selectedChoice: picked, isCorrect: correct, contentHash: quiz.contentHash }));
    if (ok) onGraded({ picked, correct });
  }

  return (
    <article className="qc-card">
      <header className="qc-card-meta">
        <span>{[
          hide?.format ? '' : QUIZ_FORMAT_LABEL[quiz.format],
          hide?.author ? '' : quiz.authorId ? `✍️ ${snap.authors?.find((x) => x.id === quiz.authorId)?.nickname ?? '친구'}` : quiz.source === 'past-exam' ? `기출 ${quiz.pastExamLabel ?? ''}` : '',
          hide?.node ? '' : nodeLabel ?? '',
        ].filter(Boolean).join(' · ')}</span>
        <ReportButton quizId={quiz.id} />
        <button className={`qc-star ${state?.bookmarked ? 'on' : ''}`} aria-pressed={state?.bookmarked ?? false} aria-label="별표" disabled={busy}
          onClick={() => void mutate(() => port.saveQuizUserState({ quizId: quiz.id, bookmarked: !state?.bookmarked }))}><Star size={16} aria-hidden /></button>
      </header>
      {/* 문제 그림: 비어 있으면 [IMAGE_SLOT]처럼 캡처를 붙일 수 있다 */}
      {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} />}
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

/** 🚩 이상해요: 무엇이 이상한지 적어 관리자에게 보낸다 (누구나, 어느 문제든) */
function ReportButton({ quizId }: { quizId: Id }) {
  const port = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await port.reportQuiz(quizId, text.trim()); toast('신고를 보냈어요. 관리자가 확인할게요.'); setOpen(false); setText(''); }
    catch (e) { toast(e instanceof Error ? e.message : '보내지 못했어요.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <span className="qc-report">
      <button className="qc-report-btn" onClick={() => setOpen(!open)} aria-expanded={open} title="문제가 이상하면 알려 주세요">🚩</button>
      {open && (
        <span className="qc-report-pop">
          <textarea className="ui-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="무엇이 이상한가요? (예: 정답이 틀렸어요, 선지가 두 개 맞아요)" aria-label="신고 내용" />
          <span className="qc-report-row">
            <Button size="small" variant="ghost" onClick={() => setOpen(false)}>취소</Button>
            <Button size="small" variant="primary" disabled={busy || !text.trim()} onClick={() => void send()}>신고 보내기</Button>
          </span>
        </span>
      )}
    </span>
  );
}
