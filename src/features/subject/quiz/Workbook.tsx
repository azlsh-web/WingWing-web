/** 오답노트 목록: 결과와 유형으로 거르고, 범위를 고른 뒤 묶어서 푼다. */
import { Play, Star } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, NodeLabel, OnOff, useToast } from '../../../ui';
import { NOTE_FILTERS, noteFilters, solveHistory, type NoteFilter } from '../../../core';
import type { Id, Quiz, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { FormatIcon } from './FormatIcon';
import { RAIL_FORMATS, type RailFormat } from '../railFormat';
import { workbookOrder } from './workbookOrder';
import './Workbook.css';

const NOTE_FILTER_LABEL: Record<NoteFilter, string> = { unsolved: '안 푼', wrong: 'X', peek: '△', bookmarked: '★', all: '모두' };
const TYPE_LABEL: Record<RailFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지' };
const MARK = { o: 'O', peek: '△', x: 'X' } as const;
/** 지문 첫 줄을 마크다운 표시 없이 — 글자 속 #·= 같은 기호는 남긴다(`#`로 끝날 때, x=1 …) */
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/`([^`]*)`/g, '$1').replace(/==|\*\*|__|\$/g, '')
  .split('\n').map((x) => x.replace(/^\s*(?:#+|>)\s*/, '').trim()).find(Boolean) ?? '(지문 없음)';
export function Workbook({ snap, units, title, me, formats, onToggleFormat, filter, onFilter, openBook, onOpenBook, onSolve, onPickScope }: {
  snap: SubjectSnapshot;
  /** 범위의 단원 (목차 순서) */
  units: TreeNode[];
  title: string;
  me: Id | null;
  formats: readonly RailFormat[];
  onToggleFormat: (format: RailFormat | null) => void;
  filter: NoteFilter;
  onFilter: (f: NoteFilter) => void;
  /** 풀이 방식 (true = 오픈북) */
  openBook: boolean;
  onOpenBook: (openBook: boolean) => void;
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
  const ordered = workbookOrder(snap, units, formats);
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  const lists = noteFilters(ordered, snap.attempts, starred);
  const shown = lists[filter];
  const history = solveHistory(shown, snap.attempts);
  const groups = units.map((u) => ({ unit: u, quizzes: shown.filter((q) => q.nodeId === u.id) })).filter((g) => g.quizzes.length);
  const allFormats = formats.length === RAIL_FORMATS.length;

  return (
    <div className="wb">
      <header className="wb-head">
        <h1 className="wb-title"><NodeLabel label={title} /></h1>
      </header>
      <div className="wb-types" role="group" aria-label="문제 유형">
        <span className="wb-type-label" aria-hidden>문제 유형</span>
        <div className="wb-type-options">
          <button type="button" aria-pressed={allFormats} onClick={() => onToggleFormat(null)}>전체</button>
          {RAIL_FORMATS.map((format) => (
            <button type="button" key={format} aria-pressed={!allFormats && formats.includes(format)}
              aria-label={QUIZ_FORMAT_LABEL[format]} onClick={() => onToggleFormat(format)}>
              {format !== 'ox' && <FormatIcon format={format} size={16} />}
              {TYPE_LABEL[format]}
            </button>
          ))}
        </div>
      </div>
      <div className="wb-bar">
        <div className="wb-filters" role="radiogroup" aria-label="거르기">
          {NOTE_FILTERS.map((f) => {
            const n = lists[f].length;
            return <button key={f} type="button" role="radio" aria-checked={filter === f} className={filter === f ? 'on' : ''} disabled={!n && filter !== f}
              onClick={() => onFilter(f)} aria-label={`${NOTE_FILTER_LABEL[f]} ${n}문제`}>
              {/* 개수는 쓰지 않는다 — 아래 목록이 곧 그 문제들이다. 없으면 흐림 */}
              <span className={`wb-chip-${f}`}>{NOTE_FILTER_LABEL[f]}</span>
            </button>;
          })}
        </div>
        <div className="wb-go">
          <OnOff label="풀이 방식" names={['클로즈북', '오픈북']} on={openBook} onChange={onOpenBook} />
          <Button variant="primary" className="wb-all" disabled={!units.length} onClick={onPickScope}><Play size={16} aria-hidden /> 풀기</Button>
        </div>
      </div>
      {!groups.length && <p className="muted">{ordered.length ? '이 거르기에 맞는 문제가 없어요.' : formats.length ? `이 범위에는 ${formats.map((f) => QUIZ_FORMAT_LABEL[f]).join(' · ')} 문제가 없어요.` : '이 범위에는 아직 문제가 없어요.'}</p>}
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
