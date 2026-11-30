import { Fragment, useCallback, useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Check, Plus } from 'lucide-react';
import { dataSource, useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, useToast } from '../../../ui';
import { quizBlockIds, resultOf, solveHistory } from '../../../core';
import { QUIZ_FORMAT_LABEL, type Id, type Quiz, type QuizAttempt, type QuizFormat, type SolveResult, type SubjectSnapshot } from '../../../types/schema';
import { UnitFlow } from '../notes/UnitFlow';
import { unitExclusion, type Unit } from '../notes/content';
import type { ScrollCommand } from '../notes/Reading';
import { useUnitScroll } from '../notes/useUnitScroll';
import { UnitTitle } from '../notes/UnitTitle';
import { CardTools, QuizCard } from './QuizCard';
import { useSaveQuizAttempt } from './useSaveQuizAttempt';
import type { QuizBooks } from './books';
import { WORKBOOK_FORMATS, WORKBOOK_RESULTS, workbookOrder, workbookView, type WorkbookPick, type WorkbookResult, type WorkbookView } from './workbookOrder';
import './Workbook.css';

const RESULT_LABEL: Record<WorkbookResult, string> = { unsolved: '안 푼', wrong: 'X', bookmarked: '★' };
const FORMAT_LABEL: Record<QuizFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지', short: '단답' };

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

const SYMBOLS: Record<SolveResult, string> = { o: 'O', peek: '△', x: 'X' };

type Entry = { quiz: Quiz; number: number; blockId?: Id };
type Group = { itemId?: Id; topic?: string; entries: Entry[] };

function workbookGroups(units: Unit[], quizzes: Quiz[]) {
  const byUnit = new Map<Id, Quiz[]>();
  for (const quiz of quizzes) {
    const list = byUnit.get(quiz.nodeId) ?? [];
    if (!list.length) byUnit.set(quiz.nodeId, list);
    list.push(quiz);
  }
  const result = new Map<Id, Group[]>();
  let number = 0;
  for (const { node, blocks: { items } } of units) {
    const conceptBlocks = items.map(({ block }) => block);
    const itemIds = new Set(conceptBlocks.map((block) => block.id));
    const byItem = new Map<Id | undefined, Quiz[]>();
    for (const quiz of byUnit.get(node.id) ?? []) {
      const itemId = quizBlockIds(quiz, conceptBlocks).find((id) => itemIds.has(id));
      const list = byItem.get(itemId) ?? [];
      if (!list.length) byItem.set(itemId, list);
      list.push(quiz);
    }
    const groups: Group[] = [];
    let topic: string | undefined;
    for (const { block } of items) {
      topic = block.note?.group ?? topic;
      const linked = byItem.get(block.id);
      if (!linked?.length) continue;
      groups.push({ itemId: block.id, topic, entries: linked.map((quiz) => ({ quiz, number: ++number, blockId: block.id })) });
      topic = undefined;
    }
    // 옛 문제와 단원 전체를 묻는 문제도 해당 단원에서 한 번씩 보여 준다.
    const loose = byItem.get(undefined);
    if (loose?.length) groups.push({ entries: loose.map((quiz) => ({ quiz, number: ++number })) });
    result.set(node.id, groups);
  }
  return result;
}

export function Workbook({ snap, units, title, me, books, pick, urls, active, scrollCmd, onActiveUnit, onLook, onMake, onFormat, onBook, onResult }: {
  snap: SubjectSnapshot;
  units: Unit[];
  title: string;
  me: Id | null;
  books: QuizBooks;
  pick: WorkbookPick;
  urls: Map<string, string>;
  active: boolean;
  scrollCmd: ScrollCommand;
  onActiveUnit: (id: Id) => void;
  onLook: (unitId: Id, blockId: Id) => void;
  onMake: () => void;
  onFormat: (format: QuizFormat) => void;
  onBook: (id: string, visible: WorkbookView['books']) => void;
  onResult: (result: WorkbookResult) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useUnitScroll(root, units, onActiveUnit, scrollCmd, active);
  const [answered, setAnswered] = useState<ReadonlySet<Id>>(() => new Set());
  const [retireId, setRetireId] = useState<Id | null>(null);
  const clearAnswered = () => setAnswered(new Set());
  const ordered = workbookOrder(snap, units.map(({ node }) => node));
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  const view = workbookView(ordered, snap.attempts, starred, books, pick, answered);
  const bookIds = view.books.map((b) => b.id);
  const bookLabels = Object.fromEntries(view.books.map((b) => [b.id, b.label]));
  const history = solveHistory(view.shown, snap.attempts);
  const names = new Map(snap.authors?.map(({ id, nickname }) => [id, nickname]));
  const groups = workbookGroups(units, view.shown);

  return (
    <div className="read wb" ref={root}>
      <header className="read-head">
        <h1>{title} 문제집</h1>
      </header>
      <div className="wb-bar">
        <div className="wb-line">
          <span className="wb-line-name">유형</span>
          <WorkbookFilterButtons group="문제 유형" options={WORKBOOK_FORMATS} selected={pick.formats}
            onToggle={(format) => { clearAnswered(); onFormat(format); }} labels={FORMAT_LABEL} counts={view.formatCount} />
        </div>
        <div className="wb-line">
          <span className="wb-line-name">문제집</span>
          <WorkbookFilterButtons group="문제집" options={bookIds} selected={view.books.filter((b) => b.on).map((b) => b.id)}
            onToggle={(id) => { clearAnswered(); onBook(id, view.books); }} labels={bookLabels} counts={view.bookCount}
            trailing={<button type="button" className="wb-make" onClick={onMake} aria-label="내 문제 만들기" title="내 문제 만들기"><Plus size={16} aria-hidden /></button>} />
        </div>
        <div className="wb-line">
          <span className="wb-line-name">상태</span>
          <WorkbookFilterButtons group="풀이 상태" options={WORKBOOK_RESULTS} selected={pick.results}
            onToggle={(result) => { clearAnswered(); onResult(result); }} labels={RESULT_LABEL} counts={view.resultCount} />
        </div>
      </div>
      {!view.shown.length && <p className="muted">{ordered.length ? '이 거르기에 맞는 문제가 없어요.' : '아직 문제가 없어요.'}</p>}
      <UnitFlow nodes={snap.nodes} units={units}>{({ node, blocks }) => (
        <section className="read-box wb-unit" data-unit={node.id}>
          <header className="read-box-head"><UnitTitle node={node} excluded={unitExclusion(blocks.items.map(({ rev }) => rev.markdown))} /></header>
          {groups.get(node.id)?.map(({ itemId, topic, entries }) => (
            <Fragment key={itemId ?? node.id}>
              {topic && <p className="read-topic">{topic}</p>}
              {entries.map(({ quiz, number, blockId }) => (
                <WorkbookQuestion key={quiz.id + ':' + quiz.contentHash} quiz={quiz} number={number} asked={blockId}
                  snap={snap} urls={urls} onLook={(id) => onLook(node.id, id)} history={history.get(quiz.id) ?? []}
                  author={quiz.authorId ? names.get(quiz.authorId) ?? '친구' : undefined} mine={!!me && quiz.authorId === me}
                  retireOpen={active && retireId === quiz.id} setRetireId={setRetireId}
                  onAnswered={() => setAnswered((previous) => new Set(previous).add(quiz.id))} />
              ))}
            </Fragment>
          ))}
        </section>
      )}</UnitFlow>
    </div>
  );
}

function WorkbookQuestion({ quiz, number, asked, history, author, mine, retireOpen, setRetireId, snap, urls, onLook, onAnswered }: {
  quiz: Quiz;
  number: number;
  asked?: Id;
  history: SolveResult[];
  author?: string;
  mine: boolean;
  retireOpen: boolean;
  setRetireId: Dispatch<SetStateAction<Id | null>>;
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  onLook: (id: Id) => void;
  onAnswered: () => void;
}) {
  const save = useSaveQuizAttempt();
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const busy = useRef(false);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [retiring, setRetiring] = useState(false);
  const retireBusy = useRef(false);
  const retireArea = useRef<HTMLDivElement>(null);
  const retireTrigger = useRef<HTMLButtonElement>(null);
  const retireDialog = useRef<HTMLDivElement>(null);
  const retireDialogId = useId();
  const shared = quiz.share === 'shared';
  // 실제 API는 공개 문제를 내리는 권한을 개발자에게만 준다.
  const retireRestricted = shared && dataSource() === 'api';
  const confirmed = attempt && !attempt.id.startsWith('tmp-');

  const closeRetire = useCallback(() => {
    setRetireId((current) => current === quiz.id ? null : current);
  }, [quiz.id, setRetireId]);

  useEffect(() => {
    if (!mine || !retireOpen) return;
    retireDialog.current?.focus({ preventScroll: true });
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !retireArea.current?.contains(event.target)) closeRetire();
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeRetire();
      retireTrigger.current?.focus();
    }
    document.addEventListener('click', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape, true);
    return () => {
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape, true);
    };
  }, [closeRetire, mine, retireOpen]);

  async function choose(index: number | null, correct: boolean) {
    if (attempt || busy.current) return;
    busy.current = true;
    onAnswered();
    try { await save(quiz, crypto.randomUUID(), index, correct, false, (_id, row) => setAttempt(row)); }
    finally { busy.current = false; }
  }

  async function retire() {
    if (!mine || retireRestricted || !retireOpen || retireBusy.current) return;
    retireBusy.current = true;
    setRetiring(true);
    try {
      await port.retireMyQuiz(quiz.id);
      closeRetire();
      await refresh(snap.subject.id);
      toast('내 문제에서 뺐어요');
    } catch (e) {
      toast(e instanceof Error ? e.message : '처리하지 못했어요.', 'error');
    } finally {
      retireBusy.current = false;
      setRetiring(false);
    }
  }

  return (
    <div className="wb-question">
      <QuizCard quiz={quiz} snap={snap} urls={urls} asked={asked} rows={attempt ? [attempt] : []} result={attempt ? resultOf(attempt) : undefined}
        showAll={!!attempt || revealed} showMemo={!!attempt || revealed} onLook={onLook} answer={answer} revealed={revealed} onAnswer={setAnswer} onReveal={() => setRevealed(true)} choose={choose}
        header={<header className="wb-question-head">
          <span className="wb-question-label">
            <span>{number}. <span className="muted">{QUIZ_FORMAT_LABEL[quiz.format]}</span>{!mine && author && <span className="muted"> · {author}</span>}</span>
            {mine && <span className="wb-mine-badge" title={shared ? '모두에게 공개 중이에요' : '나에게만 보여요'}>내 문제</span>}
          </span>
          {history.length > 0 && <span className="wb-rec" aria-label={'풀이 기록 ' + history.map((r) => SYMBOLS[r]).join(' ')}>
            {history.map((r, i) => <span key={i} className={r} aria-hidden>{SYMBOLS[r]}</span>)}
          </span>}
          <div className="wb-question-tools">
            <CardTools quiz={quiz} snap={snap} />
            {mine && <div ref={retireArea} onClick={(event) => event.stopPropagation()}>
              <Button size="small" variant="ghost" onClick={(event) => {
                retireTrigger.current = event.currentTarget;
                setRetireId(retireOpen ? null : quiz.id);
              }} aria-haspopup="dialog" aria-expanded={retireOpen} aria-controls={retireOpen ? retireDialogId : undefined}>내리기</Button>
              {retireOpen && <div className="wb-retire-pop" ref={retireDialog} id={retireDialogId} role="dialog" tabIndex={-1}
                aria-labelledby={`${retireDialogId}-title`} aria-describedby={`${retireDialogId}-detail`}>
                <p id={`${retireDialogId}-title`}>{retireRestricted ? '공개 중인 문제예요.' : '내가 만든 문제를 내릴까요?'}</p>
                <p id={`${retireDialogId}-detail`}>{retireRestricted ? '공개 문제는 개발자만 내릴 수 있어요.'
                  : shared ? '모든 사람의 문제집에서 사라지고 풀이 기록은 남아요.' : '내 문제집에서 사라지고 풀이 기록은 남아요.'}</p>
                <div className="wb-retire-actions">
                  <Button size="small" variant="ghost" disabled={retiring} onClick={() => { closeRetire(); retireTrigger.current?.focus(); }}>
                    {retireRestricted ? '닫기' : '취소'}
                  </Button>
                  {!retireRestricted && <Button size="small" variant="danger" disabled={retiring} onClick={() => void retire()}>
                    {retiring ? '내리는 중…' : '내리기'}
                  </Button>}
                </div>
              </div>}
            </div>}
          </div>
        </header>} />
      {confirmed && <div className="wb-question-actions">
        <Button size="small" variant="ghost" onClick={() => { setAttempt(null); setAnswer(''); setRevealed(false); }}>다시 답하기</Button>
      </div>}
    </div>
  );
}
