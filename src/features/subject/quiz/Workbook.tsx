import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ListFilter } from 'lucide-react';
import { dataSource, useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, useToast } from '../../../ui';
import { resultOf, solveHistory } from '../../../core';
import { QUIZ_FORMAT_LABEL, type Id, type QuizFormat, type Quiz, type QuizAttempt, type SolveResult, type SubjectSnapshot } from '../../../types/schema';
import { UnitFlow } from '../notes/UnitFlow';
import { unitExclusion, type Unit } from '../notes/content';
import type { ScrollCommand } from '../notes/Reading';
import { useUnitScroll } from '../notes/useUnitScroll';
import { UnitTitle } from '../notes/UnitTitle';
import { CardTools, QuizCard } from './QuizCard';
import { useSaveQuizAttempt } from './useSaveQuizAttempt';
import type { Book, QuizBooks } from './books';
import { workbookGroups, workbookJumpTarget, workbookViewOf, type WorkbookPick } from './workbookOrder';
import { FEATURES } from '../../../app/features';
import { OneByOne } from './OneByOne';
import { flattenWorkbook, type OneItem } from './oneByOneItems';
import './Workbook.css';

const SYMBOLS: Record<SolveResult, string> = { o: 'O', peek: '△', x: 'X' };
/** 필터 ② 유형 칩과 같은 말 (WorkbookFilter) */
const FORMAT_LABEL: Record<QuizFormat, string> = { ...QUIZ_FORMAT_LABEL, mc3: '3지', mc5: '5지' };

/** 한 문제를 이번에 푼 모양 — 필터를 바꿔 카드가 사라졌다 다시 보여도 답 · 해설이 그대로 남게 문제집이 들고 있다 (사용자 2026-12-13) */
type QuestionSession = { attempt: QuizAttempt | null; answer: string; revealed: boolean; round: number };
const NEW_SESSION: QuestionSession = { attempt: null, answer: '', revealed: false, round: 0 };

export function Workbook({ snap, units, title, me, books, pick, urls, active, scrollCmd, onActiveUnit, onLook, onOpenFilter, rangeLimited = false, oneByOne = false }: {
  snap: SubjectSnapshot;
  units: Unit[];
  title: string;
  me: Id | null;
  books: QuizBooks;
  pick: WorkbookPick;
  urls: Map<string, string>;
  active: boolean;
  scrollCmd: ScrollCommand;
  onActiveUnit: (id: Id | null) => void;
  /** 관련 개념 보기 — 없으면 📖가 흐려진다 (PC에서 문제집만 볼 때) */
  onLook?: (unitId: Id, blockId: Id) => void;
  onOpenFilter: () => void;
  rangeLimited?: boolean;
  /** 설정 → 문제 풀기 → 한 문제씩 (이 기기). 기본은 목록 */
  oneByOne?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  // 방금 답한 문제는 상태가 바뀌어도 그 자리에 둔다 — 필터를 바꾸면 비운다
  const [answered, setAnswered] = useState<ReadonlySet<Id>>(() => new Set());
  const pickKey = [pick.books, pick.formats, pick.results].map((l) => l.join(',')).join('|');
  const [answeredFor, setAnsweredFor] = useState(pickKey);
  if (answeredFor !== pickKey) { setAnsweredFor(pickKey); setAnswered(new Set()); }
  const [retireId, setRetireId] = useState<Id | null>(null);
  // 문제마다 이번에 푼 모양 (문제 id + 내용 — 문제를 고치면 새로 푼다). 필터를 바꿔도 비우지 않는다
  const [sessions, setSessions] = useState<ReadonlyMap<string, QuestionSession>>(() => new Map());
  const patchSession = useCallback((key: string, patch: Partial<QuestionSession>) => setSessions((previous) => {
    const next = new Map(previous);
    next.set(key, { ...(previous.get(key) ?? NEW_SESSION), ...patch });
    return next;
  }), []);
  const view = workbookViewOf(snap, units, books, pick, answered);
  const unpicked = !pick.books.length || !pick.formats.length || !pick.results.length;
  const history = solveHistory(view.shown, snap.attempts);
  // 번호는 보이는 문제끼리 1부터 — 진행 눈금 이름(N번)도 이 번호라 필터 수를 넘지 않는다
  const groups = workbookGroups(units, view.shown);
  // 한 문제씩: 목록과 같은 순서 · 번호로 한 줄
  const oneItems = oneByOne ? flattenWorkbook(units, groups) : [];
  // 보여 줄 문제가 없는 단원은 그리지 않는다 — 그 아래가 다 빠진 장 · 절 제목도 UnitFlow가 같이 뺀다
  const shownKey = units.filter(({ node }) => groups.get(node.id)?.length).map(({ node }) => node.id).join(',');
  const shownUnits = useMemo(() => {
    const ids = new Set(shownKey.split(','));
    return units.filter(({ node }) => ids.has(node.id));
  }, [units, shownKey]);
  // 목차에서 고른 자리가 안 그려졌으면 가까운 보이는 단원으로 옮긴다
  const jumpCmd = useMemo(() => {
    if (!scrollCmd.unitId || scrollCmd.blockId) return scrollCmd;
    // 처음 필터를 고르는 동안에는 문제가 보일 때까지 열려던 단원을 기억한다.
    if (!shownUnits.length) return null;
    const ids = new Set(shownUnits.map(({ node }) => node.id));
    return { ...scrollCmd, unitId: workbookJumpTarget(snap.nodes, units, ids, scrollCmd.unitId) };
  }, [scrollCmd, snap.nodes, units, shownUnits]);
  // 한 문제씩이면 스크롤로 단원을 고르지 않는다 — 지금 문제의 단원을 OneByOne이 알린다
  useUnitScroll(root, shownUnits, onActiveUnit, jumpCmd, active && !oneByOne);
  const question = (item: OneItem) => {
    const { key, quiz, number, blockId, node } = item;
    return <WorkbookQuestion key={key} quiz={quiz} number={number} asked={blockId}
      session={sessions.get(key) ?? NEW_SESSION} onSession={(patch) => patchSession(key, patch)}
      snap={snap} urls={urls} onLook={onLook ? (id) => onLook(node.id, id) : undefined} history={history.get(quiz.id) ?? []}
      book={books.labels.get(books.byQuiz.get(quiz.id) as Book)?.label} mine={!!me && quiz.authorId === me}
      retireOpen={active && retireId === quiz.id} setRetireId={setRetireId}
      onAnswered={() => setAnswered((previous) => new Set(previous).add(quiz.id))} />;
  };
  const resultNow = (item: OneItem) => {
    const attempt = sessions.get(item.key)?.attempt;
    return attempt ? resultOf(attempt) : undefined;
  };
  const starred = new Set(snap.quizStates.filter(({ bookmarked }) => bookmarked).map(({ quizId }) => quizId));
  // 끝 화면 다시 풀기: 그 문제들의 이번 답만 비운다 (기록은 남는다 — 목록의 [다시 답하기]와 같다)
  const retry = (items: OneItem[]) => setSessions((previous) => {
    const next = new Map(previous);
    for (const { key } of items) next.set(key, { ...NEW_SESSION, round: (previous.get(key)?.round ?? 0) + 1 });
    return next;
  });

  return (
    <div className="read wb" ref={root}>
      <header className="read-head">
        <h1>{title} 문제집</h1>
      </header>
      {!view.shown.length && (unpicked && view.scoped
        ? <div className="wb-empty">
          <p className="muted">필터에서 문제집 · 유형 · 상태를 골라 주세요.</p>
          <Button size="small" onClick={onOpenFilter}><ListFilter size={15} aria-hidden /> 필터 열기</Button>
        </div>
        : <p className="muted">{view.scoped ? '이 필터에 맞는 문제가 없어요.' : rangeLimited ? '이 범위에 문제가 없어요.' : '아직 문제가 없어요.'}</p>)}
      {view.shown.length > 0 && oneByOne && <OneByOne items={oneItems} resetKey={pickKey} active={active}
        jump={jumpCmd} onActiveUnit={onActiveUnit} resultNow={resultNow} pastResult={(item) => history.get(item.quiz.id)?.at(-1)}
        starred={starred} onRetry={retry} renderQuestion={question} />}
      {/* 고른 게 없으면 빈 단원 상자만 늘어서니 목록을 그리지 않는다 */}
      {view.shown.length > 0 && !oneByOne && <UnitFlow nodes={snap.nodes} units={shownUnits}>{({ node, blocks }) => (
        <section className="read-box wb-unit" data-unit={node.id}>
          <header className="read-box-head"><UnitTitle node={node} excluded={unitExclusion(blocks.items.map(({ rev }) => rev.markdown))} /></header>
          {groups.get(node.id)?.map(({ itemId, topic, entries }) => (
            <Fragment key={itemId ?? node.id}>
              {topic && <p className="read-topic">{topic}</p>}
              {entries.map(({ quiz, number, blockId }) => question({ key: quiz.id + ':' + quiz.contentHash, quiz, number, node, ...(blockId ? { blockId } : {}) }))}
            </Fragment>
          ))}
        </section>
      )}</UnitFlow>}
    </div>
  );
}

function WorkbookQuestion({ quiz, number, asked, session, onSession, history, book, mine, retireOpen, setRetireId, snap, urls, onLook, onAnswered }: {
  quiz: Quiz;
  number: number;
  asked?: Id;
  session: QuestionSession;
  onSession: (patch: Partial<QuestionSession>) => void;
  history: SolveResult[];
  /** 필터 ① 문제집 이름 (WingWing I · 닉네임 I · 웹과제) */
  book?: string;
  mine: boolean;
  retireOpen: boolean;
  setRetireId: Dispatch<SetStateAction<Id | null>>;
  snap: SubjectSnapshot;
  urls: Map<string, string>;
  onLook?: (id: Id) => void;
  onAnswered: () => void;
}) {
  const save = useSaveQuizAttempt();
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const busy = useRef(false);
  const { attempt, answer, revealed, round } = session;
  const [retiring, setRetiring] = useState(false);
  const retireBusy = useRef(false);
  const retireArea = useRef<HTMLDivElement>(null);
  const retireTrigger = useRef<HTMLButtonElement>(null);
  const retireDialog = useRef<HTMLDivElement>(null);
  const retireDialogId = useId();
  const shared = quiz.share === 'shared';
  // 실제 API에서 공개 문제는 내 문제 빼기로 못 내리고, 과목 주인 · 함께 만드는 사람이 내린다.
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
    try { await save(quiz, crypto.randomUUID(), index, correct, false, (_id, row) => onSession({ attempt: row })); }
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

  // 번호 옆은 필터 순서대로 ① 문제집 · ② 유형 — ③ 상태는 오른쪽 풀이 기록(O X X)이 보여 주니 뺀다 (사용자 2026-12-14)
  const formatLabel = quiz.format === 'mc5' && quiz.choices.length === 4 ? '4지' : FORMAT_LABEL[quiz.format];
  const label = [book, formatLabel].filter(Boolean).join(' · ');
  return (
    <div className="wb-question" data-map-label={`${number}번`} data-result={attempt ? resultOf(attempt) : undefined}>
      <QuizCard quiz={quiz} snap={snap} urls={urls} asked={asked} rows={attempt ? [attempt] : []} result={attempt ? resultOf(attempt) : undefined}
        showAll={!!attempt || revealed} round={round} onLook={onLook} answer={answer} revealed={revealed} onAnswer={(text) => onSession({ answer: text })} onReveal={() => onSession({ revealed: true })} choose={choose}
        header={<header className="wb-question-head">
          <span className="wb-question-label">
            <span>{number}. <span className="muted">{label}</span></span>
            {mine && <span className="wb-mine-badge" title={shared ? '모두에게 공개 중이에요' : '나에게만 보여요'}>내 문제</span>}
          </span>
          {history.length > 0 && <span className="wb-rec" aria-label={'풀이 기록 ' + history.map((r) => SYMBOLS[r]).join(' ')}>
            {history.map((r, i) => <span key={i} className={r} aria-hidden>{SYMBOLS[r]}</span>)}
          </span>}
          <div className="wb-question-tools">
            {/* 📖 개념 보기 · ↺ 다시 답하기 · 🚩 · ★ 늘 같은 자리. 📖는 답하기 전에도, ↺는 답이 저장된 뒤에만 눌린다 (사용자 2026-12-14) */}
            <CardTools quiz={quiz} snap={snap} look={asked ?? quiz.blockIds?.[0]} onLook={onLook}
              onRetry={confirmed ? () => onSession({ ...NEW_SESSION, round: round + 1 }) : undefined} />
            {mine && <div ref={retireArea} onClick={(event) => event.stopPropagation()}>
              <Button size="small" variant="ghost" onClick={(event) => {
                retireTrigger.current = event.currentTarget;
                setRetireId(retireOpen ? null : quiz.id);
              }} aria-haspopup="dialog" aria-expanded={retireOpen} aria-controls={retireOpen ? retireDialogId : undefined}>내리기</Button>
              {retireOpen && <div className="wb-retire-pop" ref={retireDialog} id={retireDialogId} role="dialog" tabIndex={-1}
                aria-labelledby={`${retireDialogId}-title`} aria-describedby={`${retireDialogId}-detail`}>
                <p id={`${retireDialogId}-title`}>{retireRestricted ? '공개 중인 문제예요.' : '내가 만든 문제를 내릴까요?'}</p>
                <p id={`${retireDialogId}-detail`}>{retireRestricted ? (FEATURES.coMakers ? '공개 문제는 과목 주인이나 함께 만드는 사람이 내릴 수 있어요.' : '공개 문제는 과목 주인이 내릴 수 있어요.')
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
    </div>
  );
}
