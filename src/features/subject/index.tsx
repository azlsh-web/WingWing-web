/**
 * 과목 화면 — 맨 윗줄 없이 버튼은 한곳에 (설계 지도 F0 · F2 · F11, 사용자 2026-11-27).
 * PC는 왼쪽 한 줄(⌂ · ☰ │ 🎧 · 빈칸 · OX · 3지 · 5지 │ 📒 … ⚙), 폰은 아래 막대(☰ │ 같은 순서 │ 📒)이고 ⌂ · ⚙는 ☰ 판 맨 위 줄 — Rail.tsx.
 * 개념은 늘 과목 전체를 넓게 펼친다. ☰ 목차는 그 자리로 옮겨 갈 뿐 범위를 고르지 않는다(누르면 판이 닫힘).
 * OX · 3지 · 5지 = 그 유형 문제 고르기가 왼쪽 줄 옆에 뜬다(quiz/QuizPick — 예전 ⚔️ 단계 화면에서 유형만 뺌). 풀기 · 내 문제 만들기 · 📒 오답노트는 개념과 반반(폰은 위아래).
 * 풀이(F5 · F6): 클로즈북은 개념을 가리고 컨닝(펫쌤 · PC는 가린 개념도)할 때만 그 항목, 오픈북은 문제마다 그 항목으로 저절로.
 * 나가기(F7): × · 끝 화면 [개념으로] · 왼쪽 줄 다른 버튼 = 묻지 않고 바로, 패널을 열기 전에 읽던 자리로. 풀던 자리는 ▶ 이어서로 남는다.
 * 🪄 마술봉은 관리 화면에 — 여기는 공부만. ❔ 사용법은 ⚙ 안에.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Home } from 'lucide-react';
import type { SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, formatProgress, progressShare, quizBlockIds, unitsInScope } from '../../core';
import { useAssetUrls, useData, useSubjectSnapshot } from '../../data/DataProvider';
import { isPetVoice, type Id, type PetVoice, type Quiz, type TreeNode } from '../../types/schema';
import { Button } from '../../ui';
import { Workbook } from './quiz/Workbook';
import { MyQuizMaker } from './quiz/MyQuizMaker';
import { PeekDots, QuizPanel, type Peek } from './quiz/QuizPanel';
import { QuizPick, type PickReady } from './quiz/QuizPick';
import { buildQuizBooks } from './quiz/books';
import { loadPick, savePick, type PickMemory } from './quiz/pickMemory';
import { loadResume, saveResume, type QuizResume } from './quiz/resume';
import { unitsWithContent } from './notes/content';
import { Reading } from './notes/Reading';
import { Toc } from './notes/Toc';
import { PetFace } from './notes/Pet';
import { MagicPanel } from './magic/MagicPanel';
import { SUBJECT_TOUR_KEY, SubjectTour } from './Tour';
import { tourSeen } from '../../ui/Tour';
import { useUploads } from './magic/uploads';
import { SubjectViewContext, loadBlankMode, saveBlankMode, loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveShowNotes, saveShowSources, saveTextScale, saveVoice } from './notes/view';
import { SettingsButton, SettingsPanel } from './notes/PetMenu';
import { getBgm, setBgm, setSoundSet } from './sound/audio';
import { Rail } from './Rail';
import { RAIL_FORMATS, type RailFormat } from './railFormat';
import './subject.css';
import './phone.css';

/** 한 번 풀기: 문제 패널에서 고른 값 (+ ▶ 이어서면 지난 순서 · 풀던 문제) */
type Run = PickReady & { format: RailFormat; resume?: { order: Id[]; quizId: Id } };
/** 개념 옆 칸: 없음(개념이 넓게) / 문제 패널(떠 있는 판) / 내 문제 만들기 · 풀기(개념과 반반) */
type Side = { kind: 'none' } | { kind: 'pick'; format: RailFormat } | { kind: 'make'; format: RailFormat } | { kind: 'solve'; run: Run; visit: number };
const NONE: Side = { kind: 'none' };
const formatOf = (s: Side): RailFormat | null => (s.kind === 'solve' ? s.run.format : s.kind === 'none' ? null : s.format);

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
  // 빈칸: 왼쪽 줄 버튼 하나로 켜고 끈다 (옮겨 다녀도 그대로)
  const [blankMode, setBlankMode] = useState(loadBlankMode);
  const toggleBlank = () => { saveBlankMode(!blankMode); setBlankMode(!blankMode); };
  const pickSources = (on: boolean) => { saveShowSources(on); setShowSources(on); onPrefs?.({ showSources: on }); };
  const { data: snap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const urls = useAssetUrls(target.subjectId);
  // 관리 화면 🪄에서 넣은 파일 처리가 아직 돌고 있으면 1열 아래에 진행 상황을 보여 준다
  const uploads = useUploads(target.subjectId).filter((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'saving');
  const [tab, setTab] = useState<'study' | 'notes'>(target.view ?? (target.quiz ? 'notes' : 'study'));
  // 개념은 늘 과목 전체. 들어오면 골라 온 곳(없으면 마지막으로 읽던 단원)으로 스크롤한다
  const [focusUnitId, setFocusUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  const [focusKey, setFocusKey] = useState(0); // ☰에서 같은 곳을 또 눌러도 다시 그 자리로
  // 📒 오답노트의 범위 = 열 때 보던 장 (골라 온 곳이 있으면 그곳)
  const [notesScopeId, setNotesScopeId] = useState<Id | null>(target.nodeId ?? null);
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  // ⚙ 설정은 문제 칸을 차지하지 않고 떠 있다 — 문제를 풀다가도 나가지 않고 바로 연다
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 홈의 문제 바로가기(challenge)는 OX 패널부터
  const [side, setSide] = useState<Side>(target.challenge ? { kind: 'pick', format: 'ox' } : NONE);
  const [notePick, setNotePick] = useState<Id | null>(null); // 📒 문제집에서 고른 문제
  // 문제 패널에서 고른 값 · ▶ 이어서 — 유형마다, 이 브라우저에 (계정 저장은 6단계)
  const [picks, setPicks] = useState(() => byFormat((f) => loadPick(target.subjectId, f)));
  const [resumes, setResumes] = useState(() => byFormat((f) => loadResume(target.subjectId, f)));
  const port = useData();
  const [me, setMe] = useState<Id | null>(null);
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
  // 떠 있는 판(☰ 목차 · 문제 패널)도 Esc로 닫는다 — 판 안의 팝업(dialog)이 열려 있으면 그 팝업만 닫히게 둔다
  const picking = side.kind === 'pick';
  useEffect(() => {
    if (!tocOpen && !picking) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setTocOpen(false);
      setSide((cur) => (cur.kind === 'pick' ? NONE : cur));
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [tocOpen, picking]);
  // ☰ 판을 열면 지금 보는 단원 줄에 초점 — 키보드로 바로 옮겨 간다
  useEffect(() => {
    if (!tocOpen) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>('.col-1.toc-open .toc-row.on .toc-label, .col-1.toc-open .toc-all')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [tocOpen]);
  // 풀이 중 지금 문제 · 채점됐나 · 끝났나. 클로즈북은 개념을 가리고, 컨닝할 때만 그 항목을 비춘다
  const [solvingQuiz, setSolvingQuiz] = useState<{ quiz?: Quiz; graded: boolean }>({ graded: false });
  const [solveEnded, setSolveEnded] = useState(false);
  const [peek, setPeek] = useState<Peek | undefined>();
  // PC: 가린 개념을 누르면 그 자리에 컨닝 제안(남은 횟수 점 + [보기]) — 문제마다. [보기]는 풀이 판에 컨닝 시작을 알린다(peekNow)
  const [suggestFor, setSuggestFor] = useState<Id | null>(null);
  const [peekLeft, setPeekLeft] = useState<number | null>(null);
  const [peekNow, setPeekNow] = useState(0);
  const onCurrentQuiz = useCallback((quiz: Quiz | undefined, graded: boolean) => setSolvingQuiz({ quiz, graded }), []);
  // 🔍 관련 개념 보기: 비추는 항목을 누른 선지의 개념으로 바꾼다(n = 같은 것을 다시 눌러도 다시 그 자리로)
  const [lookState, setLook] = useState<{ quizId: Id; blockId: Id; n: number } | null>(null);
  const lookQuizId = solvingQuiz.quiz?.id;
  const onLook = (blockId: Id) => {
    if (lookQuizId) setLook((l) => ({ quizId: lookQuizId, blockId, n: (l?.n ?? 0) + 1 }));
  };
  // 다음 문제로 넘어가거나 풀이를 닫으면 비춘 선지는 없는 것으로 본다
  const look = lookState && lookState.quizId === lookQuizId ? lookState : null;

  // 나가면 문제 패널을 열기 전에 읽던 자리로 (사용자 2026-11-27, F7). 반반이 되기 직전에 개념 칸의 스크롤을 적어 두었다가
  // 반반이 풀리면(나가기 · 끝 화면 [개념으로] · 왼쪽 줄 다른 버튼) 그대로 되돌린다. ☰로 다른 곳에 가면 버린다
  const readingSpot = useRef<number | null>(null);
  const split = side.kind === 'solve' || side.kind === 'make';
  const rememberSpot = () => { if (!split && tab === 'study') readingSpot.current = conceptPane()?.scrollTop ?? null; };
  const wasSplit = useRef(split);
  useEffect(() => {
    const top = readingSpot.current;
    if (wasSplit.current && !split && top !== null) {
      readingSpot.current = null;
      requestAnimationFrame(() => { const pane = conceptPane(); if (pane) pane.scrollTop = top; });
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

  const tree = useMemo(() => (snap ? buildTree(snap.nodes) : []), [snap]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const books = useMemo(() => buildQuizBooks(snap?.quizzes ?? [], snap?.authors), [snap?.quizzes, snap?.authors]);
  const [listenHost, setListenHost] = useState<HTMLElement | null>(null);
  // 처음 들어오면 한 번 사용법 안내 (내용이 있는 과목에서만)
  const [touring, setTouring] = useState(() => !tourSeen(SUBJECT_TOUR_KEY));
  const onActiveUnit = useCallback((id: Id) => { setActiveUnitId(id); saveLastUnit(target.subjectId, id); }, [target.subjectId]);
  // 접속 상태: 관리 화면에 "지금 ○○ · 단원 · 개념/문제 보는 중"
  const presenceUnit = activeUnitId && snap ? snap.nodes.find((n) => n.id === activeUnitId)?.label : undefined;
  const presenceView = tab === 'notes' ? '오답노트' : side.kind === 'solve' ? '문제 풀기' : '개념';
  useEffect(() => {
    if (snap) port.reportPresence({ subjectId: snap.subject.id, subjectName: snap.subject.name, nodeLabel: presenceUnit, view: presenceView });
  }, [port, snap, presenceUnit, presenceView]);

  if (isError) return <div className="subject-msg">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>;
  if (!snap) return <div className="subject-msg muted" role="status">불러오는 중…</div>;
  // 고치기·🪄는 이 과목 주인만 — 남이 공개한 과목은 개발자 모드여도 읽기만 (서버도 404)
  const canEdit = editMode && (!userId || snap.subject.ownerId === userId);
  const onMagic = canEdit ? onMagicProp : undefined;

  // 이 과목에 설명이 있는 쌤 (⚙에서 "아직 없어요" 표시). 고른 쌤 설명이 없는 자리는 목소리 없는 설명으로 채운다
  const voicesHere = new Set(snap.blocks.map((b) => b.note?.voice).filter(isPetVoice));
  // 개념은 풀이 중에도 과목 전체 — 오픈북은 스크롤로 다른 곳을 봐도 되고, 나가면 그 자리 그대로 읽던 곳으로 돌아간다
  const readUnits = unitsWithContent(unitsInScope(tree), snap.blocks, snap.revisions, voice);
  const activeUnit = (activeUnitId && findNode(tree, activeUnitId)) || readUnits[0]?.node || null;
  // 지금 보던 장 — 문제 패널 범위의 처음 값 (설계 지도 F3)
  const viewChapterId = activeUnit ? ancestorsOf(snap.nodes, activeUnit.id)[0]?.id ?? activeUnit.id : null;

  const exam = currentExam(snap.exams);
  // 풀이 방식의 처음 값은 다가오는 시험 설정을 따른다. 미정·시험 없음은 클로즈북처럼
  const examOpenBook = exam?.examType === 'open-book';

  // 문제 패널의 지금 값: 기억한 값(그사이 지워진 곳은 빼고), 없거나 범위가 비면 범위 = 지금 보던 장
  const nodeIds = new Set(snap.nodes.map((n) => n.id));
  const pickValue = (f: RailFormat): PickMemory => {
    const m = picks[f];
    const scopeIds = m?.scopeIds.filter((id) => nodeIds.has(id)) ?? [];
    return { ...m, scopeIds: scopeIds.length ? scopeIds : viewChapterId ? [viewChapterId] : tree.map((n) => n.id) };
  };
  const changePick = (f: RailFormat, m: PickMemory) => { savePick(snap.subject.id, f, m); setPicks((p) => ({ ...p, [f]: m })); };
  const unitSet = (ids: Id[]) => new Set(unitsInScope(tree, ids).map((u) => u.id));
  // 진행 점: 그 유형 패널의 범위에서 풀어 본 문제 / 전체 (문제집 상관없이, retired 뺌)
  const progress = byFormat((f) => {
    const p = formatProgress(snap.quizzes, snap.attempts, f, unitSet(pickValue(f).scopeIds));
    return { ...p, share: progressShare(p) };
  });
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

  // ☰ 목차: 그 자리로 옮겨 가고 판을 닫는다(범위는 그대로 과목 전체). 풀던 중이면 풀이를 끝내고(이어서로 남음), 📒를 보던 중이면 개념으로
  function jump(id: Id | null) {
    setTocOpen(false);
    readingSpot.current = null;
    if (side.kind !== 'none') setSide(NONE);
    if (tab === 'notes') { setTab('study'); setNotePick(null); }
    setFocusUnitId(id);
    setFocusKey((n) => n + 1);
  }
  // 풀이 · 만들기를 묻지 않고 바로 닫는다 — 반반이 풀리면 읽던 자리로 (위 readingSpot)
  const leave = () => { setSide(NONE); setPeek(undefined); setSuggestFor(null); };
  const startRun = (run: Run) => {
    rememberSpot();
    setSolveEnded(false); setPeek(undefined); setSuggestFor(null);
    setSide({ kind: 'solve', run, visit: Date.now() });
  };
  const saveRunResume = (run: Run, order: Id[], quizId: Id | null) => {
    // 다 풀면 이어 갈 것이 없다
    const next: QuizResume | null = quizId ? { format: run.format, scopeIds: run.scopeIds, book: run.book, bucket: run.bucket, openBook: run.openBook, order, quizId } : null;
    saveResume(snap.subject.id, run.format, next);
    setResumes((r) => ({ ...r, [run.format]: next }));
  };
  // 📒 오답노트에서 푼 문제의 [개념으로] — 그 문제 단원으로 (오답노트 개편은 3단계)
  const goConceptFromNotes = () => { setTab('study'); setSide(NONE); setNotePick(null); setPeek(undefined); setFocusUnitId(solvingQuiz.quiz?.nodeId ?? focusUnitId); };

  const solving = tab === 'study' && side.kind === 'solve';
  const making = side.kind === 'make';
  // 풀기 · 내 문제 만들기 · 📒 오답노트는 개념과 반반, 아니면 개념이 넓게. PC 끝 화면은 가운데 한 칸 (F5 끝)
  const mode = solving && solveEnded && !phone ? 'quiz-end' : tab === 'notes' || solving || making ? 'quiz-open' : 'read';
  // 오픈북이면 개념을 보며 푼다. 클로즈북은 개념을 가리고, 컨닝할 때만 그 항목을 비춘다. 정답이 나오면 다시 보여 준다(그 항목 비춤)
  const solveOpenBook = solving && side.kind === 'solve' ? side.run.openBook : examOpenBook;
  // 풀이를 닫은 바로 그 그림에선 아직 지난 문제가 남아 있다 — 풀이 중(solving)일 때만 가리고 비춘다 (가린 채면 되돌린 스크롤이 0으로 잘린다)
  const veiled = solving && !solveOpenBook && !!solvingQuiz.quiz && !solvingQuiz.graded && !peek;
  const questionBlockIds = solvingQuiz.quiz ? quizBlockIds(solvingQuiz.quiz, snap.blocks) : [];
  // 강조는 한 번에 하나: 처음엔 문제가 묻는 항목, 🔍를 누르면 그 선지 항목으로 바뀐다. 컨닝 중엔 그 문제 항목만(나머지는 흐림)
  const lookedBlockIds = look ? [look.blockId] : questionBlockIds;
  const shownBlockIds = peek ? quizBlockIds(peek.quiz, snap.blocks) : solving && solvingQuiz.quiz && (solveOpenBook || solvingQuiz.graded) ? lookedBlockIds : undefined;
  const highlightNonce = `${solvingQuiz.quiz?.id ?? ''}:${look?.n ?? 0}:${peek?.until ?? ''}`;
  // 폰 풀이는 위(개념) · 아래(문제) 반반. 개념을 가린 동안(클로즈북 · 안 푼 문제)과 끝 화면은 문제만 (F5 폰 줄)
  const hasSolve = phone && (solving || (tab === 'notes' && !!notePick));
  const quizOnly = hasSolve && (tab === 'notes' ? !peek && !look : solveEnded || !solvingQuiz.quiz || veiled);

  // 목차 판과 문제 패널은 한 번에 하나만. 바깥(덮개)을 누르면 둘 다 닫힌다
  const sheetOpen = tab === 'study' && picking;
  const backdropCloses = tocOpen || sheetOpen;
  const closeSheet = () => { if (sheetOpen) setSide(NONE); };
  const closeAll = () => { setTocOpen(false); closeSheet(); };

  const help = () => { setSettingsOpen(false); leave(); setTab('study'); setTouring(true); };
  const settingsPanel = (
    <SettingsPanel onTheme={(t) => onPrefs?.({ theme: t })} petOn={showNotes} onPetOn={pickNotes} voice={voice} voicesHere={voicesHere} onVoice={pickVoice} showSources={showSources} onSources={pickSources}
      textScale={textScale} onTextScale={pickScale} onHelp={help} onClose={() => setSettingsOpen(false)} account={account} />
  );

  const sidePanel = (() => {
    if (side.kind === 'make') {
      const ids = pickValue(side.format).scopeIds;
      return <MyQuizMaker key={ids.join()} snap={snap} units={unitsInScope(tree, ids)} scopeTitle={scopeName(tree, ids, snap.subject.name)} format={side.format}
        onClose={() => setSide({ kind: 'pick', format: side.format })} />;
    }
    if (side.kind === 'pick') {
      const f = side.format;
      const res = resumeInfo(f);
      const value = pickValue(f);
      return <QuizPick key={f} snap={snap} tree={tree} format={f} me={me} books={books} value={value} scopeTitle={scopeName(tree, value.scopeIds, snap.subject.name)} onChange={(m) => changePick(f, m)} bookDefault={examOpenBook}
        resume={res ? { where: scopeName(tree, res.r.scopeIds, snap.subject.name), label: res.label, at: res.at, total: res.total, openBook: res.r.openBook } : undefined}
        onResume={(openBook) => { if (res) startRun({ format: f, scopeIds: res.r.scopeIds, book: res.r.book, bucket: res.r.bucket, openBook, resume: { order: res.r.order, quizId: res.r.quizId } }); }}
        onStart={(ready) => startRun({ ...ready, format: f })}
        onMake={() => { rememberSpot(); setSide({ kind: 'make', format: f }); }} />;
    }
    if (side.kind === 'solve') {
      const run = side.run;
      return <QuizPanel key={side.visit} snap={snap} unitIds={unitSet(run.scopeIds)} format={run.format} inSet={(q) => books.byQuiz.get(q.id) === run.book} initialFilter={run.bucket}
        onCurrent={onCurrentQuiz} onEnded={setSolveEnded} onPeek={setPeek} onPeekLeft={setPeekLeft} peekNow={peekNow} onLook={onLook}
        onConcept={leave} onClose={leave} openBook={run.openBook} resume={run.resume} urls={urls}
        onProgress={(order, quizId) => saveRunResume(run, order, quizId)} />;
    }
    return null;
  })();

  // 왼쪽 줄(폰은 아래 막대) 버튼 — 풀던 중이어도 묻지 않고 바로 그 버튼의 일을 한다(풀던 자리는 이어서로 남음). 떠 있던 ⚙ 설정은 닫힌다
  const openFormat = (f: RailFormat) => {
    setTocOpen(false); setNotePick(null); setTab('study'); setPeek(undefined); setSuggestFor(null);
    // 같은 유형 패널이 이미 떠 있으면 닫는다 (버튼을 다시 누름)
    setSide(side.kind === 'pick' && side.format === f ? NONE : { kind: 'pick', format: f });
  };
  const toggleNotes = () => {
    setTocOpen(false); leave(); readingSpot.current = null;
    if (tab !== 'notes') setNotesScopeId(viewChapterId);
    setTab(tab === 'notes' ? 'study' : 'notes');
  };
  const withoutSettings = (go: () => void) => () => { setSettingsOpen(false); go(); };
  const settingsButton = <SettingsButton className="rail-btn" open={settingsOpen} onToggle={() => { setTocOpen(false); setSettingsOpen(!settingsOpen); }} />;
  const rail = (
    <Rail phone={phone} tocOpen={tocOpen} blank={blankMode} notes={tab === 'notes'} quizReady={tree.length > 0}
      format={tab === 'study' ? formatOf(side) : null} progress={progress}
      onHome={onHome}
      // 폰은 ⚙가 ☰ 판 안이라, 설정을 보다가 ☰를 누르면 ⚙를 눌렀던 목차 판으로 돌아간다
      onToc={withoutSettings(() => { if (!tocOpen) { closeSheet(); leave(); } setTocOpen(!tocOpen); })}
      onBlank={withoutSettings(() => { leave(); toggleBlank(); })}
      onFormat={(f) => { setSettingsOpen(false); openFormat(f); }}
      onNotes={() => { setSettingsOpen(false); toggleNotes(); }}
      listenSlot={setListenHost}
      settings={settingsButton} />
  );

  // 내용 칸에서 위에 보일 것이 뒤에 오도록 DOM 순서로 정한다(z-index 대신): 본문 → 덮개 → 문제 칸 → 목차 판
  const backdrop = backdropCloses && <button type="button" className="toc-backdrop" onClick={closeAll} aria-label={tocOpen ? '목차 닫기' : '닫기'} />;
  const toc = tocOpen && (
    <aside className="col col-1 col-scroll toc-open">
      <Toc
        title={snap.subject.name}
        subjectId={snap.subject.id}
        tree={tree}
        mastery={mastery}
        selectedId={null}
        openIds={NO_IDS}
        viewingId={tab === 'study' && tree.length > 0 ? activeUnit?.id ?? null : null}
        onSelect={jump}
        // 폰: 맨 위 줄 왼쪽 ⌂ · 오른쪽 ⚙ (PC는 왼쪽 줄에 있다)
        lead={phone ? <button type="button" className="rail-btn" onClick={onHome} aria-label="홈으로" title="홈으로"><Home size={20} aria-hidden /></button> : undefined}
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
  const readingProps = { snap, units: readUnits, title: snap.subject.name, mastery, urls, onActiveUnit, highlightNonce } as const;

  return (
    <SubjectViewContext.Provider value={{ canEdit, showNotes, setShowNotes: pickNotes, voice, showSources, blank: blankMode && !solvingQuiz.quiz && !peek }}>
    <div className={`subject ${hasSolve ? 'has-solve' : ''} ${quizOnly ? 'quiz-only' : ''}`} style={{ '--text-scale': textScale } as CSSProperties}>
      {!phone && rail}
      {touring && tab === 'study' && tree.length > 0 && <SubjectTour onClose={() => setTouring(false)} />}

      <div className={`subject-grid mode-${mode}`}>
        {tab === 'notes' ? (
          <>
            <main className="col col-2 col-scroll" inert={(quizOnly) || undefined}>
              {peek ? <Reading {...readingProps} activeUnitId={peek.quiz.nodeId} focusUnitId={peek.quiz.nodeId} listenHost={null} highlightBlockIds={quizBlockIds(peek.quiz, snap.blocks)} veilOthers />
                // 📒 오답노트에서 🔍를 누르면 문제 목록 대신 그 개념(누른 항목 비춤)
                : look && solvingQuiz.quiz ? <Reading {...readingProps} activeUnitId={solvingQuiz.quiz.nodeId} focusUnitId={solvingQuiz.quiz.nodeId} listenHost={null} highlightBlockIds={lookedBlockIds} /> : <Workbook snap={snap} units={unitsInScope(tree, notesScopeId ? [notesScopeId] : undefined)} title={`📒 ${(notesScopeId && findNode(tree, notesScopeId)?.label) || snap.subject.name} 문제집`}
                picked={notePick} onPick={(q) => setNotePick(q.id)} />}
            </main>
            {peekClock}
            {backdrop}
            <aside className={`col col-scroll col-3 ${notePick ? 'solve-full' : 'sheet-idle'}`}>
              {notePick
                ? <QuizPanel key={notePick} snap={snap} unitIds={notesScopeId ? unitSet([notesScopeId]) : undefined} initialFilter="all" onlyIds={[notePick]}
                    onClose={() => setNotePick(null)} onConcept={goConceptFromNotes} onCurrent={onCurrentQuiz} onPeek={setPeek} onLook={onLook} openBook={examOpenBook} urls={urls} />
                : <p className="muted wb-hint">왼쪽에서 문제를 누르면 여기서 풀어요.</p>}
            </aside>
          </>
        ) : (
          <>
            {/* 풀이 패널은 항상 같은 자리에 두어 선택 기록과 연습장을 유지한다. */}
            <main data-tour="read" className={`col col-2 col-scroll ${veiled ? 'blurred' : ''} ${solving && solveOpenBook ? 'open-book' : ''}`} inert={quizOnly || undefined}>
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
                // scopeKey: ☰로 옮겨 가면 듣기 · 쓰던 새 포스트잇 칸을 멈춘다 (예전에 목차로 범위를 바꿀 때처럼)
                // 풀이 중엔 그 문제 단원으로 가고(채점되면 한 번 더), 비추는 항목이 있으면 그 항목 가운데로
                <Reading {...readingProps} highlightBlockIds={shownBlockIds} veilOthers={!!peek} activeUnitId={activeUnit?.id ?? null}
                  focusUnitId={solving && solvingQuiz.quiz ? solvingQuiz.quiz.nodeId : focusUnitId}
                  focusKey={solving && solvingQuiz.quiz ? `q-${solvingQuiz.quiz.id}-${solvingQuiz.graded}` : focusKey}
                  listenHost={tab === 'study' ? listenHost : null} scopeKey={`at-${focusKey}`} scopeId={null} />
              )}
            </main>
            {peekClock}
            {/* 문제 패널은 떠 있는 판(폰은 내용 칸 전체), 만들기 · 풀기는 개념 옆 반반(폰은 위아래) */}
            {backdrop}
            {side.kind !== 'none' && <aside className={`col col-scroll col-3 ${side.kind === 'solve' ? 'solve-full' : making ? 'sheet make' : 'sheet pick'}`}>{sidePanel}</aside>}
          </>
        )}
        {toc}
      </div>
      {phone && rail}

      {/* ⚙ 설정: PC는 왼쪽 줄 맨 아래 ⚙ 옆에 떠 있고, 폰은 내용 칸 전체. 바깥을 누르면(폰은 막대 버튼을 누르면) 닫힌다 */}
      {settingsOpen && <>
        <button type="button" className="set-float-backdrop" onClick={() => setSettingsOpen(false)} aria-label="설정 닫기" />
        <div className="set-float">{settingsPanel}</div>
      </>}
    </div>
    </SubjectViewContext.Provider>
  );
}

/** 관리 화면의 🪄 마술봉 — 과목 화면에 들어가지 않고 그 과목의 자료를 넣고 반영한다 */
export function SubjectMagic({ subjectId, onClose, onGo }: { subjectId: Id; onClose: () => void; onGo: (nodeId: Id) => void }) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  if (!snap) return <p className="muted" role="status">불러오는 중…</p>;
  return <div className="col-3"><MagicPanel snap={snap} onClose={onClose} onGo={onGo} /></div>;
}

/** 🪄 마술봉 v2 — 과목 주인이 원본 → 가공(ChatGPT) → 생성(Gemini) → 반영까지 (앱 셸이 #/make?subject=로 연다) */
export { MakePage } from './make/MakePage';
export { HomeSettings } from './notes/PetMenu';
