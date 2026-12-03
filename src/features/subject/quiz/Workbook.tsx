import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ListFilter } from 'lucide-react';
import { dataSource, useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, useToast } from '../../../ui';
import { quizBlockIds, resultOf, solveHistory } from '../../../core';
import { QUIZ_FORMAT_LABEL, type Id, type Quiz, type QuizAttempt, type SolveResult, type SubjectSnapshot } from '../../../types/schema';
import { UnitFlow } from '../notes/UnitFlow';
import { unitExclusion, type Unit } from '../notes/content';
import type { ScrollCommand } from '../notes/Reading';
import { useUnitScroll } from '../notes/useUnitScroll';
import { UnitTitle } from '../notes/UnitTitle';
import { CardTools, QuizCard } from './QuizCard';
import { useSaveQuizAttempt } from './useSaveQuizAttempt';
import type { QuizBooks } from './books';
import { workbookJumpTarget, workbookViewOf, type WorkbookPick } from './workbookOrder';
import './Workbook.css';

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

export function Workbook({ snap, units, title, me, books, pick, urls, active, scrollCmd, onActiveUnit, onLook, onOpenFilter, scopeCount, onClearScope }: {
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
  onOpenFilter: () => void;
  scopeCount?: number;
  onClearScope?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  // 방금 답한 문제는 상태가 바뀌어도 그 자리에 둔다 — 필터를 바꾸면 비운다
  const [answered, setAnswered] = useState<ReadonlySet<Id>>(() => new Set());
  const pickKey = [pick.books, pick.formats, pick.results].map((l) => l.join(',')).join('|');
  const [answeredFor, setAnsweredFor] = useState(pickKey);
  if (answeredFor !== pickKey) { setAnsweredFor(pickKey); setAnswered(new Set()); }
  const [retireId, setRetireId] = useState<Id | null>(null);
  const view = workbookViewOf(snap, units, books, pick, answered);
  const unpicked = !pick.books.length || !pick.formats.length || !pick.results.length;
  const history = solveHistory(view.shown, snap.attempts);
  const names = new Map(snap.authors?.map(({ id, nickname }) => [id, nickname]));
  const groups = workbookGroups(units, view.shown);
  // 보여 줄 문제가 없는 단원은 그리지 않는다 — 그 아래가 다 빠진 장 · 절 제목도 UnitFlow가 같이 뺀다
  const shownKey = units.filter(({ node }) => groups.get(node.id)?.length).map(({ node }) => node.id).join(',');
  const shownUnits = useMemo(() => {
    const ids = new Set(shownKey.split(','));
    return units.filter(({ node }) => ids.has(node.id));
  }, [units, shownKey]);
  // 목차에서 고른 자리가 안 그려졌으면 가까운 보이는 단원으로 옮긴다
  const jumpCmd = useMemo(() => {
    if (!scrollCmd.unitId || scrollCmd.blockId) return scrollCmd;
    const ids = new Set(shownUnits.map(({ node }) => node.id));
    return { ...scrollCmd, unitId: workbookJumpTarget(snap.nodes, units, ids, scrollCmd.unitId) };
  }, [scrollCmd, snap.nodes, units, shownUnits]);
  useUnitScroll(root, units, onActiveUnit, jumpCmd, active);

  return (
    <div className="read wb" ref={root}>
      <header className="read-head">
        <h1>{title} 문제집</h1>
      </header>
      {scopeCount !== undefined && <div className="wb-scope">
        <span>{scopeCount}개 단원 문제집</span>
        <Button size="small" variant="ghost" onClick={onClearScope}>범위 해제</Button>
      </div>}
      {!view.shown.length && (unpicked && view.scoped
        ? <div className="wb-empty">
          <p className="muted">필터에서 문제집 · 유형 · 상태를 골라 주세요.</p>
          <Button size="small" onClick={onOpenFilter}><ListFilter size={15} aria-hidden /> 필터 열기</Button>
        </div>
        : <p className="muted">{view.scoped ? '이 필터에 맞는 문제가 없어요.' : scopeCount !== undefined ? '이 범위에 문제가 없어요.' : '아직 문제가 없어요.'}</p>)}
      {/* 고른 게 없으면 빈 단원 상자만 늘어서니 목록을 그리지 않는다 */}
      {view.shown.length > 0 && <UnitFlow nodes={snap.nodes} units={shownUnits}>{({ node, blocks }) => (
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
      )}</UnitFlow>}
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
  const [round, setRound] = useState(0);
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
      toast('문제를 내렸어요');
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
        showAll={!!attempt || revealed} round={round} onLook={onLook} answer={answer} revealed={revealed} onAnswer={setAnswer} onReveal={() => setRevealed(true)} choose={choose}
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
        <Button size="small" variant="ghost" onClick={() => { setAttempt(null); setAnswer(''); setRevealed(false); setRound(round + 1); }}>다시 답하기</Button>
      </div>}
    </div>
  );
}
