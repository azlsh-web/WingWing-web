/** 오답노트 목록: 맨 위에서 유형 · 문제집 · 상태를 같은 모양으로 고르고, 범위를 고른 뒤 묶어서 푼다. */
import type { ReactNode } from 'react';
import { Check, Play, Plus, Star } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, NodeLabel, useToast } from '../../../ui';
import { solveHistory } from '../../../core';
import type { Id, Quiz, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { FormatIcon } from './FormatIcon';
import { RAIL_FORMATS, type RailFormat } from '../railFormat';
import type { QuizBooks } from './books';
import { WORKBOOK_RESULTS, workbookOrder, workbookView, type WorkbookPick, type WorkbookResult, type WorkbookView } from './workbookOrder';
import './Workbook.css';

const RESULT_LABEL: Record<WorkbookResult, string> = { unsolved: '안 푼', wrong: 'X', bookmarked: '★' };
const FORMAT_LABEL: Record<RailFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지' };

/** 여러 개를 고르는 버튼 줄. 하나는 늘 켜 둔다. 숫자가 있으면 같이 쓰고, 0개인데 꺼져 있으면 흐리게 */
export function WorkbookFilterButtons<T extends string>({ group, options, selected, onToggle, labels, counts, trailing, className }: {
  group: string;
  options: readonly T[];
  selected: readonly T[];
  onToggle: (option: T) => void;
  labels: Readonly<Record<T, string>>;
  counts?: Readonly<Record<T, number>>;
  /** 줄 맨 뒤에 붙는 것 (문제집의 ＋) — 버튼과 같이 다음 줄로 넘어간다 */
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={['workbook-filters', className].filter(Boolean).join(' ')} role="group" aria-label={group}>
      {options.map((option) => {
        const active = selected.includes(option);
        const n = counts?.[option];
        return <button key={option} type="button" aria-pressed={active} className={n === 0 && !active ? 'empty' : undefined}
          disabled={active && selected.length === 1} onClick={() => onToggle(option)}>
          <Check size={14} aria-hidden /> {labels[option]}{n !== undefined && <> <b className="cnt">{n}</b></>}
        </button>;
      })}
      {trailing}
    </div>
  );
}

const MARK = { o: 'O', peek: '△', x: 'X' } as const;
/** 지문 첫 줄을 마크다운 표시 없이 — 글자 속 #·= 같은 기호는 남긴다(`#`로 끝날 때, x=1 …) */
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/`([^`]*)`/g, '$1').replace(/==|\*\*|__|\$/g, '')
  .split('\n').map((x) => x.replace(/^\s*(?:#+|>)\s*/, '').trim()).find(Boolean) ?? '(지문 없음)';
export function Workbook({ snap, units, title, me, books, pick, onMake, onFormat, onBook, onResult, onSolve, onPickScope }: {
  snap: SubjectSnapshot;
  /** 범위의 단원 (목차 순서) */
  units: TreeNode[];
  title: string;
  me: Id | null;
  books: QuizBooks;
  pick: WorkbookPick;
  /** 문제집 줄 맨 뒤 ＋ = 내 문제 만들기 */
  onMake: () => void;
  onFormat: (format: RailFormat) => void;
  onBook: (id: string, visible: WorkbookView['books']) => void;
  onResult: (result: WorkbookResult) => void;
  onSolve: (ids: Id[]) => void;
  onPickScope: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  async function retire(q: Quiz) {
    try { await port.retireMyQuiz(q.id); await refresh(snap.subject.id); toast('내 문제에서 뺐어요'); }
    catch (e) { toast(e instanceof Error ? e.message : '처리하지 못했어요.', 'error'); }
  }
  const ordered = workbookOrder(snap, units, RAIL_FORMATS);
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  const view = workbookView(ordered, snap.attempts, starred, books, pick);
  const shown = view.shown;
  const bookIds = view.books.map((b) => b.id);
  const bookLabels = Object.fromEntries(view.books.map((b) => [b.id, b.label]));
  const history = solveHistory(shown, snap.attempts);
  const groups = units.map((u) => ({ unit: u, quizzes: shown.filter((q) => q.nodeId === u.id) })).filter((g) => g.quizzes.length);

  return (
    <div className="wb">
      <header className="wb-head">
        <h1 className="wb-title"><NodeLabel label={title} /></h1>
      </header>
      {/* 맨 위 세 줄: 유형 · 문제집 · 상태. 숫자는 다른 두 줄을 적용한 문제 수 */}
      <div className="wb-bar">
        <div className="wb-line">
          <span className="wb-line-name">유형</span>
          <WorkbookFilterButtons group="문제 유형" options={RAIL_FORMATS} selected={pick.formats}
            onToggle={onFormat} labels={FORMAT_LABEL} counts={view.formatCount} />
          <Button variant="primary" className="wb-all" disabled={!shown.length} onClick={onPickScope}><Play size={16} aria-hidden /> {shown.length}문제 풀기</Button>
        </div>
        {/* 문제집: 이 범위 · 유형에 있는 것만, 개수는 그때그때. 맨 뒤 ＋는 내 문제 만들기 */}
        <div className="wb-line">
          <span className="wb-line-name">문제집</span>
          <WorkbookFilterButtons group="문제집" options={bookIds} selected={view.books.filter((b) => b.on).map((b) => b.id)}
            onToggle={(id) => onBook(id, view.books)} labels={bookLabels} counts={view.bookCount}
            trailing={<button type="button" className="wb-make" onClick={onMake} aria-label="내 문제 만들기" title="내 문제 만들기"><Plus size={16} aria-hidden /></button>} />
        </div>
        <div className="wb-line">
          <span className="wb-line-name">상태</span>
          <WorkbookFilterButtons group="풀이 상태" options={WORKBOOK_RESULTS} selected={pick.results}
            onToggle={onResult} labels={RESULT_LABEL} counts={view.resultCount} />
        </div>
      </div>
      {!groups.length && <p className="muted">{ordered.length ? '이 거르기에 맞는 문제가 없어요.' : '이 범위에는 아직 문제가 없어요.'}</p>}
      {groups.map(({ unit, quizzes }) => (
        <section key={unit.id} className="wb-unit">
          <h2><NodeLabel label={unit.label} /></h2>
          <ol className="wb-list">
            {quizzes.map((q) => {
              const tries = history.get(q.id) ?? [];
              const mine = !!me && q.authorId === me;
              return (
                <li key={q.id}>
                  <button type="button" className="wb-row" onClick={() => onSolve([q.id])}
                    aria-label={`${firstLine(q.question)} — ${QUIZ_FORMAT_LABEL[q.format]}${starred.has(q.id) ? ', 별표' : ''}, ${tries.length ? `풀이 기록 ${tries.map((r) => MARK[r]).join(' ')}` : '안 풀었음'}`}>
                    <span className="wb-rec" aria-hidden>{tries.map((r, i) => <i key={i} className={r}>{MARK[r]}</i>)}</span>
                    <span className="wb-q">{firstLine(q.question)}</span>
                    {starred.has(q.id) && <Star className="wb-star" size={14} aria-hidden />}
                    <span className="wb-fmt" aria-hidden><FormatIcon format={q.format} size={18} /></span>
                  </button>
                  {mine && <span className="wb-mine-acts"><span className="muted">내가 만든 문제 · 모두에게 보여요</span><button type="button" onClick={() => void retire(q)}>빼기</button></span>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
