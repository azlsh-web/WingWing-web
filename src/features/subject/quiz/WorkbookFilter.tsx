/**
 * 📒 문제집 필터 패널 — 왼쪽 줄 필터 아이콘으로 연다 (사용자 2026-11-30).
 * 세로 스테퍼: ① 문제집 → ② 유형 → ③ 상태. 지금 단계만 펼치고, 지난 단계는 고른 것 + 남은 문제 수로 접는다.
 * 숫자는 앞 단계까지 거른 기준이라 내려갈수록 줄어든다 — 마지막 숫자가 풀게 될 문제 수.
 * 맨 위 [틀린 것만] · [★만]은 세 단계를 한 번에 고른다. [N문제 풀기]는 판을 닫고 첫 문제로 간다 (사용자 2026-12-13).
 */
import { useState, type ReactNode } from 'react';
import { CircleDashed, Library } from 'lucide-react';
import type { RailFormat } from '../railFormat';
import { Button } from '../../../ui';
import { WEB_ASSIGNMENT_BOOK } from './books';
import { FormatIcon } from './FormatIcon';
import { isQuickWorkbookPick, QUICK_RESULTS, quickWorkbookPick, toggleWorkbookFilter, WORKBOOK_FORMATS, WORKBOOK_RESULTS, type QuickResult, type WorkbookPick, type WorkbookResult, type WorkbookView } from './workbookOrder';
import './WorkbookFilter.css';

const FORMAT_LABEL: Record<RailFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지' };
const RESULT_LABEL: Record<WorkbookResult, string> = { unsolved: '안 푼', o: 'O', peek: '△', wrong: 'X', bookmarked: '★' };
/** △ = 풀다가 펫쌤을 눌러 개념을 잠깐 보고 맞힌 문제. "컨닝"은 속인 것처럼 들려 바꿨다 (사용자 2026-12-13) */
const RESULT_NAME: Record<WorkbookResult, string> = { unsolved: '안 푼 문제', o: '맞힌 문제', peek: '개념 보고 맞힌 문제', wrong: '틀린 문제', bookmarked: '별표한 문제' };
const QUICK_LABEL: Record<QuickResult, string> = { wrong: '틀린 것만', bookmarked: '★만' };

/** 여러 개 고르는 버튼 줄. 맨 앞 [모두]는 다 켜고 다 끈다. 0문제인 버튼은 흐리게 */
function Chips<T extends string>({ group, options, selected, onChange, labels, names, counts, className, trailing }: {
  group: string;
  options: readonly T[];
  selected: readonly T[];
  onChange: (next: T[]) => void;
  labels: Readonly<Record<T, string>>;
  names?: Readonly<Record<T, string>>;
  counts: Readonly<Record<T, number>>;
  className?: (option: T) => string | undefined;
  trailing?: ReactNode;
}) {
  const allOn = options.length > 0 && options.every((o) => selected.includes(o));
  return (
    <div className="wbf-chips" role="group" aria-label={group}>
      <button type="button" className="wbf-all" aria-pressed={allOn} onClick={() => onChange(allOn ? [] : [...options])}>모두</button>
      {options.map((option) => {
        const n = counts[option] ?? 0;
        return <button key={option} type="button" aria-pressed={selected.includes(option)} aria-label={`${names?.[option] ?? labels[option]} ${n}문제`} title={names?.[option]}
          className={[className?.(option), n === 0 ? 'empty' : undefined].filter(Boolean).join(' ') || undefined}
          onClick={() => onChange(toggleWorkbookFilter(options, selected, option))}>
          <span className="wbf-label">{labels[option]}</span> <span className="wbf-cnt">{n}</span>
        </button>;
      })}
      {trailing}
    </div>
  );
}

type Step = 0 | 1 | 2;

export function WorkbookFilter({ view, pick, onPick, onMake, onDone }: {
  view: WorkbookView;
  pick: WorkbookPick;
  onPick: (next: WorkbookPick) => void;
  onMake: () => void;
  onDone: () => void;
}) {
  const bookIds = view.books.map((b) => b.id);
  const bookLabels = Object.fromEntries(view.books.map((b) => [b.id, b.label])) as Record<string, string>;
  const shownBooks = view.books.filter((b) => pick.books.includes(b.id));
  const webAssignmentsOnly = shownBooks.length === 1 && shownBooks[0]?.id === WEB_ASSIGNMENT_BOOK;
  const formats = webAssignmentsOnly ? WORKBOOK_FORMATS.filter((f) => view.formatCount[f] > 0) : WORKBOOK_FORMATS;
  const selectedFormats = formats.filter((f) => pick.formats.includes(f));
  const firstEmpty: Step | null = !pick.books.length ? 0 : !selectedFormats.length ? 1 : !pick.results.length ? 2 : null;
  // 처음(비어 있는 단계가 있으면) 그 단계를 펼치고, 다 골라 둔 뒤에 다시 열면 모두 접어 둔다
  const [open, setOpen] = useState<Step | null>(firstEmpty);
  const total = view.left.results;
  const formatLabels = view.hasFourChoices ? { ...FORMAT_LABEL, mc5: '4·5지' } : FORMAT_LABEL;

  const summary: Record<Step, string> = {
    0: shownBooks.length === view.books.length && shownBooks.length > 1 ? '모두' : shownBooks.map((b) => b.label).join(' · '),
    1: formats.length > 0 && selectedFormats.length === formats.length ? '모두' : selectedFormats.map((f) => formatLabels[f]).join(' · '),
    2: pick.results.length === WORKBOOK_RESULTS.length ? '모두' : WORKBOOK_RESULTS.filter((r) => pick.results.includes(r)).map((r) => RESULT_LABEL[r]).join(' '),
  };
  const left: Record<Step, number> = { 0: view.left.books, 1: view.left.formats, 2: view.left.results };
  const filled: Record<Step, boolean> = { 0: pick.books.length > 0, 1: selectedFormats.length > 0, 2: pick.results.length > 0 };
  const steps: { step: Step; name: string; icon: ReactNode; body: ReactNode }[] = [
    {
      step: 0, name: '문제집', icon: <Library size={18} aria-hidden />,
      body: <Chips group="문제집" options={bookIds} selected={pick.books} labels={bookLabels} counts={view.bookCount}
        onChange={(books) => onPick({ ...pick, books })}
        trailing={<button type="button" className="wbf-make" onClick={onMake} aria-label="내 문제 만들기" title="해설을 고르거나 직접 써서 나만의 문제를 만들어요"><span aria-hidden>✏️</span> 내 문제 만들기</button>} />,
    },
    {
      step: 1, name: '유형', icon: <FormatIcon format={null} size={18} />,
      body: <Chips group="문제 유형" options={formats} selected={selectedFormats} labels={formatLabels} counts={view.formatCount}
        onChange={(formats) => onPick({ ...pick, formats })} />,
    },
    {
      step: 2, name: '상태', icon: <CircleDashed size={18} aria-hidden />,
      body: <Chips group="풀이 상태" options={WORKBOOK_RESULTS} selected={pick.results} labels={RESULT_LABEL} names={RESULT_NAME} counts={view.resultCount}
        className={(r) => `wbf-r-${r}`} onChange={(results) => onPick({ ...pick, results })} />,
    },
  ];

  return (
    <section className="wbf" aria-label="문제집 필터">
      <div className="wbf-quick" role="group" aria-label="빠르게 고르기">
        {QUICK_RESULTS.map((result) => {
          const n = view.quick[result];
          return <button key={result} type="button" className={`wbf-quick-${result}${n === 0 ? ' empty' : ''}`} aria-pressed={isQuickWorkbookPick(view, pick, result)}
            aria-label={`${QUICK_LABEL[result]} ${n}문제`} title={`모든 문제집에서 ${RESULT_NAME[result]}만 골라요`}
            onClick={() => { onPick(quickWorkbookPick(view, result)); setOpen(null); }}>
            {QUICK_LABEL[result]} <span className="wbf-cnt">{n}</span>
          </button>;
        })}
      </div>
      <ol className="wbf-steps">
        {steps.map(({ step, name, icon, body }) => {
          const isOpen = open === step;
          return (
            <li key={step} className={`wbf-step${isOpen ? ' open' : ''}${filled[step] ? ' filled' : ''}`}>
              <button type="button" className="wbf-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : step)}>
                <span className="wbf-icon" title={name}>{icon}</span>
                <span className="wbf-name">{name}</span>
                {!isOpen && <span className="wbf-sum">{summary[step]}</span>}
                <span className="wbf-left" aria-label={`여기까지 ${left[step]}문제`}>{left[step]}</span>
              </button>
              {isOpen && <div className="wbf-body">
                {body}
                {step < 2
                  ? <Button className="wbf-next" disabled={!filled[step]} onClick={() => setOpen((step + 1) as Step)}>다음</Button>
                  : <Button variant="primary" className="wbf-next" disabled={!total} onClick={onDone}>{total}문제 풀기</Button>}
              </div>}
            </li>
          );
        })}
      </ol>
      {open === null && <Button variant="primary" className="wbf-next" disabled={!total} onClick={onDone}>{total}문제 풀기</Button>}
    </section>
  );
}
