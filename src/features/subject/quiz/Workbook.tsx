import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ListFilter } from 'lucide-react';
import { dataSource, useData, useRefreshSubject } from '../../../data/DataProvider';
import { Button, useToast } from '../../../ui';
import { resultOf, solveHistory } from '../../../core';
import { QUIZ_FORMAT_LABEL, type Id, type Quiz, type QuizAttempt, type SolveResult, type SubjectSnapshot } from '../../../types/schema';
import { UnitFlow } from '../notes/UnitFlow';
import { unitExclusion, type Unit } from '../notes/content';
import type { ScrollCommand } from '../notes/Reading';
import { useUnitScroll } from '../notes/useUnitScroll';
import { UnitTitle } from '../notes/UnitTitle';
import { CardTools, QuizCard } from './QuizCard';
import type { AskEntry } from './AskAi';
import { useSaveQuizAttempt } from './useSaveQuizAttempt';
import type { QuizBooks } from './books';
import { workbookGroups, workbookJumpTarget, workbookNumbers, workbookViewOf, type WorkbookPick } from './workbookOrder';
import { FEATURES } from '../../../app/features';
import './Workbook.css';

const SYMBOLS: Record<SolveResult, string> = { o: 'O', peek: '△', x: 'X' };

/** 한 문제를 이번에 푼 모양 — 필터를 바꿔 카드가 사라졌다 다시 보여도 답 · 해설 · AI 답이 그대로 남게 문제집이 들고 있다 (사용자 2026-12-13) */
type QuestionSession = { attempt: QuizAttempt | null; answer: string; revealed: boolean; round: number; asks: AskEntry[] };
const NEW_SESSION: QuestionSession = { attempt: null, answer: '', revealed: false, round: 0, asks: [] };

export function Workbook({ snap, units, title, me, books, pick, urls, active, scrollCmd, onActiveUnit, onLook, onOpenFilter, onMake, rangeLimited = false }: {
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
  onLook: (unitId: Id, blockId: Id) => void;
  onOpenFilter: () => void;
  /** [✏️ 내 문제 만들기] — 문제집 맨 위에 늘 보인다 */
  onMake?: () => void;
  rangeLimited?: boolean;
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
  const names = new Map(snap.authors?.map(({ id, nickname }) => [id, nickname]));
  // 번호는 범위 안 전체로 매긴다 — 필터로 몇 문제만 보여도 원래 번호 그대로
  const groups = workbookGroups(units, view.shown, workbookNumbers(units, view.all));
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
  useUnitScroll(root, shownUnits, onActiveUnit, jumpCmd, active);

  return (
    <div className="read wb" ref={root}>
      <header className="read-head wb-head">
        <h1>{title} 문제집</h1>
        {onMake && <Button size="small" className="wb-make" onClick={onMake} title="해설을 고르거나 직접 써서 나만의 문제를 만들어요">
          <span aria-hidden>✏️</span> 내 문제 만들기
        </Button>}
      </header>
      {!view.shown.length && (unpicked && view.scoped
        ? <div className="wb-empty">
          <p className="muted">필터에서 문제집 · 유형 · 상태를 골라 주세요.</p>
          <Button size="small" onClick={onOpenFilter}><ListFilter size={15} aria-hidden /> 필터 열기</Button>
        </div>
        : <p className="muted">{view.scoped ? '이 필터에 맞는 문제가 없어요.' : rangeLimited ? '이 범위에 문제가 없어요.' : '아직 문제가 없어요.'}</p>)}
      {/* 고른 게 없으면 빈 단원 상자만 늘어서니 목록을 그리지 않는다 */}
      {view.shown.length > 0 && <UnitFlow nodes={snap.nodes} units={shownUnits}>{({ node, blocks }) => (
        <section className="read-box wb-unit" data-unit={node.id}>
          <header className="read-box-head"><UnitTitle node={node} excluded={unitExclusion(blocks.items.map(({ rev }) => rev.markdown))} /></header>
          {groups.get(node.id)?.map(({ itemId, topic, entries }) => (
            <Fragment key={itemId ?? node.id}>
              {topic && <p className="read-topic">{topic}</p>}
              {entries.map(({ quiz, number, blockId }) => (
                <WorkbookQuestion key={quiz.id + ':' + quiz.contentHash} quiz={quiz} number={number} asked={blockId}
                  session={sessions.get(quiz.id + ':' + quiz.contentHash) ?? NEW_SESSION} onSession={(patch) => patchSession(quiz.id + ':' + quiz.contentHash, patch)}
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

function WorkbookQuestion({ quiz, number, asked, session, onSession, history, author, mine, retireOpen, setRetireId, snap, urls, onLook, onAnswered }: {
  quiz: Quiz;
  number: number;
  asked?: Id;
  session: QuestionSession;
  onSession: (patch: Partial<QuestionSession>) => void;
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
  const { attempt, answer, revealed, round, asks } = session;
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

  const formatLabel = quiz.format === 'mc5' && quiz.choices.length === 4 ? '4지선다' : QUIZ_FORMAT_LABEL[quiz.format];
  return (
    <div className="wb-question">
      <QuizCard quiz={quiz} snap={snap} urls={urls} asked={asked} rows={attempt ? [attempt] : []} result={attempt ? resultOf(attempt) : undefined}
        showAll={!!attempt || revealed} round={round} onLook={onLook} answer={answer} revealed={revealed} onAnswer={(text) => onSession({ answer: text })} onReveal={() => onSession({ revealed: true })} choose={choose}
        asks={asks} onAsks={(next) => onSession({ asks: next })}
        header={<header className="wb-question-head">
          <span className="wb-question-label">
            <span>{number}. <span className="muted">{formatLabel}</span>{!mine && author && <span className="muted"> · {author}</span>}</span>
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
      {confirmed && <div className="wb-question-actions">
        <Button size="small" variant="ghost" onClick={() => onSession({ ...NEW_SESSION, round: round + 1 })}>다시 답하기</Button>
      </div>}
    </div>
  );
}
