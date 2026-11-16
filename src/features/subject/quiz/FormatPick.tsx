/** ⚔️ 문제 고르기 — ① 범위 → ② 유형 → ③ 문제집(+ 내 문제 만들기). 묶음(안 푼·X·★·전부)을 누르면 바로 시작한다. */
import { useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import type { QuizFilter } from '../../../app/contracts';
import { quizBuckets, type QuizSet } from '../../../core';
import type { Id, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, TreeCheck } from '../../../ui';
import './FormatPick.css';
import { useSolveFocus } from './useSolveFocus';

const FORMATS: (QuizFormat | null)[] = ['ox', 'mc3', 'mc5', null];
const FILTERS = [{ id: 'unsolved', label: '안 푼' }, { id: 'wrong', label: 'X' }, { id: 'bookmarked', label: '★' }, { id: 'all', label: '전부' }] as const;
const formatLabel = (f: QuizFormat | null) => (f ? QUIZ_FORMAT_LABEL[f] : '모두');

export function FormatPick({ snap, unitIds, scopeTitle, tree, scopeIds, onScope, startFormat, onPick, onMake }: {
  snap: SubjectSnapshot; unitIds?: Set<Id>; scopeTitle: string;
  /** 범위 고르기 (여러 곳). 비우면 과목 전체 */
  tree?: TreeNode[]; scopeIds?: Id[]; onScope?: (ids: Id[]) => void;
  /** 풀기·만들기에서 돌아올 때 고르던 유형 — ③ 문제집부터 다시 보여 준다 */
  startFormat?: QuizFormat | null;
  onPick: (format: QuizFormat | null, set: QuizSet, filter?: QuizFilter) => void;
  onMake?: (format: QuizFormat | null) => void; // 닫기 버튼은 두지 않는다 — ⚔️를 다시 누르면 닫힌다
}) {
  const panel = useSolveFocus();
  const hasScope = !!(tree && tree.length > 0 && scopeIds && onScope);
  const first = hasScope ? 1 : 2;
  // format이 undefined면 아직 유형을 안 골랐다. step은 지금 보는 화면
  const [format, setFormat] = useState<QuizFormat | null | undefined>(startFormat);
  const [step, setStep] = useState<1 | 2 | 3>(startFormat !== undefined ? 3 : first);
  const [open, setOpen] = useState<QuizSet>(undefined); // ③에서 펼친 문제집
  const buckets = (f: QuizFormat | null, s?: QuizSet) => quizBuckets(snap, unitIds, f, s);
  const count = (f: QuizFormat | null, s?: QuizSet) => {
    const b = buckets(f, s);
    return b.unsolved.length + b.wrong.length + b.correct.length;
  };
  const f = format ?? null;
  const all = buckets(f);
  const authors = [...new Set([...all.unsolved, ...all.wrong, ...all.correct].flatMap((q) => q.authorId ? [q.authorId] : []))];
  const books: { id: QuizSet; label: string }[] = [{ id: 'official', label: 'WingWing 공식' }, ...authors.map((id) => ({ id, label: `✍️ ${snap.authors?.find((a) => a.id === id)?.nickname ?? '친구'}` })), { id: null, label: '전부' }];

  return <section className="qp fp" aria-label="문제 고르기" ref={panel}>
    <header className="qp-head fp-head">
      {step > first && <Button size="small" variant="ghost" aria-label="뒤로" onClick={() => setStep(step === 3 ? 2 : 1)}><ArrowLeft size={16} aria-hidden /></Button>}
      {/* 지금까지 고른 것 — 누르면 그 단계로 돌아간다 */}
      <nav className="fp-crumbs" aria-label="고른 것">
        <span aria-hidden>⚔️</span>
        {/* ①에서는 할 일을, 지나간 뒤에는 고른 범위를 보여 준다 */}
        {step === 1 ? <span aria-current="step">범위 선택</span> : hasScope ? <button type="button" onClick={() => setStep(1)}>{scopeTitle}</button> : <span>{scopeTitle}</span>}
        {step >= 2 && <><span aria-hidden>›</span><button type="button" aria-current={step === 2 ? 'step' : undefined} onClick={() => setStep(2)}>{step === 3 ? formatLabel(f) : '유형'}</button></>}
        {step === 3 && <><span aria-hidden>›</span><span aria-current="step">문제집</span></>}
      </nav>
    </header>
    <div className="fp-list">
      {step === 1 && hasScope && <>
        <div className="fp-scope">
          <TreeCheck tree={tree!} value={scopeIds!} onChange={onScope!} label="문제 범위" />
        </div>
        {/* 다 해제하면 고를 문제가 없다 */}
        <Button variant="primary" className="fp-next" disabled={!scopeIds!.length} onClick={() => setStep(2)}>{scopeIds!.length ? `다음 · 문제 ${count(null)}개` : '범위를 골라 주세요'}</Button>
      </>}
      {step === 2 && <div className="fp-row" role="group" aria-label="유형">{FORMATS.map((x) => (
        // 0개여도 고를 수 있다 — ③에서 [+]로 그 유형 문제를 만들 수 있어서
        <button key={String(x)} className={`fp-btn ${format === x ? 'on' : ''}`} aria-pressed={format === x} onClick={() => { setFormat(x); setOpen(undefined); setStep(3); }}>
          <strong>{formatLabel(x)}</strong><span className="muted">{count(x)}</span>
        </button>
      ))}</div>}
      {step === 3 && <div className="fp-books" role="group" aria-label="문제집">
        {books.map((b) => {
          const n = count(f, b.id);
          const on = open === b.id;
          const chosen = on ? buckets(f, b.id) : null;
          return <div key={String(b.id)} className={`fp-book ${on ? 'on' : ''}`}>
            <button type="button" className="fp-book-btn" disabled={!n} aria-expanded={on} onClick={() => setOpen(on ? undefined : b.id)}>
              <span>{b.label}</span><b>{n}</b>
            </button>
            {chosen && <div className="fp-buckets">{FILTERS.map((x) => {
              const k = x.id === 'all' ? n : chosen[x.id].length;
              return <button key={x.id} disabled={!k} onClick={() => onPick(f, b.id, x.id)}><span>{x.label}</span><strong>{k}</strong></button>;
            })}</div>}
          </div>;
        })}
        {onMake && <button type="button" className="fp-make" onClick={() => onMake(f)} aria-label={`${formatLabel(f)} 내 문제 만들기`} title="내 문제 만들기"><Plus size={18} aria-hidden /></button>}
      </div>}
    </div>
  </section>;
}
