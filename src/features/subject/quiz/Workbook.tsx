/**
 * 📒 오답노트 목록 (설계 지도 F9, 사용자 2026-11-27) — 📒 판에서 고른 범위의 문제를 목차 순서대로, 개념 칸 자리에.
 * 위에 거르기 [안 푼] [X] [△] [★] [모두](처음 X)와 [클로즈북 | 오픈북] · ▶ 다 풀기(걸러진 문제를 차례로). 문제 하나를 누르면 그것만 푼다.
 * 풀이 방식은 처음엔 다가오는 시험 설정, 고르면 과목마다 이 기기에 기억 — 다 풀기 · 문제 하나 모두 같은 값 (C15).
 * 유형(OX · 3지 · 5지)은 왼쪽 줄 · 폰 ⚔️ 다이얼로 여러 개 고른다(formats, 빈 목록 = 모두) — 위 거르기는 그 유형들 안에서 (사용자 2026-11-28).
 * 문제마다 푼 순서대로 결과 O · △ · X(색 글자 — 문제집 풀이 기록은 색 점 규칙의 예외, 2026-11-25 사용자) + 끝에 유형 아이콘.
 * 풀이는 문제 고르기와 같은 풀이 화면(개념과 반반 · 컨닝 · 끝 화면 · 팝업 없는 나가기) — index.tsx.
 */
import { Play, Star } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, NodeLabel, OnOff, useToast } from '../../../ui';
import { NOTE_FILTERS, noteFilters, solveHistory, type NoteFilter } from '../../../core';
import type { Id, Quiz, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { FormatIcon } from './FormatIcon';
import type { RailFormat } from '../railFormat';
import { workbookOrder } from './workbookOrder';
import { CloseIcon } from './SolveIcons';
import './Workbook.css';

const NOTE_FILTER_LABEL: Record<NoteFilter, string> = { unsolved: '안 푼', wrong: 'X', peek: '△', bookmarked: '★', all: '모두' };
const MARK = { o: 'O', peek: '△', x: 'X' } as const;
/** 지문 첫 줄을 마크다운 표시 없이 — 글자 속 #·= 같은 기호는 남긴다(`#`로 끝날 때, x=1 …) */
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/`([^`]*)`/g, '$1').replace(/==|\*\*|__|\$/g, '')
  .split('\n').map((x) => x.replace(/^\s*(?:#+|>)\s*/, '').trim()).find(Boolean) ?? '(지문 없음)';
export function Workbook({ snap, units, title, me, formats, filter, onFilter, openBook, onOpenBook, onSolve, onClose }: {
  snap: SubjectSnapshot;
  /** 범위의 단원 (목차 순서) */
  units: TreeNode[];
  title: string;
  me: Id | null;
  /** ⚔️ 다이얼에서 고른 유형들만 (빈 목록 = 모두) */
  formats: readonly RailFormat[];
  filter: NoteFilter;
  onFilter: (f: NoteFilter) => void;
  /** 풀이 방식 (true = 오픈북) */
  openBook: boolean;
  onOpenBook: (openBook: boolean) => void;
  /** ▶ 다 풀기(걸러진 문제 전부) · 문제 하나 — 목록 순서 그대로 */
  onSolve: (ids: Id[]) => void;
  /** 나가기 — 📒 판을 열기 전에 보던 개념 자리로 */
  onClose: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  async function retire(q: Quiz) {
    try { await port.retireMyQuiz(q.id); await refresh(snap.subject.id); toast('내 문제에서 뺐어요'); }
    catch (e) { toast(e instanceof Error ? e.message : '처리하지 못했어요.', 'error'); }
  }
  const ordered = workbookOrder(snap, units).filter((q) => !formats.length || formats.some((f) => f === q.format));
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  const lists = noteFilters(ordered, snap.attempts, starred);
  const shown = lists[filter];
  const history = solveHistory(shown, snap.attempts);
  const groups = units.map((u) => ({ unit: u, quizzes: shown.filter((q) => q.nodeId === u.id) })).filter((g) => g.quizzes.length);

  return (
    <div className="wb">
      <header className="wb-head">
        <h1 className="wb-title"><NodeLabel label={title} /></h1>
        <Button size="small" variant="ghost" onClick={onClose} aria-label="나가기" title="나가기 (보던 개념으로)"><CloseIcon /></Button>
      </header>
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
          <Button variant="primary" className="wb-all" disabled={!shown.length} onClick={() => onSolve(shown.map((q) => q.id))}><Play size={16} aria-hidden /> 다 풀기</Button>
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
