/**
 * 문제 풀이 (설계 지도 F5 · F6). 한 묶음 안에서 문제마다 풀이 id를 유지하고, 고를 때마다 기록한다.
 * 컨닝 = 펫쌤 누르기(PC · 폰 같음): 묻지 않고 바로 개념을 10초(그 항목을 비춤), 문제마다 3번. 나가기(×)는 묻지 않고 바로 — 풀던 자리는 이어서로 남는다.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Search, Star } from 'lucide-react';
import type { QuizFilter } from '../../../app/contracts';
import { lastResult, quizBlockIds, quizBuckets, solvesOf, tallySolves } from '../../../core';
import { useData, usePatchSnapshot } from '../../../data/DataProvider';
import { DEFAULT_VOICE, type Id, type Quiz, type QuizAttempt, type QuizFormat, type SubjectSnapshot } from '../../../types/schema';
import { Button, Markdown, NodeLabel, useToast } from '../../../ui';
import { MediaList } from '../images';
import { PETS } from '../notes/pets';
import { useSubjectView } from '../notes/view';
import { submitOnShortcut } from '../submitShortcut';
import './QuizPanel.css';
import { CloseIcon, ReportIcon } from './SolveIcons';
import { useSolveFocus } from './useSolveFocus';
import { QuizPaper } from './QuizPaper';
import { quizOrder } from './quizOrder';
import { getBgm, playSfx, setBgm } from '../sound/audio';
import { allowScroll, keepScroll, nearestBox } from '../notes/scrollKeeper';

/** 🔍 (선지 칸 오른쪽·OX와 전체 해설은 해설 끝): 이 선지(문제)가 나온 개념으로 가서 비춘다. 해설은 정답이 공개된 뒤에만 보이니 미리 알려 주지 않는다.
 *  PC는 마우스를 올리면, 폰(hover 없음)은 늘 보인다 (QuizPanel.css) */
function LookButton({ blockId, onLook }: { blockId: Id | undefined; onLook?: (blockId: Id) => void }) {
  if (!blockId || !onLook) return null;
  return <button type="button" className="solve-look" aria-label="관련 개념 보기" title="관련 개념 보기" onClick={() => onLook(blockId)}><Search size={16} aria-hidden /></button>;
}

/** 컨닝 중: 어느 문제를 언제까지 (개념 쪽이 그 항목을 비추고 남은 시간 막대를 그린다) */
export type Peek = { quiz: Quiz; until: number; ms: number; stop: () => void };

type Props = {
  snap: SubjectSnapshot; unitIds?: Set<Id>; initialFilter: QuizFilter;
  onCurrent?: (quiz: Quiz | undefined, graded: boolean) => void;
  /** 끝 화면인가 (다 풀었거나 문제가 없음) — 끝 화면은 PC 가운데 한 칸, 폰은 문제만 */
  onEnded?: (ended: boolean) => void;
  /** × 나가기 — 묻지 않고 바로 */
  onClose?: () => void;
  paper?: { visible: boolean; onChange: (visible: boolean) => void };
  /** 📒 목록에서 고른 문제들 — 이 순서 그대로 푼다 */
  onlyIds?: Id[];
  urls: Map<string, string>; format?: QuizFormat | null;
  /** 고른 작성자와 차수의 문제만 풀 때 사용한다. */
  inSet?: (q: Quiz) => boolean;
  onPeek?: (peek: Peek | undefined) => void;
  /** 끝 화면 [개념으로] */
  onConcept?: () => void;
  /** 🔍 관련 개념 보기: 그 개념으로 가서 비춘다 (정답 공개 뒤에만 보이는 해설 끝에 있다) */
  onLook?: (blockId: Id) => void;
  /** 오픈북이면 개념을 보며 푼다 — 가리지도, 컨닝하지도 않는다 */
  openBook?: boolean;
  shuffle?: boolean;
  /** 바깥(PC 가린 개념의 컨닝 제안 [보기])에서 컨닝을 시작할 때마다 1씩 늘어난다 */
  peekNow?: number;
  /** 지금 문제에서 컨닝할 수 있으면 남은 횟수, 아니면(풀었거나 오픈북) null — 컨닝 제안에 쓴다 */
  onPeekLeft?: (left: number | null) => void;
  /** ▶ 이어서: 지난번 문제 순서와 풀던 문제부터 */
  resume?: { order: Id[]; quizId: Id };
  /** 문제를 넘길 때마다 순서·지금 문제를 알린다 (다 풀면 null) — 이어서 기억용 */
  onProgress?: (order: Id[], quizId: Id | null) => void;
  /** 폰 카드 뒤집기용 개념 보기 버튼 */
  flipButton?: ReactNode;
};
type Session = { solveId: Id; peeked: boolean; peeksLeft: number; reveal: boolean; pad: string; answer: string };
/** 컨닝은 문제마다 3번까지 */
export const PEEKS = 3;
const fresh = (): Session => ({ solveId: crypto.randomUUID(), peeked: false, peeksLeft: PEEKS, reveal: false, pad: '', answer: '' });
const symbols = { o: 'O', peek: '△', x: 'X' } as const;
export const PEEK_MS = 10000;
/** 모든 유형 같은 규칙: 무엇을 고르든 고르는 순간 정답 칸이 배경색으로 꽉 차며 톡(is-hit).
 *  틀리게 고른 칸은 흔들리기만 한다(is-miss) — OX는 흔들린 뒤 작아지며 사라진다. 한 번 고르면 끝 */
function mark(answered: boolean, mine: boolean, right: boolean) {
  if (!answered) return '';
  return right ? 'is-hit' : mine ? 'is-miss' : '';
}
/** OX·단답 두 칸: 기다릴 땐 O 옅은 초록·X 옅은 빨강, 정답 칸은 제 색으로 꽉 찬다 */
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

export function QuizPanel({ snap, unitIds, initialFilter, onCurrent, onEnded, onClose, paper, onlyIds, urls, format, inSet, onPeek, onConcept, onLook, openBook = false, shuffle = false, peekNow = 0, onPeekLeft, resume, onProgress, flipButton }: Props) {
  const panel = useSolveFocus();
  const port = useData();
  const patchSnap = usePatchSnapshot();
  const toast = useToast();
  const pet = PETS[useSubjectView().voice ?? DEFAULT_VOICE];
  // C5의 간식 계약이 들어오기 전에도 같은 화면으로 동작한다.
  const snack = 'snack' in pet ? pet.snack as { name: string; img: string } : undefined;
  // 범위 · 유형으로 나눈 묶음을 문제집으로 한 번 더 거른다
  const bucketsNow = () => {
    const b = quizBuckets(snap, unitIds, format);
    if (!inSet) return b;
    return { unsolved: b.unsolved.filter(inSet), wrong: b.wrong.filter(inSet), correct: b.correct.filter(inSet), bookmarked: b.bookmarked.filter(inSet) };
  };
  const [order, setOrder] = useState<Id[]>(() => {
    // 이어서: 그사이 지워지거나 숨겨진 문제만 빼고 지난 순서 그대로
    if (resume) return resume.order.filter((id) => snap.quizzes.some((q) => q.id === id && !q.retired));
    // 📒 목록에서 고른 문제: 목록 순서 그대로
    if (onlyIds) return onlyIds.filter((id) => snap.quizzes.some((q) => q.id === id && !q.retired));
    const b = bucketsNow();
    const f = initialFilter === 'auto' ? b.unsolved.length ? 'unsolved' : b.wrong.length ? 'wrong' : 'all' : initialFilter;
    // '안 푼'도 문제집 전체를 가져오고 첫 안 푼 문제에서 시작한다 — 푼 문제를 잘라내면 순서·위치가 매번 달라진다
    const ids = new Set((f === 'all' || f === 'unsolved' ? [...b.unsolved, ...b.wrong, ...b.correct] : b[f]).map((q) => q.id));
    const quizzes = snap.quizzes.filter((q) => ids.has(q.id) && !q.retired);
    return quizOrder(snap, quizzes, shuffle);
  });
  const [sessions, setSessions] = useState<Record<Id, Session>>(() => Object.fromEntries(order.map((id) => [id, fresh()])));
  const [localAttempts, setLocalAttempts] = useState<QuizAttempt[]>([]);
  const [at, setAt] = useState(() => {
    if (resume) return Math.max(0, order.indexOf(resume.quizId));
    if (onlyIds || initialFilter !== 'unsolved') return 0;
    const unsolved = new Set(bucketsNow().unsolved.map((q) => q.id));
    return Math.max(0, order.findIndex((id) => unsolved.has(id)));
  });
  const [ended, setEnded] = useState(false);
  const [peekUntil, setPeekUntil] = useState(0);
  const [eating, setEating] = useState(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const attempts = [...new Map([...snap.attempts, ...localAttempts].map((a) => [a.id, a])).values()];
  const attemptsBySolve = new Map<Id, QuizAttempt[]>();
  for (const attempt of attempts) {
    const entries = attemptsBySolve.get(attempt.solveId);
    if (entries) entries.push(attempt);
    else attemptsBySolve.set(attempt.solveId, [attempt]);
  }
  const saving = useRef(new Set<Id>());
  const quizzes = order.flatMap((id) => { const q = snap.quizzes.find((q) => q.id === id && !q.retired); return q ? [q] : []; });
  const quiz = quizzes[at];
  // 정답 선지는 따로 '다시 볼 항목'을 저장하지 않는다(오답만) — 🔍는 문제가 묻는 항목으로 간다
  const asked = quiz ? quizBlockIds(quiz, snap.blocks)[0] : undefined;
  const session = quiz ? sessions[quiz.id] : undefined;
  const rows = (session && attemptsBySolve.get(session.solveId)) ?? [];
  const correct = rows.some((a) => a.isCorrect);
  const picked = new Set(rows.flatMap((a) => a.selectedChoice === null ? [] : [a.selectedChoice]));
  const result = quiz ? solvesOf(quiz, rows)[0]?.result : undefined;
  // 단답 말고는 한 번 고르면 끝 — 고르는 순간 정답이 드러난다
  const answered = !!rows.length && quiz?.format !== 'short';
  const showAll = correct || answered || !!session?.reveal;
  const peek = peekUntil > 0 && !!quiz && !ended;
  const currentId = quiz?.id;
  const paperVisible = !!paper?.visible;
  const [paperStarted, setPaperStarted] = useState(!paperVisible);
  const activeQuiz = ended || paperVisible ? undefined : quiz;
  const onCurrentRef = useRef(onCurrent);
  useEffect(() => { onCurrentRef.current = onCurrent; });
  // 정답이 공개되면(맞히든 틀리든, 단답은 답 비교) 개념을 다시 보여 준다 — 그 문제가 묻는 항목을 비춘 채로
  useEffect(() => { onCurrentRef.current?.(activeQuiz, showAll); }, [activeQuiz, showAll]);
  useEffect(() => () => onCurrentRef.current?.(undefined, false), []);
  const over = !paperVisible && (ended || !quiz);
  useEffect(() => { onEnded?.(over); }, [onEnded, over]);
  const onPeekRef = useRef(onPeek);
  useEffect(() => { onPeekRef.current = onPeek; });
  useEffect(() => {
    onPeekRef.current?.(peek && quiz ? { quiz, until: peekUntil, ms: PEEK_MS, stop: () => setPeekUntil(0) } : undefined);
    if (!peek) return;
    const timer = window.setTimeout(() => setPeekUntil(0), Math.max(0, peekUntil - Date.now()));
    return () => { window.clearTimeout(timer); onPeekRef.current?.(undefined); };
  }, [peek, peekUntil, quiz]);
  const progress = useRef(onProgress);
  useEffect(() => { progress.current = onProgress; });
  const nowId = ended ? null : quiz?.id ?? null;
  useEffect(() => { if (paperStarted) progress.current?.(order, nowId); }, [order, nowId, paperStarted]);
  const turning = !!turn;
  // 풀이 칸도 보던 자리는 손이나 누른 이동만 바꾼다 (notes/scrollKeeper.ts — 태블릿에서 올린 자리가 되돌아가던 것)
  useEffect(() => {
    const el = body.current;
    return el ? keepScroll(el, { box: nearestBox, block: '*' }) : undefined;
  }, [paperVisible]);
  useEffect(() => {
    if (turning || paperVisible) return;
    allowScroll(); // 새 문제는 맨 위부터 — 지킴이가 되돌리지 않게
    body.current?.scrollTo({ top: 0 });
    (question.current ?? body.current?.querySelector<HTMLElement>('.solve-end'))?.focus({ preventScroll: true });
  }, [currentId, ended, turning, paperVisible]);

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
  async function choose(target: Quiz, index: number | null, isCorrect: boolean) {
    const targetSession = sessions[target.id];
    if (!targetSession || attemptsBySolve.has(targetSession.solveId) || saving.current.has(targetSession.solveId)) return;
    saving.current.add(targetSession.solveId);
    // 시험지와 상세 풀이가 같은 풀이 ID에 기록해야 화면을 옮겨도 답이 이어진다.
    const input = { quizId: target.id, solveId: targetSession.solveId, selectedChoice: index, isCorrect, peeked: targetSession.peeked, contentHash: target.contentHash };
    const temp: QuizAttempt = { ...input, id: `tmp-${crypto.randomUUID()}`, userId: '', at: new Date().toISOString() };
    setLocalAttempts((prev) => [...prev, temp]);
    playSfx(isCorrect ? 'correct' : 'wrong');
    try {
      const row = await port.addAttempt(input);
      setLocalAttempts((prev) => prev.map((a) => (a.id === temp.id ? row : a)));
      patchSnap.addAttempt(target.subjectId, row);
    } catch {
      setLocalAttempts((prev) => prev.filter((a) => a.id !== temp.id));
      toast('저장하지 못했어요. 선지를 다시 골라 주세요.', 'error');
    } finally {
      saving.current.delete(targetSession.solveId);
    }
  }
  function move(direction: number) {
    if (turn) { skipTurn(); return; }
    if (!quiz || !session) return;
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
  // 컨닝: 묻지 않고 바로 개념 10초(그 항목을 비춤). 풀기 전에만, 문제마다 3번. 컨닝하고 맞히면 △
  const canPeek = !openBook && !!quiz && !!session && !ended && !showAll;
  function startPeek() {
    if (!canPeek || !session || session.peeksLeft <= 0) return;
    patch({ peeksLeft: session.peeksLeft - 1, peeked: true });
    setPeekUntil(Date.now() + PEEK_MS);
  }
  // 펫쌤을 다시 누르면 컨닝을 일찍 끝낸다
  const togglePeek = () => { if (peek) setPeekUntil(0); else startPeek(); };
  // 바깥(PC 가린 개념의 컨닝 제안 [보기])에서 시작 (처음 값은 무시)
  const lastPeekNow = useRef(peekNow);
  useEffect(() => {
    if (peekNow === lastPeekNow.current) return;
    lastPeekNow.current = peekNow;
    startPeek();
  });
  const peekLeft = canPeek && session ? session.peeksLeft : null;
  useEffect(() => { onPeekLeft?.(peekLeft); }, [onPeekLeft, peekLeft]);
  useEffect(() => () => onPeekLeft?.(null), [onPeekLeft]);
  // 키보드: 숫자로 선지, ←·→로 이전·다음 (입력칸에서는 그대로 글자)
  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, dialog') || e.altKey || e.ctrlKey || e.metaKey || !quiz || ended) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); move(1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); if (at > 0) move(-1); return; }
    if (turn) return;
    const n = Number(e.key);
    if (quiz.format !== 'short' && Number.isInteger(n) && n >= 1 && n <= quiz.choices.length) {
      const btn = body.current?.querySelectorAll<HTMLButtonElement>('.solve-choices button:not(.solve-look)')[n - 1];
      if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
    }
  }
  // 끝 화면 [X 다시] [★ 다시] [전체 다시]: 그 문제들만 새 풀이로 처음부터
  function retry(list: Quiz[]) {
    setOrder(list.map((q) => q.id));
    setSessions(Object.fromEntries(list.map((q) => [q.id, fresh()])));
    setAt(0); setEnded(false); setEating(false); setTurn(null);
  }
  const wrongNow = quizzes.filter((q) => lastResult(q, attempts.filter((a) => a.solveId === sessions[q.id]?.solveId)) === 'x');
  const starredIds = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  const starredNow = quizzes.filter((q) => starredIds.has(q.id));
  const leave = () => { setPeekUntil(0); (onConcept ?? onClose)?.(); };
  const exit = () => {
    setPeekUntil(0);
    if (paper) {
      setTurn(null);
      paper.onChange(true);
    } else onClose?.();
  };
  if (paperVisible && paper) {
    const activate = (index: number) => {
      setAt(index);
      setEnded(false);
      setPaperStarted(true);
    };
    const selectedChoices = new Map(quizzes.map((q) => [q.id, attemptsBySolve.get(sessions[q.id]!.solveId)?.[0]?.selectedChoice]));
    return <QuizPaper quizzes={quizzes} snap={snap} urls={urls} currentId={paperStarted ? quiz?.id : undefined}
      selectedChoices={selectedChoices} onClose={onClose}
      onChoose={(index, choice) => {
        const target = quizzes[index];
        if (!target?.choices[choice]) return;
        activate(index);
        void choose(target, choice, choice === target.answerIndex);
      }}
      onOpen={(index) => {
        activate(index);
        paper.onChange(false);
      }} />;
  }
  const peeksLeft = session?.peeksLeft ?? 0;
  const tally = tallySolves(attempts, Object.values(sessions).map((s) => s.solveId));
  const unitQuestions = quizzes.filter((q) => q.nodeId === quiz?.nodeId);
  const unitAt = unitQuestions.findIndex((q) => q.id === quiz?.id);
  const start = Math.max(0, Math.min(unitAt - 2, unitQuestions.length - 5));
  const phoneStart = Math.max(0, Math.min(unitAt - 1, unitQuestions.length - 3));
  const Snack = <>{snack ? <img src={snack.img} alt={snack.name} /> : <span aria-label="간식">🍪</span>}</>;

  return <section className={`solve ${peek ? 'is-peeking' : ''} ${over ? 'is-end' : ''}`} aria-label="문제 풀이" ref={panel} onKeyDown={onKey}>
    {/* 1행: 지금 문제의 단원 · 몇 번째 ··· 신고 · 별표 · 나가기 (유형·문제집·범위 이름은 고를 때 이미 봤으니 다시 쓰지 않는다).
        끝 화면엔 이 줄이 없다 — 나가기는 [개념으로]가 대신한다 (사용자 2026-11-27) */}
    {!over && quiz && <header className="solve-progress">
      <div className="solve-heading"><span className="solve-where">{snap.nodes.find((n) => n.id === quiz.nodeId)?.label}</span><span className="solve-count">{at + 1} / {quizzes.length}</span><span className="solve-heading-gap" />{flipButton}<CardTools key={quiz.id} quiz={quiz} snap={snap} />{onClose && <Button size="small" variant="ghost" onClick={exit} aria-label={paper ? "시험지로 돌아가기" : "나가기"} title={paper ? "시험지로 돌아가기" : "나가기"}><CloseIcon /></Button>}</div>
    </header>}
    <div className={`solve-body ${turn ? 'is-hold' : ''}`} ref={body} inert={turn ? true : undefined}>
      {ended || !quiz || !session ? <div className="solve-end" tabIndex={-1}>
        <img className={`solve-end-pet ${tally.x ? 'pat' : 'joy'}`} src={pet.img} alt={tally.x ? `${pet.name}이 토닥여요` : `${pet.name}이 기뻐해요`} />
        <div className="solve-tally" aria-label={`O ${tally.o}, △ ${tally.peek}, X ${tally.x}`}><span className="o">O <b>{tally.o}</b></span><span className="peek">△ <b>{tally.peek}</b></span><span className="x">X <b>{tally.x}</b></span></div>
        {!quizzes.length && <p className="muted">이 묶음에는 문제가 없어요.</p>}
        {/* [X 다시] [★ 다시] [전체 다시] / [개념으로] (설계 지도 F5 끝) */}
        <div className="qp-row"><Button disabled={!wrongNow.length} onClick={() => retry(wrongNow)}>X 다시</Button><Button disabled={!starredNow.length} onClick={() => retry(starredNow)}>★ 다시</Button><Button disabled={!quizzes.length} onClick={() => retry(quizzes)}>전체 다시</Button></div>
        <Button variant="primary" onClick={paper ? exit : leave}>{paper ? "시험지로 돌아가기" : "개념으로"}</Button>
      </div> : <article className="solve-card" key={quiz.id}>
        {quiz.assetKey && <MediaList keys={[quiz.assetKey]} assets={snap.assets} urls={urls} />}
        <div className="solve-question" ref={question} tabIndex={-1}><Markdown markdown={quiz.question} resolveAsset={(k) => urls.get(k)} /></div>
        {quiz.format === 'short' ? <div className={`solve-short ${rows.length ? (rows[0]!.isCorrect ? 'is-hit' : 'is-miss') : ''}`}>
          <input className="ui-input" aria-label="내 답" value={session.answer} disabled={rows.length > 0 || session.reveal} onChange={(e) => patch({ answer: e.target.value })} />
          {!session.reveal && !rows.length && <Button onClick={() => patch({ reveal: true })}>답 비교하기</Button>}
          {(session.reveal || rows.length > 0) && <><p className="solve-short-answer">{quiz.acceptedAnswers?.join(', ') || '해설 참고'}</p>
            {/* 스스로 채점도 OX 문제와 같은 두 칸 — O를 누르면 맞힘(초록), X를 누르면 틀림(빨강) */}
            <ol className="solve-choices is-ox" aria-label="내 답이 맞았나요?">{[true, false].map((ok) => {
              const mine = rows.length > 0 && rows[0]!.isCorrect === ok;
              return <li key={String(ok)}><button className={`${ok ? 'ox-o' : 'ox-x'} ${mine ? 'is-hit' : ''}`} disabled={rows.length > 0} aria-pressed={mine} aria-label={ok ? '맞았어요' : '틀렸어요'} onClick={() => void choose(quiz, null, ok)}>{ok ? 'O' : 'X'}</button></li>;
            })}</ol></>}
        </div> : quiz.format === 'ox' ? <OxChoices quiz={quiz} picked={rows[0]?.selectedChoice ?? null} answered={rows.length > 0} onPick={(i) => void choose(quiz, i, i === quiz.answerIndex)} explain={(m) => <Markdown markdown={m} resolveAsset={(k) => urls.get(k)} />} review={(id) => <LookButton blockId={id ?? asked} onLook={onLook} />} />
        : <ol className="solve-choices">{quiz.choices.map((c, i) => {
          const right = i === quiz.answerIndex;
          const mine = picked.has(i);
          const wrong = mine && !right;
          // 🔍는 선지 칸 안 맨 오른쪽 (버튼 안에 버튼을 넣을 수 없어 칸 위에 겹쳐 올린다). 정답이 공개된 뒤에만
          const look = (showAll || wrong) && onLook ? c.reviewBlockId ?? asked : undefined;
          return <li key={i}><div className={`solve-choice ${look ? 'has-look' : ''}`}><button className={mark(answered, mine, right)} disabled={answered} aria-pressed={picked.has(i)} onClick={() => void choose(quiz, i, i === quiz.answerIndex)}><span className="solve-choice-no">{quiz.format === 'ox' ? c.text : i + 1}</span>{quiz.format !== 'ox' && <span>{c.text}</span>}</button><LookButton blockId={look} onLook={onLook} /></div>{(showAll || wrong) && c.explanation && <div className="solve-explanation"><Markdown markdown={c.explanation} resolveAsset={(k) => urls.get(k)} /></div>}</li>;
        })}</ol>}
        {/* 전체 해설이 정답 선지 해설과 같으면 두 번 보이지 않게 */}
        {showAll && quiz.explanation && quiz.explanation.trim() !== (quiz.answerIndex == null ? undefined : quiz.choices[quiz.answerIndex]?.explanation?.trim()) && <div className="solve-overall"><span className={result ?? ''}>{result ? symbols[result] : ''}</span><Markdown markdown={quiz.explanation} resolveAsset={(k) => urls.get(k)} /><LookButton blockId={asked} onLook={onLook} /></div>}
        <Memo key={`memo-${quiz.id}`} quiz={quiz} snap={snap} />
        
      </article>}
    </div>
    {/* 진도율은 이전·다음 바로 위 — 단원을 넘길 때 펫쌤이 그 버튼으로 뛰어든다 */}
    {!ended && quiz && <div className="solve-foot">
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
                // 컨닝 = 펫쌤 누르기 (PC · 폰 같음). 오픈북 · 풀고 난 뒤엔 개념이 보이니 버튼이 아니다
                // 남은 횟수는 펫쌤 위 작은 점 (다 쓰면 흐리게)
                return !canPeek && !peek ? <span className={cls}>{face}</span>
                  : <button className={`${cls} ${peeksLeft ? '' : 'spent'}`} onClick={togglePeek} aria-label={`${pet.name}: 컨닝 (남은 ${peeksLeft}번)`} title="컨닝: 개념 10초" aria-expanded={peek} aria-disabled={!peeksLeft && !peek}>{face}<PeekDots left={peeksLeft} /></button>;
              })()}
              {i === unitAt + 1 && <span className={`solve-snack ${correct ? 'wanted' : ''}`} aria-hidden>{Snack}</span>}
            </span>;
          })}
          {start + 5 < unitQuestions.length && <span className="solve-more" aria-hidden>…</span>}
        </div>
      <nav className="solve-nav" ref={nav} aria-label="문제 넘기기"><Button variant="ghost" disabled={at === 0 || ended} onClick={() => move(-1)}>‹ 이전</Button><Button variant="primary" disabled={ended || !quiz} onClick={() => move(1)}>다음 ›</Button></nav>
    </div>}
  </section>;
}

/** 컨닝 남은 횟수: 점 셋 중 남은 만큼 채움 (글자 없이) */
export function PeekDots({ left, className = 'solve-peeks' }: { left: number; className?: string }) {
  return <span className={className} aria-hidden>{Array.from({ length: PEEKS }, (_, i) => <i key={i} className={i < left ? 'on' : ''} />)}</span>;
}

/**
 * OX: 두 칸을 좌우로. 규칙은 oxTone 위 설명.
 * 해설은 두 칸 아래에 한 줄로(칸 밑에 붙이면 좌우 높이가 어긋난다) — 정답 먼저.
 */
function OxChoices({ quiz, picked, answered, onPick, explain, review }: { quiz: Quiz; picked: number | null; answered: boolean; onPick: (i: number) => void; explain: (md: string) => ReactNode; review: (blockId: string | undefined) => ReactNode }) {
  const notes = quiz.choices.map((c, i) => ({ c, i })).filter(({ c, i }) => answered && i === quiz.answerIndex && c.explanation);
  return <>
    <ol className="solve-choices is-ox">{quiz.choices.map((c, i) => {
      const right = i === quiz.answerIndex, mine = i === picked;
      return <li key={i}><button className={`${oxTone(c.text)} ${mark(answered, mine, right)}`} disabled={answered} aria-pressed={i === picked} aria-label={c.text} onClick={() => onPick(i)}>{c.text}</button></li>;
    })}</ol>
    {notes.length > 0 && <div className="solve-ox-notes">{notes.map(({ c, i }) => <div key={i} className={oxTone(c.text)}><b aria-hidden>{c.text}</b><div className="solve-explanation">{explain(c.explanation)}{review(c.reviewBlockId)}</div></div>)}</div>}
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
  return <span className="qc-card-meta"><ReportButton quizId={quiz.id} /><button className={`qc-star ${starred ? 'on' : ''}`} aria-label="별표" aria-pressed={starred} disabled={busy} onClick={() => void star()}><Star size={20} aria-hidden /></button></span>;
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
  return <textarea className="solve-note" rows={3} aria-label="내 메모" placeholder="메모 · 계산 · 왜 헷갈렸는지 (Ctrl+Enter로 저장)" value={memo} onChange={(e) => setMemo(e.target.value)} onBlur={() => void save(memo)} onKeyDown={(e) => submitOnShortcut(e, () => void save(memo))} />;
}
/** 🚩 이상해요: 무엇이 이상한지 적어 관리자에게 보낸다 (누구나, 어느 문제든) */
function ReportButton({ quizId }: { quizId: Id }) {
  const port = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  async function send() {
    const body = text.trim();
    if (!body || sending.current) return;
    sending.current = true;
    setBusy(true);
    try { await port.reportQuiz(quizId, body); toast('신고를 보냈어요. 관리자가 확인할게요.'); setOpen(false); setText(''); }
    catch (e) { toast(e instanceof Error ? e.message : '보내지 못했어요.', 'error'); }
    finally { sending.current = false; setBusy(false); }
  }
  return (
    <span className="qc-report">
      <button className="qc-report-btn" aria-label="문제 신고" onClick={() => setOpen(!open)} aria-expanded={open} title="문제가 이상하면 알려 주세요"><ReportIcon /></button>
      {open && (
        <span className="qc-report-pop">
          <textarea className="ui-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="무엇이 이상한가요? (Ctrl+Enter로 보내기)" aria-label="신고 내용"
            onKeyDown={(e) => submitOnShortcut(e, () => void send())} />
          <span className="qc-report-row">
            <Button size="small" variant="ghost" onClick={() => setOpen(false)}>취소</Button>
            <Button size="small" variant="primary" disabled={busy || !text.trim()} onClick={() => void send()}>신고 보내기</Button>
          </span>
        </span>
      )}
    </span>
  );
}
