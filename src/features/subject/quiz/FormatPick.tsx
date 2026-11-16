/** 유형 → 문제집 → 묶음. 마지막 칸을 누르면 바로 시작한다. */
import { useState } from 'react';
import type { QuizFilter } from '../../../app/contracts';
import { quizBuckets, type QuizSet } from '../../../core';
import type { Id, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, TreeCheck } from '../../../ui';
import './FormatPick.css';
import { useSolveFocus } from './useSolveFocus';

const FORMATS: (QuizFormat | null)[] = ['ox', 'mc3', 'mc5', null];
const FILTERS = [{ id: 'unsolved', label: '안 푼' }, { id: 'wrong', label: 'X' }, { id: 'bookmarked', label: '★' }, { id: 'all', label: '전부' }] as const;

export function FormatPick({ snap, unitIds, scopeTitle, tree, scopeIds, onScope, onPick, onMake }: {
  snap: SubjectSnapshot; unitIds?: Set<Id>; scopeTitle: string;
  /** 범위 고르기 (여러 곳). 비우면 과목 전체 */
  tree?: TreeNode[]; scopeIds?: Id[]; onScope?: (ids: Id[]) => void;
  onPick: (format: QuizFormat | null, set: QuizSet, filter?: QuizFilter) => void;
  onMake?: () => void; // 닫기 버튼은 두지 않는다 — ⚔️를 다시 누르면 닫힌다
}) {
  const panel = useSolveFocus();
  const [scopeOpen, setScopeOpen] = useState(false);
  const [format, setFormat] = useState<QuizFormat | null | undefined>();
  const [book, setBook] = useState<QuizSet>(undefined);
  const buckets = (f: QuizFormat | null, s?: QuizSet) => quizBuckets(snap, unitIds, f, s);
  const count = (f: QuizFormat | null, s?: QuizSet) => {
    const b = buckets(f, s);
    return b.unsolved.length + b.wrong.length + b.correct.length;
  };
  const all = buckets(format ?? null);
  const authors = [...new Set([...all.unsolved, ...all.wrong, ...all.correct].flatMap((q) => q.authorId ? [q.authorId] : []))];
  const books = [{ id: 'official', label: 'WingWing 공식' }, ...authors.map((id) => ({ id, label: `✍️ ${snap.authors?.find((a) => a.id === id)?.nickname ?? '친구'}` })), { id: null, label: '전부' }];
  const chosen = buckets(format ?? null, book);
  return <section className="qp fp" aria-label="문제 고르기" ref={panel}>
    <header className="qp-head"><div className="qp-title"><strong>⚔️ 문제 고르기</strong><span className="muted">{scopeTitle}</span></div></header>
    <div className="fp-list">
      {tree && tree.length > 0 && scopeIds && onScope && <>
        <h3>범위</h3>
        <button type="button" className="fp-scope-btn" aria-expanded={scopeOpen} onClick={() => setScopeOpen(!scopeOpen)}>{scopeTitle} ▾</button>
        {scopeOpen && <div className="fp-scope">
          <TreeCheck tree={tree} value={scopeIds} onChange={onScope} label="문제 범위" />
          {scopeIds.length > 0 && <button type="button" className="link" onClick={() => onScope([])}>과목 전체로</button>}
        </div>}
      </>}
      <h3>① 유형</h3>
      <div className="fp-row" role="group" aria-label="유형">{FORMATS.map((f) => <button key={String(f)} className={`fp-btn ${format === f ? 'on' : ''}`} aria-pressed={format === f} disabled={!count(f)} onClick={() => { setFormat(f); setBook(undefined); }}><strong>{f ? QUIZ_FORMAT_LABEL[f] : '섞어서'}</strong><span className="muted">{count(f)}</span></button>)}</div>
      {format !== undefined && <><h3>② 문제집</h3><div className="fp-sets" role="group" aria-label="문제집">{books.map((b) => <button key={String(b.id)} disabled={!count(format, b.id)} aria-pressed={book === b.id} onClick={() => setBook(b.id)}>{b.label} <b>{count(format, b.id)}</b></button>)}</div></>}
      {format !== undefined && book !== undefined && <><h3>③ 바로 풀기</h3><div className="fp-buckets">{FILTERS.map((f) => {
        const n = f.id === 'all' ? count(format, book) : chosen[f.id].length;
        return <button key={f.id} disabled={!n} onClick={() => onPick(format, book, f.id)}><span>{f.label}</span><strong>{n}</strong></button>;
      })}</div></>}
      {!count(null) && <p className="muted">이 범위에는 아직 문제가 없어요.</p>}
      {onMake && <Button className="fp-create" onClick={onMake}>➕ 내 문제 만들기</Button>}
    </div>
  </section>;
}
