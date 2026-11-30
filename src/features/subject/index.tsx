/** 과목 화면: 탐색과 설정은 왼쪽 줄, 공부 도구는 현재 보기의 오른쪽 아래에 둔다. */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, Headphones, Home, RotateCw } from 'lucide-react';
import type { QuizFilter, SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, quizBlockIds, quizScopeTree, unitsInScope, withExamQuizzes } from '../../core';
import { useAssetUrls, useData, useSubjectSnapshot } from '../../data/DataProvider';
import { isPetVoice, type Id, type PetVoice, type Quiz, type TreeNode } from '../../types/schema';
import { Button } from '../../ui';
import { MagicSkeleton, SubjectSkeleton } from './SubjectSkeleton';
import { Workbook } from './quiz/Workbook';
import { quizOrder } from './quiz/quizOrder';
import { toggleWorkbookBook, toggleWorkbookFilter, WORKBOOK_RESULTS, workbookOrder, workbookView, type WorkbookBook, type WorkbookResult } from './quiz/workbookOrder';
import { NotesPick } from './quiz/NotesPick';
import { MyQuizMaker } from './quiz/MyQuizMaker';
import { PeekDots, QuizPanel, type Peek } from './quiz/QuizPanel';
import { QuizPick, type PickReady } from './quiz/QuizPick';
import { buildQuizBooks, resumeBookKey, type Book } from './quiz/books';
import { loadBookRound, loadNotesOpenBook, loadNotesScope, loadQuizPaper, saveBookRound, saveNotesOpenBook, saveNotesScope, saveQuizPaper, type PickMemory } from './quiz/pickMemory';
import { useQuizResume, type QuizResume } from './quiz/resume';
import { ResumeFloat } from './quiz/ResumeFloat';
import { unitsWithContent } from './notes/content';
import { Reading, type ScrollCommand } from './notes/Reading';
import { allowScroll } from './notes/scrollKeeper';
import { Toc } from './notes/Toc';
import { LightPen } from './notes/LightPen';
import { PetFace } from './notes/Pet';
import { MagicPanel } from './magic/MagicPanel';
import { SUBJECT_TOUR_KEY, SubjectTour } from './Tour';
import { tourSeen } from '../../ui/Tour';
import { useUploads } from './magic/uploads';
import { SubjectViewContext, loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveShowNotes, saveShowSources, saveTextScale, saveVoice } from './notes/view';
import { SettingsButton, SettingsPanel } from './notes/PetMenu';
import { getBgm, setBgm, setSoundSet } from './sound/audio';
import { Rail } from './Rail';
import { Cello } from './cello/Cello';
import { loadCelloColor, saveCelloColor, type CelloColor } from './cello/celloFilm';
import { RAIL_FORMATS, type RailFormat } from './railFormat';
import './subject.css';
import './phone.css';

/** 한 번 풀기: 문제 패널에서 고른 값 (+ ▶ 이어서면 지난 순서 · 풀던 문제) */
type QuizRun = PickReady & { from: 'pick'; format: RailFormat; resume?: { order: Id[]; quizId: Id } };
/** 📒 목록에서 풀기: 걸러진 문제 전부(▶ 다 풀기) 또는 누른 문제 하나, 목록 순서 그대로 */
type ResumeConfig = Pick<QuizRun, 'format' | 'scopeIds' | 'book' | 'bucket' | 'openBook'>;
type NotesRun = { from: 'notes'; ids: Id[]; openBook: boolean; progress?: ResumeConfig };
type Run = QuizRun | NotesRun;
/** 개념 옆 칸: 없음(개념이 넓게) / 문제 패널 · 📒 범위 판 · 빈칸 판(떠 있는 판) / 내 문제 만들기 · 풀기(개념과 반반) */
type Side = { kind: 'none' } | { kind: 'pick'; format: RailFormat } | { kind: 'make'; format: RailFormat | null; scopeIds?: Id[] } | { kind: 'notes' } | { kind: 'solve'; run: Run; visit: number };
const NONE: Side = { kind: 'none' };
/** 📒 맨 위 세 줄에서 고른 것: 유형 · 문제집(끈 것만) · 상태 */
type Notes = { scopeIds: Id[]; results: WorkbookResult[]; formats: RailFormat[]; offBooks: string[] };
/** 홈 바로가기의 묶음 → 📒 거르기 */
const NOTE_FROM_TARGET: Record<QuizFilter, readonly WorkbookResult[]> = {
  auto: WORKBOOK_RESULTS, unsolved: ['unsolved'], wrong: ['wrong'], bookmarked: ['bookmarked'], all: WORKBOOK_RESULTS,
};

// 마지막으로 읽던 단원 — 이 브라우저에만 기억 (없거나 막혀 있으면 전체 범위 맨 앞)
/** 목차 판은 고른 줄이 없다 — 지금 보는 단원 막대만 (☰는 옮겨 가기만) */
const NO_IDS = new Set<Id>();

const lastUnitKey = (subjectId: Id) => `wingwing.lastUnit.${subjectId}`;
function loadLastUnit(subjectId: Id): Id | null {
  try { return localStorage.getItem(lastUnitKey(subjectId)); } catch { return null; }
}
function saveLastUnit(subjectId: Id, unitId: Id) {
  try { localStorage.setItem(lastUnitKey(subjectId), unitId); } catch { /* 저장 못 해도 읽기는 그대로 */ }
}
/** 풀이를 새로 열 때마다 새 번호 — 같은 묶음을 다시 풀어도 풀이 판을 처음부터 */
let visits = 0;
const nextVisit = () => ++visits;
const byFormat = <T,>(make: (f: RailFormat) => T) => Object.fromEntries(RAIL_FORMATS.map((f) => [f, make(f)])) as Record<RailFormat, T>;
/** 범위 이름: 과목 전체면 과목 이름, 여러 곳이면 "첫 곳 외 n곳" */
function scopeName(tree: TreeNode[], ids: Id[], subjectName: string) {
  const first = ids[0] ? findNode(tree, ids[0])?.label : undefined;
  if (!first || tree.every((n) => ids.includes(n.id))) return subjectName;
  return ids.length > 1 ? `${first} 외 ${ids.length - 1}곳` : first;
}
/** 개념 칸 (스크롤되는 2열) */
const conceptPane = () => document.querySelector<HTMLElement>('.subject-grid > main.col-2');

export function SubjectScreen({ target, onHome, canEdit: editMode = true, userId, onMagic: onMagicProp, prefs, onPrefs, account }: SubjectScreenProps) {
  // 🐾 펫쌤 켜기(⚙️) = 설명 보이기 + 🎧 듣기. 기본은 꺼 두고(필기만, 단권화) 켜면 고른 쌤(기본 딱쌤)
  // 설정은 계정에 저장(onPrefs) — 어느 기기로 들어와도 같다. 계정 값이 없으면 이 브라우저에 기억한 값
  const [showNotes, setShowNotes] = useState(() => prefs?.showNotes ?? loadShowNotes());
  const [voice, setVoice] = useState<PetVoice>(() => (isPetVoice(prefs?.voice) ? prefs.voice : loadVoice()));
  const pickNotes = (on: boolean) => { saveShowNotes(on); setShowNotes(on); onPrefs?.({ showNotes: on }); };
  const pickVoice = (v: typeof voice) => { saveVoice(v); setVoice(v); onPrefs?.({ voice: v }); };
  // 출처 쪽(교재 12쪽): 기본은 꺼 둔다 — 본문을 깔끔하게, 필요한 사람만 ⚙️에서 켠다
  const [showSources, setShowSources] = useState(() => prefs?.showSources ?? loadShowSources());
  // 글씨 크기: 기기마다 (폰은 크게, 노트북은 보통처럼)
  const [textScale, setTextScale] = useState(loadTextScale);
  const pickScale = (v: number) => { saveTextScale(v); setTextScale(v); };
  const [cello, setCello] = useState(false);
  const [celloColor, setCelloColor] = useState(() => loadCelloColor(target.subjectId));
  const endCello = () => setCello(false);
  const pickCelloColor = (color: CelloColor) => { saveCelloColor(target.subjectId, color); setCelloColor(color); };
  const pickSources = (on: boolean) => { saveShowSources(on); setShowSources(on); onPrefs?.({ showSources: on }); };
  const { data: rawSnap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const exams = rawSnap?.exams;
  const nodes = rawSnap?.nodes;
  const tree = useMemo(() => nodes ? buildTree(nodes) : [], [nodes]);
  const exam = exams ? currentExam(exams) : undefined;
  const examScope = exam?.scopeNodeIds;
  const quizTree = useMemo(() => quizScopeTree(tree, examScope), [tree, examScope]);
  const quizUnitIds = useMemo(() => new Set(unitsInScope(quizTree).map((unit) => unit.id)), [quizTree]);
  const snap = useMemo(() => rawSnap && withExamQuizzes(rawSnap, quizUnitIds), [rawSnap, quizUnitIds]);
  const urls = useAssetUrls(target.subjectId);
  // 관리 화면 🪄에서 넣은 파일 처리가 아직 돌고 있으면 1열 아래에 진행 상황을 보여 준다
  const uploads = useUploads(target.subjectId).filter((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'saving');
  // 📒 오답노트 목록 (없으면 개념). 홈 바로가기(view · quiz)로 바로 열 수도 있다 — 범위는 골라 온 곳, 없으면 과목 전체
  const [notes, setNotes] = useState<Notes | null>(() => (target.view === 'notes' || target.quiz ? { scopeIds: target.nodeId ? [target.nodeId] : [], results: [...NOTE_FROM_TARGET[target.quiz ?? 'auto']], formats: [...RAIL_FORMATS], offBooks: [] } : null));
  const [notesPick, setNotesPick] = useState(() => loadNotesScope(target.subjectId));
  // 📒 풀이 방식: 고른 적 없으면 null = 다가오는 시험 설정을 따른다
  const [notesBook, setNotesBook] = useState(() => loadNotesOpenBook(target.subjectId));
  // 개념은 늘 과목 전체. 들어오면 골라 온 곳(없으면 마지막으로 읽던 단원)으로 스크롤한다
  const [scrollCmd, setScrollCmd] = useState<ScrollCommand>(() => ({
    unitId: target.nodeId ?? loadLastUnit(target.subjectId), nonce: 0,
  }));
  const jumpTo = (command: Omit<ScrollCommand, 'nonce'>) =>
    setScrollCmd((previous) => ({ ...command, nonce: previous.nonce + 1 }));
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  // ⚙ 설정은 문제 칸을 차지하지 않고 떠 있다 — 문제를 풀다가도 나가지 않고 바로 연다
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [preferPaper, setPreferPaper] = useState(loadQuizPaper);
  const [paperVisible, setPaperVisible] = useState(false);
  const pickPaper = (on: boolean) => { saveQuizPaper(on); setPreferPaper(on); };
  // 홈의 문제 바로가기(challenge)는 OX 패널부터
  const [side, setSide] = useState<Side>(target.challenge ? { kind: 'pick', format: 'ox' } : NONE);
  const [pickScope, setPickScope] = useState<Id[] | null>(null);
  const [phoneConcept, setPhoneConcept] = useState(false);
  // 문제 패널에서 고른 값 · ▶ 이어서 — 유형마다, 계정에 (폰 ↔ PC, 6단계 — quiz/resume)
  const { picks, runs: resumes, setPick, setRun } = useQuizResume(target.subjectId);
  const port = useData();
  const [me, setMe] = useState<Id | null>(userId ?? null);
  const [bookRounds, setBookRounds] = useState(() => byFormat((f) => loadBookRound(target.subjectId, f)));
  useEffect(() => {
    let active = true;
    void port.currentUserId().then((id) => { if (active) setMe(id); }).catch(() => { if (active) setMe(null); });
    return () => { active = false; };
  }, [port]);
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setPhone(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  // ☰ 목차 판 — 열어서 고르면 닫힌다 (PC는 왼쪽 줄 옆에 뜨고, 폰은 내용 칸 전체)
  const [tocOpen, setTocOpen] = useState(false);
  // 듣기와 재생 조작은 같은 자리에서 바뀐다.
  const [listenHost, setListenHost] = useState<HTMLElement | null>(null);
  const [penHost, setPenHost] = useState<HTMLElement | null>(null);
  // 개념 칸 — 빛 펜이 누르기를 받는 곳
  const [conceptEl, setConceptEl] = useState<HTMLElement | null>(null);
  const [listenStop, setListenStop] = useState(0);
  const stopListen = () => setListenStop((n) => n + 1);
  // ⚙️ 안 ✨ 새 기능을 누르면 설정을 닫는다 (WhatsNew가 보내는 신호)
  // 과목에 들어오면 읽기 곡, 떠나면 끈다. 풀이 화면이 같이 열리면 그쪽 곡이 먼저 정해지니 덮지 않는다
  useEffect(() => { if (!getBgm()) setBgm('read'); return () => setBgm(null); }, []);
  // 소리 세트는 펫쌤을 따라간다 (끄면 기본 세트 — 잔잔한 피아노)
  useEffect(() => { setSoundSet(showNotes ? voice : 'base'); }, [showNotes, voice]);
  useEffect(() => {
    const shut = () => setSettingsOpen(false);
    window.addEventListener('wingwing:close-settings', shut);
    return () => window.removeEventListener('wingwing:close-settings', shut);
  }, []);
  useEffect(() => {
    if (!settingsOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setSettingsOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [settingsOpen]);
  // 떠 있는 판(☰ 목차 · 문제 패널 · 📒 범위 판)도 Esc로 닫는다 — 판 안의 팝업(dialog)이 열려 있으면 그 팝업만 닫히게 둔다
  const picking = side.kind === 'pick' || side.kind === 'notes';
  useEffect(() => {
    if (!tocOpen && !picking) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setTocOpen(false);
      setSide((cur) => (cur.kind === 'pick' || cur.kind === 'notes' ? NONE : cur));
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [tocOpen, picking]);
  // 셀로판지 판: Esc = 나가기 (떠 있는 판 · 설정 · 팝업 · 글쓰기 칸이 먼저 받는다)
  const celloOpen = !!cello;
  useEffect(() => {
    if (!celloOpen || tocOpen || picking || settingsOpen) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]') || (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]'))) return;
      setCello(false);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [celloOpen, tocOpen, picking, settingsOpen]);
  // ☰ 판을 열면 지금 보는 단원 줄에 초점 — 키보드로 바로 옮겨 간다
  useEffect(() => {
    if (!tocOpen) return;
    const frame = requestAnimationFrame(() => {
      const current = document.querySelector<HTMLElement>('.toc-row.on .toc-label:not(:disabled)');
      const top = document.querySelector<HTMLElement>('.toc-all:not(:disabled)');
      (current ?? top)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [tocOpen]);
  // 풀이 중 지금 문제 · 채점됐나 · 끝났나. 클로즈북은 개념을 가리고, 컨닝할 때만 그 항목을 비춘다
  const [solvingQuiz, setSolvingQuiz] = useState<{ quiz?: Quiz; graded: boolean }>({ graded: false });
  const [solveEnded, setSolveEnded] = useState(false);
  const [peekSent, setPeek] = useState<Peek | undefined>();
  // 컨닝은 끝 시각(until)으로도 묶는다 (C11 제안): 풀이 판 타이머가 peek을 못 지운 채 남아도, 그 시각이 지나면 읽기 전용 · 빛 펜 · 비춤이 저절로 풀린다
  const [peekOver, setPeekOver] = useState(0);
  useEffect(() => {
    if (!peekSent) return;
    const until = peekSent.until;
    const timer = window.setTimeout(() => setPeekOver(until), Math.max(0, until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [peekSent]);
  const peek = peekSent && peekSent.until !== peekOver ? peekSent : undefined;
  // PC: 가린 개념을 누르면 그 자리에 컨닝 제안(남은 횟수 점 + [보기]) — 문제마다. [보기]는 풀이 판에 컨닝 시작을 알린다(peekNow)
  const [suggestFor, setSuggestFor] = useState<Id | null>(null);
  const [peekLeft, setPeekLeft] = useState<number | null>(null);
  const [peekNow, setPeekNow] = useState(0);
  const nowSolving = useRef<{ quizId?: Id; graded: boolean }>({ graded: false });
  const peekUntil = useRef<number | undefined>(undefined);
  const examOpenBook = !!snap && currentExam(snap.exams)?.examType === 'open-book';
  const solveOpenBook = side.kind === 'solve' ? side.run.openBook : examOpenBook;
  const jumpToQuestion = (quiz: Quiz) => {
    jumpTo({ unitId: quiz.nodeId, blockId: snap && quizBlockIds(quiz, snap.blocks)[0], align: 'center' });
  };
  const onCurrentQuiz = (quiz: Quiz | undefined, graded: boolean) => {
    const last = nowSolving.current;
    const changed = last.quizId !== quiz?.id;
    if (changed) setPhoneConcept(false);
    if (quiz && ((changed && solveOpenBook) || (!changed && graded && !last.graded))) jumpToQuestion(quiz);
    nowSolving.current = { quizId: quiz?.id, graded };
    setSolvingQuiz({ quiz, graded });
  };
  const onPeek = (next: Peek | undefined) => {
    if (next && peekUntil.current !== next.until) jumpToQuestion(next.quiz);
    peekUntil.current = next?.until;
    setPeek(next);
  };
  // 같은 🔍를 다시 눌러도 순간이동한다. 강조 표시와 스크롤은 각각 처리한다.
  const [lookState, setLook] = useState<{ quizId: Id; blockId: Id } | null>(null);
  const lookQuizId = solvingQuiz.quiz?.id;
  const onLook = (blockId: Id) => {
    if (!solvingQuiz.quiz) return;
    setLook({ quizId: solvingQuiz.quiz.id, blockId });
    jumpTo({ blockId, unitId: solvingQuiz.quiz.nodeId, align: 'center' });
    setPhoneConcept(true);
  };
  // 다음 문제로 넘어가거나 풀이를 닫으면 비춘 선지는 없는 것으로 본다
  const look = lookState && lookState.quizId === lookQuizId ? lookState : null;

  // 나가면 판을 열기 전에 읽던 자리로 (사용자 2026-11-27, F7). 반반 · 📒 목록이 되기 직전에 개념 칸의 스크롤을 적어 두었다가
  // 반반이 풀리면(나가기 · 끝 화면 [개념으로] · 왼쪽 줄 다른 버튼) · 📒를 닫으면 그대로 되돌린다. ☰로 다른 곳에 가면 버린다.
  // 📒는 따로 적는다(notesSpot): 📒 안에서 여러 번 풀고 ×로 목록에 돌아와도 📒를 닫을 때까지 그대로 둔다
  const readingSpot = useRef<number | null>(null);
  const notesSpot = useRef<number | null>(null);
  const split = side.kind === 'solve' || side.kind === 'make';
  const rememberSpot = () => { if (!split && !notes) readingSpot.current = conceptPane()?.scrollTop ?? null; };
  // 되돌리기는 그린 뒤에 한다 — 개념(Reading)이 풀던 문제 단원 · 목차에서 고른 곳으로 스스로 옮겨 간 다음에 덮어써야 한다
  const pendingTop = useRef<number | null>(null);
  useEffect(() => {
    const top = pendingTop.current;
    if (top === null) return;
    pendingTop.current = null;
    requestAnimationFrame(() => { const pane = conceptPane(); if (pane) { allowScroll(); pane.scrollTop = top; } });
  });
  const wasSplit = useRef(split);
  useEffect(() => {
    const top = readingSpot.current;
    if (wasSplit.current && !split && top !== null) {
      readingSpot.current = null;
      requestAnimationFrame(() => { const pane = conceptPane(); if (pane) { allowScroll(); pane.scrollTop = top; } });
    }
    wasSplit.current = split;
  }, [split]);
  // PC 컨닝 제안은 바깥을 누르거나 Esc면 닫힌다 (가린 개념을 다시 눌러도)
  useEffect(() => {
    if (!suggestFor) return;
    const out = (e: PointerEvent) => { if (!(e.target as Element).closest('.peek-suggest, .peek-cover')) setSuggestFor(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setSuggestFor(null); };
    document.addEventListener('pointerdown', out);
    window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); window.removeEventListener('keydown', esc); };
  }, [suggestFor]);

  const { blocks, revisions } = rawSnap ?? {};
  const readUnits = useMemo(() => blocks && revisions
    ? unitsWithContent(unitsInScope(tree), blocks, revisions, voice)
    : [], [tree, blocks, revisions, voice]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const books = useMemo(() => buildQuizBooks(rawSnap?.quizzes ?? [], rawSnap?.authors), [rawSnap?.quizzes, rawSnap?.authors]);
  // 처음 들어오면 한 번 사용법 안내 (내용이 있는 과목에서만)
  const [touring, setTouring] = useState(() => !tourSeen(SUBJECT_TOUR_KEY));
  const onActiveUnit = useCallback((id: Id) => { setActiveUnitId(id); saveLastUnit(target.subjectId, id); }, [target.subjectId]);
  // 접속 상태: 관리 화면에 "지금 ○○ · 단원 · 개념/문제 보는 중"
  const presenceUnit = activeUnitId && snap ? snap.nodes.find((n) => n.id === activeUnitId)?.label : undefined;
  const presenceView = side.kind === 'solve' ? '문제 풀기' : notes ? '오답노트' : '개념';
  useEffect(() => {
    if (snap) port.reportPresence({ subjectId: snap.subject.id, subjectName: snap.subject.name, nodeLabel: presenceUnit, view: presenceView });
  }, [port, snap, presenceUnit, presenceView]);

  if (isError) return <div className="subject-msg">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>;
  if (!snap) return <SubjectSkeleton />;
  // 고치기·🪄는 이 과목 주인만 — 남이 공개한 과목은 개발자 모드여도 읽기만 (서버도 404)
  const canEdit = editMode && (!userId || snap.subject.ownerId === userId);
  const onMagic = canEdit ? onMagicProp : undefined;

  // 이 과목에 설명이 있는 쌤 (⚙에서 "아직 없어요" 표시). 고른 쌤 설명이 없는 자리는 목소리 없는 설명으로 채운다
  const voicesHere = new Set(snap.blocks.map((b) => b.note?.voice).filter(isPetVoice));
  const activeUnit = readUnits.find(({ node }) => node.id === activeUnitId)?.node ?? readUnits[0]?.node;
  const viewChapterId = activeUnit ? ancestorsOf(snap.nodes, activeUnit.id)[0]?.id ?? activeUnit.id : null;
  const defaultScope = activeUnit && quizUnitIds.has(activeUnit.id) ? [activeUnit.id] : [];
  const nodeIds = new Set<Id>();
  const addScopeNodes = (nodes: TreeNode[]) => nodes.forEach((node) => { nodeIds.add(node.id); addScopeNodes(node.children); });
  addScopeNodes(quizTree);
  const scopeOr = (ids: Id[] | undefined | null) => {
    const kept = ids?.filter((id) => nodeIds.has(id)) ?? [];
    return kept.length ? kept : viewChapterId && nodeIds.has(viewChapterId) ? [viewChapterId] : quizTree.map((n) => n.id);
  };
  const pickValue = (f: RailFormat): PickMemory => {
    const pick = picks[f];
    const round = bookRounds[f];
    const book = round && books.labels.has(round) && resumeBookKey(round, books, me) === pick?.book ? round : pick?.book;
    return { ...pick, book, scopeIds: pickScope?.filter((id) => nodeIds.has(id)) ?? defaultScope };
  };
  const changePick = (f: RailFormat, m: PickMemory) => {
    setPickScope(m.scopeIds);
    const round = m.book?.startsWith('author:') ? m.book : undefined;
    setBookRounds((previous) => ({ ...previous, [f]: round }));
    saveBookRound(snap.subject.id, f, round);
    setPick(f, { ...m, scopeIds: [], book: resumeBookKey(m.book, books, me) });
  };
  const unitSet = (ids: Id[]) => new Set(unitsInScope(quizTree, ids).map((u) => u.id));
  // ▶ 이어서: 그사이 지워진 문제는 빼고 센다
  const resumeInfo = (f: RailFormat) => {
    const r = resumes[f];
    const left = r ? r.order.filter((id) => snap.quizzes.some((q) => q.id === id && !q.retired)) : [];
    if (!r || !left.length) return null;
    const at = Math.max(0, left.indexOf(r.quizId));
    const book = books.byQuiz.get(left[at]!);
    const label = (book && books.labels.get(book)?.label) || '';
    return { r, label, at: at + 1, total: left.length };
  };
  // 떠 있는 ▶: 이 과목에서 가장 최근에 풀던 것 하나
  const latest = RAIL_FORMATS.flatMap((f) => { const info = resumeInfo(f); return info ? [{ f, ...info }] : []; })
    .sort((a, b) => (b.r.savedAt ?? '').localeCompare(a.r.savedAt ?? ''))[0];
  const notesValue = notesPick ?? scopeOr(notes?.scopeIds);
  const notesUnits = notes ? unitsInScope(quizTree, notes.scopeIds.filter((id) => nodeIds.has(id)).length ? notes.scopeIds : undefined) : [];
  const notesFormat = notes?.formats.length === 1 ? notes.formats[0] : undefined;
  // 📒 풀기 범위 판의 문제 수 — 목록 맨 위 세 줄(유형 · 문제집 · 상태)을 그대로 적용한다
  const scopedQuestions = picking && side.kind === 'notes' && notes && notesValue.length
    ? workbookView(workbookOrder(snap, unitsInScope(quizTree, notesValue), RAIL_FORMATS), snap.attempts,
      new Set(snap.quizStates.filter((state) => state.bookmarked).map((state) => state.quizId)), books, notes).shown
    : [];

  const solvingClosedBook = side.kind === 'solve' && !solveOpenBook;
  // 오픈북에서 목차를 누르면 풀이를 둔 채 개념만 옮긴다.
  function jump(id: Id | null) {
    if (solvingClosedBook) return;
    if (phone) setTocOpen(false);
    readingSpot.current = null;
    if (side.kind === 'solve') {
      setPhoneConcept(true);
    } else {
      notesSpot.current = null;
      if (picking) setSide(NONE);
      setNotes(null);
    }
    jumpTo({ unitId: id });
  }
  // 풀이 · 만들기를 묻지 않고 바로 닫는다 — 반반이 풀리면 읽던 자리로 (위 readingSpot). 📒에서 풀던 것은 목록으로
  const leave = () => { setSide(NONE); setPeek(undefined); setSuggestFor(null); setPhoneConcept(false); };
  // 📒를 닫고 📒를 열기 전에 보던 개념 자리로 (📒 목록 × · 📒에서 푼 끝 화면 [개념으로] · 왼쪽 줄 다른 버튼)
  const exitNotes = () => {
    if (!notes) return;
    pendingTop.current = notesSpot.current; notesSpot.current = null;
    setNotes(null); leave();
  };
  const startRun = (run: QuizRun) => {
    rememberSpot(); stopListen();
    setSolveEnded(false); setPeek(undefined); setSuggestFor(null); setPhoneConcept(false);
    setPaperVisible(preferPaper && !run.resume);
    setSide({ kind: 'solve', run, visit: nextVisit() });
  };
  const saveRunResume = (run: ResumeConfig, order: Id[], quizId: Id | null) => {
    // 서버에는 기존 분류와 정확한 문항 순서를 저장한다.
    const book: Book = resumeBookKey(run.book, books, me) ?? 'official';
    const next: QuizResume | null = quizId ? { format: run.format, scopeIds: run.scopeIds, book, bucket: run.bucket, openBook: run.openBook, order, quizId } : null;
    setRun(run.format, next);
  };
  // ▶ 이어서: 그 유형 · 범위 · 풀던 자리로 (풀이 방식은 문제 고르기 팝업에서 고른 것, 떠 있는 ▶는 지난번 그대로)
  const resumeRun = (f: RailFormat, openBook?: boolean) => {
    const res = resumeInfo(f);
    if (res) startRun({ from: 'pick', format: f, scopeIds: res.r.scopeIds, book: res.r.book, bucket: res.r.bucket, openBook: openBook ?? res.r.openBook, resume: { order: res.r.order, quizId: res.r.quizId } });
  };
  const notesOpenBook = notesBook ?? examOpenBook;
  const pickNotesBook = (openBook: boolean) => { saveNotesOpenBook(snap.subject.id, openBook); setNotesBook(openBook); };
  const openNotesPick = () => {
    setTocOpen(false); setSettingsOpen(false);
    setNotesPick(scopeOr(notesPick?.length ? notesPick : notes?.scopeIds));
    setSide({ kind: 'notes' });
  };
  const solveNotes = (ids: Id[], progress?: ResumeConfig) => {
    stopListen(); setTocOpen(false); setSolveEnded(false); setPeek(undefined); setSuggestFor(null); setPhoneConcept(false);
    setPaperVisible(preferPaper && !!progress);
    setSide({ kind: 'solve', run: { from: 'notes', ids, openBook: notesOpenBook, progress }, visit: nextVisit() });
  };
  const startNotes = (shuffle: boolean) => {
    const first = scopedQuestions[0];
    if (!first || first.format === 'short') return;
    saveNotesScope(snap.subject.id, notesValue);
    const ids = shuffle ? quizOrder(snap, scopedQuestions, true) : scopedQuestions.map((q) => q.id);
    solveNotes(ids, { format: first.format, scopeIds: notesValue, book: books.byQuiz.get(first.id) ?? 'official', bucket: 'all', openBook: notesOpenBook });
  };
  // 유형 하나일 때 예전 문제 고르기(＋ 내 문제 만들기가 있는 곳)로
  const pickNotesBookSet = (format: RailFormat) => {
    exitNotes();
    setPickScope(notesValue);
    setSide({ kind: 'pick', format });
  };
  const paper = preferPaper && side.kind === 'solve' && paperVisible;
  const solving = side.kind === 'solve' && !paper;
  const making = side.kind === 'make';
  // 풀기 · 내 문제 만들기는 개념과 반반, 아니면 개념(또는 📒 목록)이 넓게. PC 끝 화면은 가운데 한 칸 (F5 끝)
  const mode = paper ? 'paper' : solving && solveEnded && !phone ? 'quiz-end' : solving || making ? 'quiz-open' : 'read';
  // 📒 목록을 보는 중 (풀이를 열면 목록은 밑에 감춰 둔다 — 나가면 그 자리 그대로)
  const notesList = !!notes && side.kind !== 'solve';
  // 오픈북이면 개념을 보며 푼다. 클로즈북은 개념을 가리고, 컨닝할 때만 그 항목을 비춘다. 정답이 나오면 다시 보여 준다(그 항목 비춤)
  // 풀이를 닫은 바로 그 그림에선 아직 지난 문제가 남아 있다 — 풀이 중(solving)일 때만 가리고 비춘다 (가린 채면 되돌린 스크롤이 0으로 잘린다)
  const veiled = solving && !solveOpenBook && !!solvingQuiz.quiz && !solvingQuiz.graded && !peek;
  const questionBlockIds = solvingQuiz.quiz ? quizBlockIds(solvingQuiz.quiz, snap.blocks) : [];
  // 강조는 한 번에 하나: 처음엔 문제가 묻는 항목, 🔍를 누르면 그 선지 항목으로 바뀐다. 컨닝 중엔 그 문제 항목(개념 전체는 흐리지 않고 보인다)
  const lookedBlockIds = look ? [look.blockId] : questionBlockIds;
  const shownBlockIds = peek ? quizBlockIds(peek.quiz, snap.blocks) : solving && solvingQuiz.quiz && (solveOpenBook || solvingQuiz.graded) ? lookedBlockIds : undefined;
  // 개념이 보이는 동안에만 폰에서 두 면을 전환할 수 있다.
  const hasSolve = phone && solving;
  const quizOnly = hasSolve && (solveEnded || !solvingQuiz.quiz || veiled);
  const phoneFlip = hasSolve && !quizOnly;
  const conceptFace = phoneFlip && (phoneConcept || !!peek);
  const flipButton = phoneFlip && !peek ? (
    <Button size="small" variant="ghost" className="solve-flip-btn" onClick={() => setPhoneConcept(true)} aria-label="개념 보기 (카드 뒤집기)">
      <BookOpen size={15} aria-hidden /> 개념
    </Button>
  ) : undefined;
  // 개념 읽기 전용 + 빛 펜 = 컨닝 10초 동안만 (펫쌤 컨닝 · PC 가린 개념 [보기] 둘 다 peek). 켜고 끄는 곳은 여기 하나(SubjectViewContext의 readOnly).
  // 개념을 볼 수 있는 풀이 화면에는 저장한 표시와 포스트잇이 보인다.
  const readOnly = solving && !!peek;
  // 빛 펜은 개념이 보일 때만 (폰 문제만 · PC 끝 화면엔 개념이 없다 — 컨닝 중엔 보통 보인다)
  const lightPen = readOnly && !veiled && !quizOnly && mode !== 'quiz-end';
  const celloOn = cello && !split && !notes;
  const blankUnits = celloOn ? quizUnitIds : undefined;

  const sheetOpen = picking;
  const closeSheet = () => { if (sheetOpen) setSide(NONE); };
  const reading = !split && !notes && tree.length > 0;
  const toolsShown = !split && (!phone || !tocOpen) && !sheetOpen;
  const penShown = reading && toolsShown && !settingsOpen;

  const help = () => { setSettingsOpen(false); endCello(); exitNotes(); leave(); setTouring(true); };
  const settingsPanel = (
    <SettingsPanel onTheme={(t) => onPrefs?.({ theme: t })} petOn={showNotes} onPetOn={pickNotes} voice={voice} voicesHere={voicesHere} onVoice={pickVoice} showSources={showSources} onSources={pickSources}
      textScale={textScale} onTextScale={pickScale} quizPaper={preferPaper} onQuizPaper={pickPaper} onHelp={help} onClose={() => setSettingsOpen(false)} account={account} />
  );

  const sidePanel = (() => {
    if (side.kind === 'make') {
      // 📒 문제집 줄의 ＋에서 왔으면 그 범위 · 닫으면 목록으로, 아니면 문제 고르기의 범위 · 닫으면 문제 고르기로
      const { format, scopeIds } = side;
      const ids = scopeIds ?? (format ? pickValue(format).scopeIds : []);
      const units = unitsInScope(quizTree, ids);
      return <MyQuizMaker key={ids.join()} snap={snap} units={units} scopeTitle={scopeName(tree, ids, snap.subject.name)} format={format}
        onClose={() => setSide(scopeIds || !format ? NONE : { kind: 'pick', format })} />;
    }
    if (side.kind === 'pick') {
      const f = side.format;
      const res = resumeInfo(f);
      const value = pickValue(f);
      return <QuizPick key={f} snap={snap} tree={quizTree} format={f} me={me} books={books} value={value} scopeTitle={scopeName(tree, value.scopeIds, snap.subject.name)} onChange={(m) => changePick(f, m)} bookDefault={examOpenBook}
        resume={res ? { where: scopeName(tree, res.r.scopeIds, snap.subject.name), label: res.label, at: res.at, total: res.total, openBook: res.r.openBook } : undefined}
        onResume={(openBook) => resumeRun(f, openBook)}
        onStart={(ready) => startRun({ ...ready, from: 'pick', format: f })}
        onMake={() => { rememberSpot(); stopListen(); setSide({ kind: 'make', format: f }); }} onClose={closeSheet} />;
    }
    if (side.kind === 'notes') {
      return <NotesPick tree={quizTree} value={notesValue} count={scopedQuestions.length}
        onChange={setNotesPick} openBook={notesOpenBook} onOpenBook={pickNotesBook} onStart={startNotes} onClose={closeSheet}
        onBooks={notesFormat ? () => pickNotesBookSet(notesFormat) : undefined} />;
    }
    if (side.kind === 'solve') {
      const run = side.run;
      const paperMode = preferPaper && (run.from === 'pick' || run.progress) ? {
        visible: paper,
        onChange: (visible: boolean) => { setPhoneConcept(false); setSuggestFor(null); setPaperVisible(visible); },
      } : undefined;
      const common = { snap, urls, onCurrent: onCurrentQuiz, onEnded: setSolveEnded, onPeek, onPeekLeft: setPeekLeft, peekNow, onLook, openBook: run.openBook, flipButton, paper: paperMode } as const;
      // 📒에서 푼 것: × = 목록으로, 끝 화면 [개념으로] = 📒를 닫고 보던 개념으로
      if (run.from === 'notes') {
        const config = run.progress;
        return <QuizPanel key={side.visit} {...common} initialFilter="all" onlyIds={run.ids} onClose={leave}
          onConcept={config ? leave : exitNotes} onProgress={config ? (order, quizId) => saveRunResume(config, order, quizId) : undefined} />;
      }
      return <QuizPanel key={side.visit} {...common} unitIds={unitSet(run.scopeIds)} format={run.format} inSet={(q) => books.byQuiz.get(q.id) === run.book} initialFilter={run.bucket}
        onConcept={leave} onClose={leave} shuffle={run.shuffle} resume={run.resume} onProgress={(order, quizId) => saveRunResume(run, order, quizId)} />;
    }
    return null;
  })();

  const toggleNotes = () => {
    setTocOpen(false); setSettingsOpen(false); endCello();
    if (notes) { exitNotes(); return; }
    stopListen();
    notesSpot.current = conceptPane()?.scrollTop ?? null;
    leave();
    setNotes({ scopeIds: [], results: [...WORKBOOK_RESULTS], formats: [...RAIL_FORMATS], offBooks: [] });
  };
  const toggleNotesFormat = (format: RailFormat) => setNotes((current) => current
    ? { ...current, formats: toggleWorkbookFilter(RAIL_FORMATS, current.formats, format) } : current);
  const toggleNotesResult = (result: WorkbookResult) => setNotes((current) => current
    ? { ...current, results: toggleWorkbookFilter(WORKBOOK_RESULTS, current.results, result) } : current);
  const toggleNotesBook = (id: string, visible: WorkbookBook[]) => setNotes((current) => current
    ? { ...current, offBooks: toggleWorkbookBook(visible, current.offBooks, id) } : current);
  const viewToggle = <button type="button" data-tour="notes" className="study-view-toggle" aria-label="개념과 오답노트 전환"
    aria-pressed={!!notes} title={notes ? '개념으로 돌아가기' : '오답노트 열기'} onClick={toggleNotes}>
    <img src={notes ? '/icons/books-wrong.svg' : '/icons/books-concept.svg'} alt="" />
  </button>;
  const homeButton = <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" title="홈으로"><Home size={20} aria-hidden /></button>;
  const settingsButton = <SettingsButton className="rail-btn" open={settingsOpen}
    onToggle={() => { setTocOpen(false); if (!settingsOpen) closeSheet(); setSettingsOpen(!settingsOpen); }} />;
  const rail = <Rail tocOpen={tocOpen} leading={phone ? undefined : homeButton}
    onToc={() => { setSettingsOpen(false); if (!tocOpen) closeSheet(); setTocOpen(!tocOpen); }}
    tools={!phone && penShown ? <div ref={setPenHost} /> : undefined}
    trailing={phone ? viewToggle : settingsButton} />;

  // 폰 범위 판에서만 아래 개념과 누르기가 겹치지 않게 한다.
  const backdrop = phone && sheetOpen && <button type="button" className="toc-backdrop" onClick={closeSheet} aria-label="닫기" />;
  const toc = tocOpen && (
    <aside className="col col-1 col-scroll toc-open">
      <Toc
        title={snap.subject.name}
        subjectId={snap.subject.id}
        tree={tree}
        mastery={mastery}
        selectedId={null}
        openIds={NO_IDS}
        viewingId={(!notes || solving) ? activeUnit?.id ?? null : null}
        onSelect={jump}
        locked={solvingClosedBook}
        lead={phone ? homeButton : undefined}
        trail={phone ? settingsButton : undefined}
        // 처리 중인 파일이 있을 때만 — 빈 칸이면 위 구분선만 남아 목차 아래에 가로선이 생긴다
        footer={uploads.length > 0 &&
          <div className="toc-foot">
            {uploads.map((j) => (
              <p key={j.id} className="toc-upload" role="status">
                📥 {j.name} {j.status === 'reading' ? `글자 뽑는 중 ${j.page ?? 0}/${j.total ?? '?'}쪽` : j.status === 'saving' ? '저장 중…' : '대기 중'}
                {j.status === 'reading' && j.total ? <progress max={j.total} value={j.page ?? 0} /> : null}
              </p>
            ))}
          </div>
        }
      />
    </aside>
  );
  // 컨닝 남은 시간 막대 — 개념 칸 맨 위에서 줄어든다 (F5)
  const peekClock = peek && <div className="peek-clock" role="progressbar" aria-label="컨닝 남은 시간"><span key={peek.until} style={{ animationDuration: `${peek.ms}ms` }} /></div>;
  const showSuggest = veiled && !!solvingQuiz.quiz && suggestFor === solvingQuiz.quiz.id;
  const readingProps = { snap, units: readUnits, title: snap.subject.name, mastery, urls, onActiveUnit } as const;
  const sideClass = side.kind === 'solve' ? 'solve-full' : making ? 'sheet make' : 'sheet pick';

  return (
    <SubjectViewContext.Provider value={{ canEdit, showNotes, setShowNotes: pickNotes, voice, showSources, blankUnits, readOnly }}>
    {/* 셀로판지 판 색: 핵심어 글자(--cello-ink) · 판(--cello-film) · 판 가장자리 (tokens.css) */}
    <div className={`subject ${hasSolve ? 'has-solve' : ''} ${quizOnly ? 'quiz-only' : ''} ${phoneFlip ? 'is-phone-flip' : ''} ${conceptFace ? 'is-flipped' : ''}`}
      style={{ '--text-scale': textScale, ...(celloOn && { '--cello-ink': `var(--cello-${celloColor})`, '--cello-film': `var(--cello-${celloColor}-film)`, '--cello-edge': `var(--cello-${celloColor}-edge)` }) } as CSSProperties}>
      {rail}
      {touring && !notes && tree.length > 0 && <SubjectTour onClose={() => setTouring(false)} />}

      <div className={`subject-grid mode-${mode}`}>
        {/* 개념은 늘 그대로 둔다 — 📒 목록을 보는 동안엔 그 밑에 감춰 두어(스크롤 자리 그대로) 나가면 읽던 곳 */}
        {/* 컨닝 중엔 개념 칸의 누르기 · 끌기를 테마 놀이 대신 빛 펜이 받는다 (data-no-theme-play — ui/ThemeLive) */}
        <main ref={setConceptEl} data-tour="read" className={`col col-2 col-scroll ${veiled ? 'blurred' : ''} ${solving && solveOpenBook ? 'open-book' : ''} ${notesList ? 'under-notes' : ''}`} inert={quizOnly || (phoneFlip && !conceptFace) || notesList || paper || undefined}
          data-no-theme-play={readOnly ? '' : undefined}>
          {phoneFlip && <button type="button" className="phone-flip-back" onClick={peek?.stop ?? (() => setPhoneConcept(false))}
            aria-label={peek ? '컨닝 끝내기' : '문제로 돌아가기 (카드 뒤집기)'}>
            <RotateCw size={15} aria-hidden /> {peek ? '컨닝 끝내기' : '문제로'}
          </button>}
          {/* 가린 개념은 visibility로 감춰 읽기·Tab에서 빠지고, 이 덮개만 누를 수 있다 — 누르면 컨닝 제안 (PC) */}
          {veiled && <button type="button" className="peek-cover" onClick={() => setSuggestFor(showSuggest ? null : solvingQuiz.quiz?.id ?? null)} aria-label="개념 컨닝하기" aria-expanded={showSuggest}><span aria-hidden>🙈</span></button>}
          {showSuggest && <div className="peek-suggest" role="dialog" aria-label="컨닝할까요?">
            <PetFace voice={voice} size={36} />
            <span>10초 볼까요?</span>
            <PeekDots left={peekLeft ?? 0} className="peek-suggest-dots" />
            <button type="button" className="peek-suggest-go" disabled={!peekLeft} onClick={() => { setSuggestFor(null); setPeekNow((n) => n + 1); }}>보기</button>
          </div>}
          {tree.length === 0 ? (
            <div className="read-empty">
              <h2>아직 공부할 내용이 없어요</h2>
              {onMagic ? <>
                <p className="muted">🪄 마술봉에서 ① 원본을 넣고 ② ChatGPT ③ Gemini에 zip을 올려 ④ 결과를 넣으면 목차·설명·문제가 채워져요.</p>
                <Button variant="primary" onClick={() => onMagic(snap.subject.id)}>🪄 마술봉</Button>
              </> : <p className="muted">곧 채워져요.</p>}
            </div>
          ) : (
            <Reading {...readingProps} highlightBlockIds={shownBlockIds} activeUnitId={activeUnit?.id ?? null}
              scrollCmd={scrollCmd}
              listenHost={reading && toolsShown ? listenHost : null} listen={{ stopN: listenStop }}
              penHost={penShown ? penHost : null}
              scopeKey={snap.subject.id} scopeId={null} />
          )}
        </main>
        {lightPen && <LightPen pane={conceptEl} />}
        {celloOn && <Cello pane={conceptEl} phone={phone} color={celloColor} onColor={pickCelloColor} onExit={endCello} />}
        {/* 📒 오답노트 목록: 개념 칸 자리. 풀이를 열면 감춰 두었다가(스크롤 그대로) ×로 돌아온다 */}
        {notes && <section className={`col col-2 col-scroll notes-pane ${!notesList ? 'away' : ''}`} inert={!notesList || undefined} aria-label="오답노트">
          <Workbook snap={snap} units={notesUnits} title={scopeName(tree, notes.scopeIds.length ? notes.scopeIds : tree.map((n) => n.id), snap.subject.name)} me={me}
            books={books} pick={notes} onMake={() => { stopListen(); setSide({ kind: 'make', format: notes.formats.length === 1 ? notes.formats[0]! : null, scopeIds: notesValue }); }}
            onFormat={toggleNotesFormat} onBook={toggleNotesBook} onResult={toggleNotesResult} onSolve={solveNotes} onPickScope={openNotesPick} />
        </section>}
        {toolsShown && !settingsOpen && latest && <div className="resume-corner">
          <ResumeFloat subjectId={snap.subject.id} format={latest.f} quizId={latest.r.quizId} where={scopeName(tree, latest.r.scopeIds, snap.subject.name)}
            at={latest.at} total={latest.total} onGo={() => resumeRun(latest.f)} />
        </div>}
        {toolsShown && <div className="float-corner" role="group" aria-label={notes ? '오답노트 도구' : '개념 도구'}>
          {phone && penShown && <div className="phone-pen-slot" ref={setPenHost} />}
          {/* 📒 거르기는 목록 맨 위에 있다 — 여기엔 개념 도구만 */}
          {!notes && <>
            {reading && showNotes && <span className="study-listen-slot" ref={setListenHost} />}
            {reading && !showNotes && <button type="button" className="listen-main" disabled aria-label="듣기" title="설정에서 펫쌤을 켜면 들을 수 있어요"><Headphones size={20} aria-hidden /></button>}
            {reading && <button type="button" data-tour="cello" className={`listen-main ${cello ? 'on' : ''}`} aria-label="셀로판지"
              aria-pressed={cello} title="셀로판지" onClick={() => { if (phone) setSettingsOpen(false); setCello(!cello); }}>
              <img className="rail-img" src={cello ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" />
            </button>}
          </>}
          {!phone && viewToggle}
        </div>}
        {peekClock}
        {/* 폰에서는 개념과 풀이가 같은 칸을 써서 전환 중에도 풀이를 유지한다. */}
        {backdrop}
        {side.kind !== 'none' && <aside className={`col col-scroll col-3 ${sideClass}`} inert={conceptFace || undefined}>{sidePanel}</aside>}
        {toc}
      </div>

      {/* ⚙ 설정: PC는 왼쪽 줄 옆, 폰은 내용 칸 전체. */}
      {settingsOpen && <>
        {phone && <button type="button" className="set-float-backdrop" onClick={() => setSettingsOpen(false)} aria-label="설정 닫기" />}
        <div className="set-float">{settingsPanel}</div>
      </>}
    </div>
    </SubjectViewContext.Provider>
  );
}

/** 관리 화면의 🪄 마술봉 — 과목 화면에 들어가지 않고 그 과목의 자료를 넣고 반영한다 */
export function SubjectMagic({ subjectId, onClose, onGo }: { subjectId: Id; onClose: () => void; onGo: (nodeId: Id) => void }) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  if (!snap) return <MagicSkeleton />;
  return <div className="col-3"><MagicPanel snap={snap} onClose={onClose} onGo={onGo} /></div>;
}

/** 🪄 마술봉 v2 — 과목 주인이 원본 → 가공(ChatGPT) → 생성(Gemini) → 반영까지 (앱 셸이 #/make?subject=로 연다) */
export { MakePage } from './make/MakePage';
