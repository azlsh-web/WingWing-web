/** 한 묶음 안에서 문제마다 풀이 id를 유지하고, 고를 때마다 기록한다. */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Star } from 'lucide-react';
import type { QuizFilter } from '../../../app/contracts';
import { lastResult, quizBuckets, solvesOf, tallySolves, unitsInScope, buildTree, type QuizSet } from '../../../core';
import { useData, usePatchSnapshot } from '../../../data/DataProvider';
import { DEFAULT_VOICE, type Id, type Quiz, type QuizAttempt, type QuizFormat, type SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown, Modal, NodeLabel, useToast } from '../../../ui';
import { MediaList } from '../images';
import { PETS } from '../notes/pets';
import { useSubjectView } from '../notes/view';
import './QuizPanel.css';
import { LeaveSolve } from './LeaveSolve';
import { useSolveFocus } from './useSolveFocus';
import { getBgm, playSfx, setBgm } from '../sound/audio';

/** 선지 해설 아래 "관련 개념 보기" — 이 선지가 어느 개념에서 왔는지 펼쳐 바로 다시 읽게 한다.
 *  펼치기 전에는 본문이 안 보이므로 정답을 미리 알려 주지 않는다. */
function ReviewConcept({ snap, blockId, urls }: { snap: SubjectSnapshot; blockId: Id; urls: Map<string, string> }) {
  const block = snap.blocks.find((b) => b.id === blockId);
  const markdown = block ? snap.revisions[block.id]?.markdown : undefined;
  if (!markdown) return null;
  return <details className="solve-review"><summary>관련 개념 다시 보기</summary><Markdown markdown={markdown} resolveAsset={(k) => urls.get(k)} /></details>;
}

type Props = {
  snap: SubjectSnapshot; unitIds?: Set<Id>; scopeTitle: string; initialFilter: QuizFilter;
  layoutNote?: string; onCurrent?: (quiz: Quiz | undefined, graded: boolean) => void;
  onClose?: () => void; onlyIds?: Id[]; title?: string; onMore?: () => void;
  urls: Map<string, string>; format?: QuizFormat | null; set?: QuizSet;
  onPeek?: (quiz: Quiz | undefined) => void; onConcept?: () => void;
  /** 다가오는 시험이 오픈북이면 개념을 보며 푼다 — 가리지도, 컨닝을 묻지도 않는다 */
  openBook?: boolean;
  /** PC에서 가린 2열을 누를 때마다 1씩 늘어난다 → "컨닝할까요?"를 묻는다 */
  peekAsk?: number;
  /** 펫쌤을 눌러 컨닝하나. 가린 2열이 있는 PC 개념 화면에선 false (2열만 입구) */
  peekByPet?: boolean;
  /** ⚔️ 이어 풀기: 지난번 문제 순서와 풀던 문제부터 */
  resume?: { order: Id[]; quizId: Id };
  /** 문제를 넘길 때마다 순서·지금 문제를 알린다 (다 풀면 null) — 이어 풀기 기억용 */
  onProgress?: (order: Id[], quizId: Id | null) => void;
};
type Session = { solveId: Id; peeked: boolean; peeksLeft: number; reveal: boolean; pad: string; answer: string };
/** 컨닝은 문제마다 3번까지 */
const PEEKS = 3;
const fresh = (): Session => ({ solveId: crypto.randomUUID(), peeked: false, peeksLeft: PEEKS, reveal: false, pad: '', answer: '' });
const symbols = { o: 'O', peek: '△', x: 'X' } as const;
const PEEK_MS = 10000;
/** 결과 색 하나로 모든 유형을 맞춘다: 맞힘 = 초록으로 꽉 차며 톡, 틀림 = 빨강으로 꽉 차며 흔들림 */
const feel = (ok: boolean) => (ok ? 'is-hit' : 'is-miss');
/** 선지 한 칸의 결과 표시. 내가 고른 칸만 꽉 찬 색이고, 못 맞혀서 드러난 정답은 초록 테두리만 — 내 것과 헷갈리지 않게 */
function mark(mine: boolean, right: boolean, revealed: boolean, done: boolean) {
  if (mine) return feel(right);
  if (right && revealed) return 'is-answer';
  return done ? 'is-rest' : '';
}
/** OX·단답 두 칸: 기다릴 땐 O 옅은 초록·X 옅은 빨강. 고르면 한 칸만 남는다 — 맞힌 칸은 제 색으로 꽉 차며 톡,
 *  틀리게 고른 칸은 흔들린 뒤 사라져 정답 칸만 남는다 (색이 기호를 따라가도 남은 칸이 곧 정답이라 헷갈리지 않는다) */
const oxTone = (text: string) => (text.trim().toUpperCase() === 'X' ? 'ox-x' : 'ox-o');
/** 단원이 바뀔 때(옛 사이트의 box 넘김): 펫쌤이 버튼 속으로 → 다음 단원 이름이 지나감 → 반대쪽 버튼에서 튀어나와 첫 점에 앉음 */
type Turn = { phase: 'out' | 'name' | 'in'; dir: 1 | -1; to: number; label: string };
const TURN_OUT_MS = 530;
const TURN_NAME_MS = 2800;
const TURN_IN_MS = 600;
const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** el 가운데에서 to 가운데까지(px) */
function gap(el: Element, to: Element) {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  return { x: b.left + b.width / 2 - (a.left + a.width / 2), y: b.top + b.height / 2 - (a.top + a.height / 2) };
}
/** 버튼이 펫쌤을 삼키거나 내보낼 때 꿀꺽 */
const gulp = (b: Element | undefined) => b?.animate([{ transform: 'none' }, { transform: 'scale(1.08)', offset: .4 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });

export function QuizPanel({ snap, unitIds, scopeTitle, initialFilter, onCurrent, onClose, onlyIds, title, onMore, urls, format, set, onPeek, onConcept, openBook = false, peekAsk = 0, peekByPet = true, resume, onProgress }: Props) {
  const panel = useSolveFocus();
  const port = useData();
  const patchSnap = usePatchSnapshot();
  const toast = useToast();
  const pet = PETS[useSubjectView().voice ?? DEFAULT_VOICE];
  // C5의 간식 계약이 들어오기 전에도 같은 화면으로 동작한다.
  const snack = 'snack' in pet ? pet.snack as { name: string; img: string } : undefined;
  const [order, setOrder] = useState<Id[]>(() => {
    // 이어 풀기: 그사이 지워지거나 숨겨진 문제만 빼고 지난 순서 그대로
    if (resume) return resume.order.filter((id) => snap.quizzes.some((q) => q.id === id && !q.retired));
    const b = quizBuckets(snap, unitIds, format, set);
    const f = initialFilter === 'auto' ? b.unsolved.length ? 'unsolved' : b.wrong.length ? 'wrong' : 'all' : initialFilter;
    // '안 푼'도 문제집 전체를 가져오고 첫 안 푼 문제에서 시작한다 — 푼 문제를 잘라내면 순서·위치가 매번 달라진다
    const ids = new Set(onlyIds ?? (f === 'all' || f === 'unsolved' ? [...b.unsolved, ...b.wrong, ...b.correct] : b[f]).map((q) => q.id));
    const rank = new Map(unitsInScope(buildTree(snap.nodes)).map((u, i) => [u.id, i]));
    return snap.quizzes.filter((q) => ids.has(q.id) && !q.retired).sort((a, b) => (rank.get(a.nodeId) ?? 0) - (rank.get(b.nodeId) ?? 0)).map((q) => q.id);
  });
  const [sessions, setSessions] = useState<Record<Id, Session>>(() => Object.fromEntries(order.map((id) => [id, fresh()])));
  const [localAttempts, setLocalAttempts] = useState<QuizAttempt[]>([]);
  const [at, setAt] = useState(() => {
    if (resume) return Math.max(0, order.indexOf(resume.quizId));
    if (onlyIds || initialFilter !== 'unsolved') return 0;
    const unsolved = new Set(quizBuckets(snap, unitIds, format, set).unsolved.map((q) => q.id));
    return Math.max(0, order.findIndex((id) => unsolved.has(id)));
  });
  const [ended, setEnded] = useState(false);
  const [peekUntil, setPeekUntil] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [askPeek, setAskPeek] = useState(false);
  const [eating, setEating] = useState(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const attempts = [...new Map([...snap.attempts, ...localAttempts].map((a) => [a.id, a])).values()];
  const quizzes = order.flatMap((id) => { const q = snap.quizzes.find((q) => q.id === id && !q.retired); return q ? [q] : []; });
  const quiz = quizzes[at];
  const session = quiz ? sessions[quiz.id] : undefined;
  const rows = session ? attempts.filter((a) => a.solveId === session.solveId) : [];
  const correct = rows.some((a) => a.isCorrect);
  const picked = new Set(rows.flatMap((a) => a.selectedChoice === null ? [] : [a.selectedChoice]));
  const result = quiz ? solvesOf(quiz, rows)[0]?.result : undefined;
  const showAll = correct || (!!rows.length && quiz?.format === 'ox') || !!session?.reveal;
  const peek = peekUntil > 0 && !!quiz && !ended;
  const currentId = quiz?.id;
  const current = onCurrent;
  const activeQuiz = ended ? undefined : quiz;
  useEffect(() => { current?.(activeQuiz, correct); }, [current, activeQuiz, correct]);
  useEffect(() => () => current?.(undefined, false), [current]);
  useEffect(() => {
    onPeek?.(peek ? quiz : undefined);
    if (!peek) return;
    const timer = window.setTimeout(() => setPeekUntil(0), Math.max(0, peekUntil - Date.now()));
    return () => { window.clearTimeout(timer); onPeek?.(undefined); };
  }, [peek, peekUntil, quiz, onPeek]);
  const progress = useRef(onProgress);
  useEffect(() => { progress.current = onProgress; });
  const nowId = ended ? null : quiz?.id ?? null;
  useEffect(() => { progress.current?.(order, nowId); }, [order, nowId]);
  const turning = !!turn;
  useEffect(() => {
    if (turning) return;
    body.current?.scrollTo({ top: 0 });
    (question.current ?? body.current?.querySelector<HTMLElement>('.solve-end'))?.focus({ preventScroll: true });
  }, [currentId, ended, turning]);

  // 단원 넘김 한 단계씩. 그리기 전에 움직임을 걸어야 펫쌤·점이 한 번 번쩍 보이지 않는다
  useLayoutEffect(() => {
    if (!turn) return;
    const buttons = nav.current?.querySelectorAll('button');
    const door = (d: number) => buttons?.[d > 0 ? buttons.length - 1 : 0];
    const pet = track.current?.querySelector('.solve-pet');
    let timer = 0;
    if (turn.phase === 'out') {
      const d = door(turn.dir);
      if (pet && d) {
        const v = gap(pet, d);
        pet.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-14px)', opacity: 1, offset: .3 }, { transform: `translate(${v.x}px,${v.y}px) scale(.2)`, opacity: 0 }],
          { duration: 520, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' });
      }
      track.current?.querySelectorAll('.solve-dot, .solve-snack, .solve-more').forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' }));
      timer = window.setTimeout(() => { gulp(d); setAt(turn.to); setTurn({ ...turn, phase: 'name' }); }, TURN_OUT_MS);
    } else if (turn.phase === 'name') {
      timer = window.setTimeout(() => setTurn({ ...turn, phase: 'in' }), TURN_NAME_MS - 50);
    } else {
      const d = door(-turn.dir);
      gulp(d);
      if (pet && d) {
        const v = gap(pet, d);
        pet.animate([{ transform: `translate(${v.x}px,${v.y}px) scale(.2)`, opacity: 0 }, { transform: 'translateY(-16px) scale(1.06)', opacity: 1, offset: .62 }, { transform: 'none', opacity: 1 }],
          { duration: TURN_IN_MS, easing: 'cubic-bezier(.3,.7,.4,1)' });
      }
      track.current?.querySelectorAll('.solve-slot:not(.outside) .solve-dot, .solve-snack, .solve-more').forEach((el, j) => el.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'none' }],
        { duration: 260, delay: 260 + j * 45, easing: 'ease-out', fill: 'backwards' }));
      timer = window.setTimeout(() => setTurn(null), TURN_IN_MS - 40);
    }
    return () => window.clearTimeout(timer);
  }, [turn]);
  // 넘김이 끝나면 가려 둔 문제 카드가 올라온다
  const wasTurning = useRef(false);
  useLayoutEffect(() => {
    if (wasTurning.current && !turning && !still()) body.current?.querySelector('.solve-card')?.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out' });
    wasTurning.current = turning;
  }, [turning]);
  // 넘기는 중에 또 누르면 기다리지 않고 바로 끝낸다
  function skipTurn() {
    if (!turn) return;
    track.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    setAt(turn.to); setTurn(null);
  }

  // 풀 때 곡 → 다 풀면 마무리 곡. 나가면 읽기 곡으로 (과목을 아예 떠나 이미 꺼졌으면 다시 켜지 않는다)
  useEffect(() => { setBgm(ended ? 'result' : 'solve'); }, [ended]);
  useEffect(() => () => { if (getBgm()) setBgm('read'); }, []);
  useEffect(() => { if (ended) playSfx('done'); }, [ended]);
  useEffect(() => { if (eating) playSfx('snack'); }, [eating]);
  useEffect(() => { if (turn?.phase === 'out') playSfx('flip'); }, [turn?.phase]);
  useEffect(() => {
    if (!eating) return;
    const timer = window.setTimeout(() => setEating(false), 1900);
    return () => window.clearTimeout(timer);
  }, [eating]);

  function patch(values: Partial<Session>) {
    if (quiz) setSessions((prev) => ({ ...prev, [quiz.id]: { ...prev[quiz.id]!, ...values } }));
  }
  async function choose(index: number | null, isCorrect: boolean) {
    if (!quiz || !session || correct || (quiz.format === 'ox' && rows.length > 0) || (index !== null && picked.has(index))) return;
    // 고르는 순간 정답·오답을 먼저 보여 주고(임시 줄), 저장은 뒤에서 한다. 저장을 기다리면 누를 때마다 1~2초 멈췄다
    const input = { quizId: quiz.id, solveId: session.solveId, selectedChoice: index, isCorrect, peeked: session.peeked, contentHash: quiz.contentHash };
    const temp: QuizAttempt = { ...input, id: `tmp-${crypto.randomUUID()}`, userId: '', at: new Date().toISOString() };
    const subjectId = quiz.subjectId;
    setLocalAttempts((prev) => [...prev, temp]);
    playSfx(isCorrect ? 'correct' : 'wrong');
    try {
      const row = await port.addAttempt(input);
      setLocalAttempts((prev) => prev.map((a) => (a.id === temp.id ? row : a)));
      patchSnap.addAttempt(subjectId, row); // 과목 전체를 다시 받지 않는다 (홈 통계·오답노트도 이 캐시를 본다)
    } catch {
      setLocalAttempts((prev) => prev.filter((a) => a.id !== temp.id));
      toast('저장하지 못했어요. 선지를 다시 골라 주세요.', 'error');
    }
  }
  // 3지·5지를 못 맞힌 채 다음 → 정답을 띄운다. 정답을 골라야 넘어간다
  const mustPick = !!quiz && !!session && rows.length > 0 && !correct && (quiz.format === 'mc3' || quiz.format === 'mc5');
  function move(direction: number) {
    if (turn) { skipTurn(); return; }
    if (!quiz || !session) return;
    if (direction > 0 && mustPick) {
      if (!session.reveal) patch({ reveal: true });
      // 정답 선지로 초점 — Enter 한 번이면 고르고 다음으로
      window.setTimeout(() => body.current?.querySelector<HTMLElement>('.solve-choices button.right')?.focus(), 0);
      return;
    }
    setPeekUntil(0);
    const to = at + direction;
    if (to >= quizzes.length) { setEnded(true); return; }
    const next = quizzes[Math.max(0, to)];
    // 다른 단원으로 넘어가면 넘김 연출 (동작 줄이기면 바로)
    if (next && next.nodeId !== quiz.nodeId && !still()) {
      setEating(false);
      setTurn({ phase: 'out', dir: direction > 0 ? 1 : -1, to: Math.max(0, to), label: snap.nodes.find((n) => n.id === next.nodeId)?.label ?? '' });
      return;
    }
    setEating(direction > 0 && correct && quiz.nodeId === next?.nodeId);
    setAt(Math.max(0, to));
  }
  // 컨닝: 누르면 먼저 묻는다(남은 횟수). 다 쓰면 열리지 않는다. 확인해서 실제로 봤을 때만 peeked
  function openPeek() {
    if (openBook || !quiz || !session || ended || correct) return;
    if (peek) { setPeekUntil(0); return; }
    if (session.peeksLeft <= 0) return;
    setAskPeek(true);
  }
  function startPeek() {
    setAskPeek(false);
    if (!quiz || !session || session.peeksLeft <= 0) return;
    patch({ peeksLeft: session.peeksLeft - 1, ...(rows.length ? {} : { peeked: true }) });
    setPeekUntil(Date.now() + PEEK_MS);
  }
  // PC: 가린 2열을 눌렀다 (처음 값은 무시)
  const lastAsk = useRef(peekAsk);
  useEffect(() => {
    if (peekAsk === lastAsk.current) return;
    lastAsk.current = peekAsk;
    openPeek();
  });
  // 키보드: 숫자로 선지, ←·→로 이전·다음 (입력칸에서는 그대로 글자)
  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, dialog') || e.altKey || e.ctrlKey || e.metaKey || !quiz || ended) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); move(1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); if (at > 0) move(-1); return; }
    if (turn) return;
    const n = Number(e.key);
    if (quiz.format !== 'short' && Number.isInteger(n) && n >= 1 && n <= quiz.choices.length) {
      const btn = body.current?.querySelectorAll<HTMLButtonElement>('.solve-choices button')[n - 1];
      if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
    }
  }
  function retryWrong() {
    const wrong = quizzes.filter((q) => lastResult(q, attempts.filter((a) => a.solveId === sessions[q.id]?.solveId)) === 'x');
    setOrder(wrong.map((q) => q.id));
    setSessions(Object.fromEntries(wrong.map((q) => [q.id, fresh()])));
    setAt(0); setEnded(false); setEating(false); setTurn(null);
  }
  const leave = () => { setPeekUntil(0); setConfirm(false); (onConcept ?? onClose)?.(); };
  const peeksLeft = session?.peeksLeft ?? 0;
  const tally = tallySolves(attempts, Object.values(sessions).map((s) => s.solveId));
  const unitQuestions = quizzes.filter((q) => q.nodeId === quiz?.nodeId);
  const unitAt = unitQuestions.findIndex((q) => q.id === quiz?.id);
  const start = Math.max(0, Math.min(unitAt - 2, unitQuestions.length - 5));
  const phoneStart = Math.max(0, Math.min(unitAt - 1, unitQuestions.length - 3));
  const Snack = <>{snack ? <img src={snack.img} alt={snack.name} /> : <span aria-label="간식">🍪</span>}</>;

  return <section className={`solve ${peek ? 'is-peeking' : ''}`} aria-label="문제 풀이" ref={panel} onKeyDown={onKey}>
    {peek && <div className="solve-peek-clock" role="progressbar" aria-label="개념 보기 남은 시간" ><span key={peekUntil} style={{ animationDuration: `${PEEK_MS}ms` }} /></div>}
    {/* 폰: 컨닝하는 동안 화면 전체가 그 단원 개념(묻는 항목 강조)이 된다. 시간이 끝나기 전에 돌아올 수 있게 */}
    {peek && peekByPet && <button type="button" className="solve-peek-back" onClick={() => setPeekUntil(0)}>문제로 돌아가기</button>}
    <header className="solve-progress">
      {/* 한 줄: 지금 문제의 단원 · 몇 번째 · 닫기 (유형·문제집·범위 이름은 고를 때 이미 봤으니 다시 쓰지 않는다) */}
      <div className="solve-heading"><span className="solve-where" title={title ?? scopeTitle}>{quiz && !ended ? snap.nodes.find((n) => n.id === quiz.nodeId)?.label : scopeTitle}</span>{!ended && quiz && <span className="solve-count">{at + 1} / {quizzes.length}</span>}{onClose && <Button size="small" variant="ghost" onClick={() => { if (quiz && !ended) setConfirm(true); else { setPeekUntil(0); onClose(); } }} aria-label="문제 닫기">×</Button>}</div>
      {!ended && quiz && <>
        <div className={`solve-track ${turn?.phase === 'name' ? 'is-name' : ''}`} ref={track} aria-label={`단원 진행도 ${unitAt + 1} / ${unitQuestions.length}`}>
          {turn?.phase === 'name' && <span className="solve-turn-name"><b style={{ animationDuration: `${TURN_NAME_MS}ms` }}><NodeLabel label={turn.label} /></b></span>}
          {start > 0 && <span className="solve-more" aria-hidden>…</span>}
          {unitQuestions.map((q, i) => {
            const mine = solvesOf(q, attempts.filter((a) => a.solveId === sessions[q.id]?.solveId))[0]?.result;
            // 이번에 아직 안 풀었으면 지난번 결과를 흐리게 — 어디까지 풀었는지 이어 볼 수 있게
            const before = mine ? undefined : lastResult(q, attempts.filter((a) => a.quizId === q.id));
            const r = mine ?? before;
            const now = q.id === quiz.id;
            return <span key={q.id} className={`solve-slot ${i < start || i >= start + 5 ? 'outside' : ''} ${i < phoneStart || i >= phoneStart + 3 ? 'phone-outside' : ''}`}>
              <span className={`solve-dot ${r ?? ''} ${before ? 'past' : ''}`} aria-label={`${i + 1} ${r ? `${before ? '지난번 ' : ''}${symbols[r]}` : '○'}`} aria-current={now ? 'step' : undefined} />
              {now && (() => {
                const face = <><img src={pet.img} alt={pet.name} />{correct && <span className="solve-heart" aria-hidden>♥</span>}{rows.length > 0 && !correct && <span className="solve-pat" aria-hidden>♡</span>}{eating && <span className="solve-bite" aria-hidden>{Snack}</span>}</>;
                const cls = `solve-pet ${correct ? 'joy' : rows.length ? 'pat' : ''} ${eating ? 'eating' : ''}`;
                // 오픈북은 개념이 늘 보이니 컨닝 버튼이 아니다
                // PC 개념 화면은 가린 2열이 컨닝 입구라 펫쌤은 남은 횟수만 보여 준다
                return openBook || correct ? <span className={cls}>{face}</span>
                  : !peekByPet ? <span className={`${cls} ${peeksLeft ? '' : 'spent'}`} aria-label={`컨닝 남은 ${peeksLeft}번`}>{face}<span className="solve-peeks" aria-hidden>{peeksLeft}</span></span>
                  : <button className={`${cls} ${peeksLeft ? '' : 'spent'}`} onClick={openPeek} aria-label={`${pet.name}: 컨닝 (남은 ${peeksLeft}번)`} aria-expanded={peek} aria-disabled={!peeksLeft && !peek}>{face}<span className="solve-peeks" aria-hidden>{peeksLeft}</span></button>;
              })()}
              {i === unitAt + 1 && <span className={`solve-snack ${correct ? 'wanted' : ''}`} aria-hidden>{Snack}</span>}
            </span>;
          })}
          {start + 5 < unitQuestions.length && <span className="solve-more" aria-hidden>…</span>}
        </div></>}
    </header>
    <div className={`solve-body ${turn ? 'is-hold' : ''}`} ref={body} inert={turn ? true : undefined}>
      {ended || !quiz || !session ? <div className="solve-end" tabIndex={-1}>
        <img className={`solve-end-pet ${tally.x ? 'pat' : 'joy'}`} src={pet.img} alt={tally.x ? `${pet.name}이 토닥여요` : `${pet.name}이 기뻐해요`} />
        <div className="solve-tally" aria-label={`O ${tally.o}, △ ${tally.peek}, X ${tally.x}`}><span className="o">O <b>{tally.o}</b></span><span className="peek">△ <b>{tally.peek}</b></span><span className="x">X <b>{tally.x}</b></span></div>
        {!quizzes.length && <p className="muted">이 묶음에는 문제가 없어요.</p>}
        <div className="qp-row"><Button disabled={!tally.x} onClick={retryWrong}>X만 다시</Button><Button variant="primary" onClick={leave}>개념으로</Button>{onMore && <Button onClick={onMore}>문제 고르기</Button>}</div>
      </div> : <article className="solve-card" key={quiz.id}>
        <CardTools quiz={quiz} snap={snap} />
        {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} />}
        <div className="solve-question" ref={question} tabIndex={-1}><Markdown markdown={quiz.question} resolveAsset={(k) => urls.get(k)} /></div>
        {quiz.format === 'short' ? <div className={`solve-short ${rows.length ? feel(rows[0]!.isCorrect) : ''}`}>
          <input className="ui-input" aria-label="내 답" value={session.answer} disabled={rows.length > 0 || session.reveal} onChange={(e) => patch({ answer: e.target.value })} />
          {!session.reveal && !rows.length && <Button onClick={() => patch({ reveal: true })}>답 비교하기</Button>}
          {(session.reveal || rows.length > 0) && <><p className="solve-short-answer">{quiz.acceptedAnswers?.join(', ') || '해설 참고'}</p>
            {/* 스스로 채점도 OX 문제와 같은 두 칸 — O를 누르면 맞힘(초록), X를 누르면 틀림(빨강) */}
            <ol className="solve-choices is-ox" aria-label="내 답이 맞았나요?">{[true, false].map((ok) => {
              const mine = rows.length > 0 && rows[0]!.isCorrect === ok;
              return <li key={String(ok)} className={rows.length && !mine ? 'gone' : ''}><button className={`${ok ? 'ox-o' : 'ox-x'} ${mine ? 'is-hit' : ''}`} disabled={rows.length > 0} aria-pressed={mine} aria-label={ok ? '맞았어요' : '틀렸어요'} onClick={() => void choose(null, ok)}>{ok ? 'O' : 'X'}</button></li>;
            })}</ol></>}
        </div> : quiz.format === 'ox' ? <OxChoices quiz={quiz} picked={rows[0]?.selectedChoice ?? null} answered={rows.length > 0} onPick={(i) => void choose(i, i === quiz.answerIndex)} explain={(m) => <Markdown markdown={m} resolveAsset={(k) => urls.get(k)} />} review={(id) => <ReviewConcept snap={snap} blockId={id} urls={urls} />} />
        : <ol className="solve-choices">{quiz.choices.map((c, i) => {
          const right = i === quiz.answerIndex;
          const mine = picked.has(i);
          const wrong = mine && !right;
          return <li key={i}><button className={mark(mine, right, showAll, correct)} disabled={correct || (quiz.format === 'ox' && rows.length > 0) || picked.has(i)} aria-pressed={picked.has(i)} onClick={() => void choose(i, i === quiz.answerIndex)}><span className="solve-choice-no">{quiz.format === 'ox' ? c.text : i + 1}</span>{quiz.format !== 'ox' && <span>{c.text}</span>}</button>{(showAll || wrong) && c.explanation && <div className="solve-explanation"><Markdown markdown={c.explanation} resolveAsset={(k) => urls.get(k)} />{c.reviewBlockId && <ReviewConcept snap={snap} blockId={c.reviewBlockId} urls={urls} />}</div>}</li>;
        })}</ol>}
        {/* 전체 해설이 정답 선지 해설과 같으면 두 번 보이지 않게 */}
        {showAll && quiz.explanation && quiz.explanation.trim() !== (quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex]?.explanation?.trim()) && <div className="solve-overall"><span className={result ?? ''}>{result ? symbols[result] : ''}</span><Markdown markdown={quiz.explanation} resolveAsset={(k) => urls.get(k)} /></div>}
        <Memo key={`memo-${quiz.id}`} quiz={quiz} snap={snap} />
        
      </article>}
    </div>
    {!ended && quiz && <footer className="solve-nav" ref={nav}><Button variant="ghost" disabled={at === 0 || ended} onClick={() => move(-1)}>‹ 이전</Button><Button variant="ghost" aria-label="개념으로 돌아가기" onClick={() => setConfirm(true)}>📖</Button><Button variant="primary" disabled={ended || !quiz || (mustPick && !!session?.reveal)} onClick={() => move(1)}>다음 ›</Button></footer>}
    {/* 📖·×로 나가도 머리줄 버튼과 같은 팝업·같은 기능(개념으로) */}
    <LeaveSolve open={confirm} onStay={() => setConfirm(false)} onLeave={leave} />
    <Modal open={askPeek} title="컨닝할까요?" onClose={() => setAskPeek(false)} actions={<><Button onClick={() => setAskPeek(false)}>취소</Button><Button variant="primary" onClick={startPeek}>볼래요</Button></>}><p>이 문제가 묻는 개념을 {PEEK_MS / 1000}초 보여 줘요. 남은 횟수 <b>{peeksLeft}</b> / {PEEKS}</p></Modal>
  </section>;
}

/**
 * OX: 두 칸을 좌우로. 규칙은 oxTone 위 설명.
 * 해설은 두 칸 아래에 한 줄로(칸 밑에 붙이면 좌우 높이가 어긋난다) — 정답 먼저.
 */
function OxChoices({ quiz, picked, answered, onPick, explain, review }: { quiz: Quiz; picked: number | null; answered: boolean; onPick: (i: number) => void; explain: (md: string) => ReactNode; review: (blockId: string) => ReactNode }) {
  const notes = quiz.choices.map((c, i) => ({ c, i })).filter(({ c, i }) => answered && i === quiz.answerIndex && c.explanation);
  return <>
    <ol className="solve-choices is-ox">{quiz.choices.map((c, i) => {
      const right = i === quiz.answerIndex, mine = i === picked;
      const state = !answered ? '' : mine ? (right ? 'is-hit' : 'is-miss') : '';
      const gone = !answered ? '' : mine && !right ? 'gone late' : !right ? 'gone' : '';
      return <li key={i} className={gone}><button className={`${oxTone(c.text)} ${state}`} disabled={answered} aria-pressed={i === picked} aria-label={c.text} onClick={() => onPick(i)}>{c.text}</button></li>;
    })}</ol>
    {notes.length > 0 && <div className="solve-ox-notes">{notes.map(({ c, i }) => <div key={i} className={i === quiz.answerIndex ? 'is-answer' : ''}><b aria-hidden>{c.text}</b><div className="solve-explanation">{explain(c.explanation)}{c.reviewBlockId && review(c.reviewBlockId)}</div></div>)}</div>}
  </>;
}

function CardTools({ quiz, snap }: { quiz: Quiz; snap: SubjectSnapshot }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const [busy, setBusy] = useState(false);
  const starred = snap.quizStates.find((s) => s.quizId === quiz.id)?.bookmarked ?? false;
  async function star() {
    // 누르는 순간 별을 바꾸고 저장은 뒤에서 — 못 하면 되돌린다 (저장 중에는 한 번 더 못 누르게 해 순서가 꼬이지 않게)
    const prev = snap.quizStates.find((s) => s.quizId === quiz.id);
    patchSnap.setQuizState(quiz.subjectId, { userId: prev?.userId ?? '', quizId: quiz.id, bookmarked: !starred, feedbackMemo: prev?.feedbackMemo, updatedAt: new Date().toISOString() });
    setBusy(true);
    try { patchSnap.setQuizState(quiz.subjectId, await port.saveQuizUserState({ quizId: quiz.id, bookmarked: !starred })); }
    catch { patchSnap.restoreQuizState(quiz.subjectId, quiz.id, prev); toast('별표를 저장하지 못했어요.', 'error'); } finally { setBusy(false); }
  }
  return <header className="qc-card-meta"><ReportButton quizId={quiz.id} /><button className={`qc-star ${starred ? 'on' : ''}`} aria-label="별표" aria-pressed={starred} disabled={busy} onClick={() => void star()}><Star size={18} aria-hidden /></button></header>;
}

function Memo({ quiz, snap }: { quiz: Quiz; snap: SubjectSnapshot }) {
  const port = useData(); const patchSnap = usePatchSnapshot(); const toast = useToast();
  const saved = snap.quizStates.find((s) => s.quizId === quiz.id)?.feedbackMemo ?? '';
  const [memo, setMemo] = useState(saved);
  const last = useRef(saved);
  // 포스트잇처럼 늘 열려 있고, 손을 떼면(잠깐 멈추거나 밖을 누르면) 저절로 저장한다 — 저장 버튼 없음
  async function save(text: string) {
    if (text === last.current) return;
    last.current = text;
    try { patchSnap.setQuizState(quiz.subjectId, await port.saveQuizUserState({ quizId: quiz.id, feedbackMemo: text })); }
    catch { last.current = ''; toast('메모를 저장하지 못했어요.', 'error'); }
  }
  useEffect(() => {
    const t = window.setTimeout(() => void save(memo), 1200);
    return () => window.clearTimeout(t);
  }, [memo]); // eslint-disable-line react-hooks/exhaustive-deps
  return <textarea className="solve-note" rows={3} aria-label="내 메모" placeholder="메모 · 계산 · 왜 헷갈렸는지" value={memo} onChange={(e) => setMemo(e.target.value)} onBlur={() => void save(memo)} />;
}
/** 🚩 이상해요: 무엇이 이상한지 적어 관리자에게 보낸다 (누구나, 어느 문제든) */
function ReportButton({ quizId }: { quizId: Id }) {
  const port = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await port.reportQuiz(quizId, text.trim()); toast('신고를 보냈어요. 관리자가 확인할게요.'); setOpen(false); setText(''); }
    catch (e) { toast(e instanceof Error ? e.message : '보내지 못했어요.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <span className="qc-report">
      <button className="qc-report-btn" aria-label="문제 신고" onClick={() => setOpen(!open)} aria-expanded={open} title="문제가 이상하면 알려 주세요">🚩</button>
      {open && (
        <span className="qc-report-pop">
          <textarea className="ui-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="무엇이 이상한가요? (예: 정답이 틀렸어요, 선지가 두 개 맞아요)" aria-label="신고 내용" />
          <span className="qc-report-row">
            <Button size="small" variant="ghost" onClick={() => setOpen(false)}>취소</Button>
            <Button size="small" variant="primary" disabled={busy || !text.trim()} onClick={() => void send()}>신고 보내기</Button>
          </span>
        </span>
      )}
    </span>
  );
}
