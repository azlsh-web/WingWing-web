/** 문제집은 개념과 같은 단원·항목 순서로 기존 문제를 펼친다. */
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { QuizFilter } from '../../../app/contracts';
import { inQuizSet, quizBlockIds, resultOf, solveHistory, type QuizSet } from '../../../core';
import { dataSource, useData, useRefreshSubject } from '../../../data/DataProvider';
import { QUIZ_FORMAT_LABEL, type Id, type Quiz, type QuizAttempt, type QuizFormat, type SolveResult, type SubjectSnapshot } from '../../../types/schema';
import { Button, useToast } from '../../../ui';
import { unitExclusion, type Unit } from '../notes/content';
import { UnitFlow } from '../notes/UnitFlow';
import { useUnitScroll, type ScrollCommand } from '../notes/useUnitScroll';
import { UnitTitle } from '../notes/UnitTitle';
import { CardTools, QuizCard } from './QuizCard';
import { useSaveQuizAttempt } from './useSaveQuizAttempt';
import './Workbook.css';

const FORMATS: QuizFormat[] = ['ox', 'mc3', 'mc5', 'short'];
const FILTERS = [{ id: 'all', label: '전체' }, { id: 'unsolved', label: '안 푼 문제' },
  { id: 'wrong', label: '틀린 문제' }, { id: 'bookmarked', label: '별표 문제' }] as const;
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

export function Workbook({ snap, units, title, urls, me, active, scrollCmd, onActiveUnit, onLook, onMake, initialFilter = 'all' }: {
  snap: SubjectSnapshot;
  units: Unit[];
  title: string;
  urls: Map<string, string>;
  me: Id | null;
  active: boolean;
  scrollCmd: ScrollCommand;
  onActiveUnit: (id: Id) => void;
  onLook: (unitId: Id, blockId: Id) => void;
  onMake: (format: QuizFormat | null) => void;
  initialFilter?: QuizFilter;
}) {
  const root = useRef<HTMLDivElement>(null);
  useUnitScroll(root, units, onActiveUnit, scrollCmd, active);
  const [format, setFormat] = useState<QuizFormat | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const [set, setSet] = useState<QuizSet>(null);
  const [retireId, setRetireId] = useState<Id | null>(null);
  const live = useMemo(() => snap.quizzes.filter((quiz) => !quiz.retired), [snap.quizzes]);
  const history = useMemo(() => solveHistory(live, snap.attempts), [live, snap.attempts]);
  const starred = useMemo(() => new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId)), [snap.quizStates]);

  // 풀이 결과가 바뀌어도 고른 선지와 해설을 읽을 수 있도록 필터를 누른 때의 문제를 유지한다.
  const matches = (filter: QuizFilter) => {
    const kind = filter === 'auto' ? (live.some((q) => !history.get(q.id)?.length) ? 'unsolved' :
      live.some((q) => history.get(q.id)?.at(-1) === 'x') ? 'wrong' : 'all') : filter;
    const ids = kind === 'all' ? null : new Set(live.filter((q) => {
      if (kind === 'bookmarked') return starred.has(q.id);
      const results = history.get(q.id);
      return kind === 'wrong' ? results?.at(-1) === 'x' : !results?.length;
    }).map((q) => q.id));
    return { kind, ids };
  };
  const [selection, setSelection] = useState(() => matches(initialFilter));
  const visible = live.filter((q) => (!format || q.format === format) && (!selection.ids || selection.ids.has(q.id)) &&
    (!mineOnly || q.authorId === me) && inQuizSet(q, set));
  const authors = [...new Set(live.filter((q) => !format || q.format === format).flatMap((q) => q.authorId ? [q.authorId] : []))];
  const names = new Map(snap.authors?.map((author) => [author.id, author.nickname]));
  const groups = workbookGroups(units, visible);

  return (
    <div className="read wb" ref={root}>
      <header className="read-head">
        <h1>{title} 문제집</h1>
        {units.length > 0 && <Button size="small" variant="ghost" onClick={() => onMake(format)}>내 문제 만들기</Button>}
      </header>
      {live.length > 0 && <>
        <div className="wb-filters" role="group" aria-label="문제 유형">
          <button type="button" aria-pressed={format === null} onClick={() => { setFormat(null); setSet(null); }}>모든 유형</button>
          {FORMATS.filter((f) => live.some((q) => q.format === f)).map((f) => (
            <button key={f} type="button" aria-pressed={format === f} onClick={() => { setFormat(f); setSet(null); }}>{QUIZ_FORMAT_LABEL[f]}</button>
          ))}
        </div>
        <div className="wb-filters" role="group" aria-label="풀이 기록">
          {FILTERS.map(({ id, label }) => <button key={id} type="button" aria-pressed={selection.kind === id} onClick={() => setSelection(matches(id))}>{label}</button>)}
          {me && live.some((q) => q.authorId === me) && <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly(!mineOnly)}>내 문제</button>}
        </div>
        {authors.length > 0 && <div className="wb-filters" role="group" aria-label="문제 작성자">
          <button type="button" aria-pressed={set === null} onClick={() => setSet(null)}>모든 작성자</button>
          <button type="button" aria-pressed={set === 'official'} onClick={() => setSet('official')}>WingWing 공식</button>
          {authors.map((id) => <button key={id} type="button" aria-pressed={set === id} onClick={() => setSet(id)}>{names.get(id) ?? '친구'}</button>)}
        </div>}
      </>}
      {visible.length === 0 && <p className="muted">{live.length ? '고른 조건에 맞는 문제가 없어요.' : '아직 문제가 없어요.'}</p>}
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
                  retireOpen={active && retireId === quiz.id} setRetireId={setRetireId} />
              ))}
            </Fragment>
          ))}
        </section>
      )}</UnitFlow>
    </div>
  );
}

function WorkbookQuestion({ quiz, number, asked, history, author, mine, retireOpen, setRetireId, snap, urls, onLook }: {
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
