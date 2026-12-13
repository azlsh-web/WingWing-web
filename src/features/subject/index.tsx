/** 과목 화면: 탐색과 설정은 왼쪽 줄, 공부 도구는 현재 보기의 오른쪽 아래에 둔다. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Headphones, ListFilter, StickyNote, X } from 'lucide-react';
import type { QuizFilter, SubjectScreenProps } from '../../app/contracts';
import { FEATURES } from '../../app/features';
import { ancestorsOf, buildTree, computeMastery, currentExam, editedIds, findNode, examScopeTree, unitsInScope, withExamQuizzes, withTextEdits } from '../../core';
import { useAssetUrls, useData, useSubjectSnapshot, useTextEdits } from '../../data/DataProvider';
import { isPetVoice, type Id, type PetVoice, type QuizFormat, type TreeNode } from '../../types/schema';
import { Button, MathContext, TreeCheck } from '../../ui';
import { FocusSkeleton, SubjectSkeleton } from './SubjectSkeleton';
import { useBodyFlag, useTypingFlag } from './screenFlags';
import { Workbook } from './quiz/Workbook';
import { WorkbookFilter } from './quiz/WorkbookFilter';
import { firstWorkbookQuiz, revealInPick, WORKBOOK_FORMATS, WORKBOOK_RESULTS, workbookViewOf, type WorkbookPick, type WorkbookResult } from './quiz/workbookOrder';
import { MyQuizMaker } from './quiz/MyQuizMaker';
import { buildQuizBooks } from './quiz/books';
import { unitsWithContent } from './notes/content';
import { quizMarkKey } from './notes/pen';
import { Reading, type ScrollCommand } from './notes/Reading';
import { allowScroll } from './notes/scrollKeeper';
import { Toc } from './notes/Toc';
import { SUBJECT_TOUR_KEY, SubjectTour } from './Tour';
import { tourSeen } from '../../ui/Tour';
import { useUploads } from './magic/uploads';
import { SubjectViewContext, loadQuizView, loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveQuizView, saveShowNotes, saveShowSources, saveTextScale, saveVoice, type QuizView } from './notes/view';
import { SettingsPanel } from './notes/PetMenu';
import { setSoundSet, useStudySound } from './sound/audio';
import { FocusRailButton, Rail } from './Rail';
import { SettingsButton } from './ShellRail';
import { IrisCurtain } from './focus/IrisCurtain';
import { useIrisTransition } from './focus/useIrisTransition';
import { hasGame } from './focus/game';
import { withBiologyExamContent } from './biologyExam';
import { SubjectHome } from './SubjectHome';
import { Cello } from './cello/Cello';
import { loadCelloColor, saveCelloColor, type CelloColor } from './cello/celloFilm';
import './subject.css';
import './phone.css';

// 집중모드 청크를 단일 프로미스·모듈 캐시로 공유해 미리 불러오기(idle·호버)와 진입 전환 시 Suspense 지연 없이 곧바로 그린다
type FocusModeModule = typeof import('./focus/FocusMode');
let focusModeModule: FocusModeModule | null = null;
let focusModeModulePromise: Promise<FocusModeModule> | null = null;
const preloadFocusMode = (): Promise<FocusModeModule> => {
  if (focusModeModule) return Promise.resolve(focusModeModule);
  if (!focusModeModulePromise) {
    focusModeModulePromise = import('./focus/FocusMode')
      .then((mod) => {
        focusModeModule = mod;
        return mod;
      })
      .catch((err) => {
        focusModeModulePromise = null;
        throw err;
      });
  }
  return focusModeModulePromise;
};
const LazyFocusMode = lazy(preloadFocusMode);

/** 개념 옆 칸: 없음 / 내 문제 만들기(문제집 줄의 ＋). 문제는 문제집 카드에서 바로 푼다 */
type Side = { kind: 'none' } | { kind: 'make'; format: QuizFormat | null; scopeIds: Id[] };
const NONE: Side = { kind: 'none' };
type RailPanel = 'toc' | 'filter' | 'settings' | null;
/** 홈 바로가기의 묶음 → 📒 상태 (auto · all은 전체) */
const NOTE_FROM_TARGET: Record<QuizFilter, readonly WorkbookResult[] | null> = {
  auto: null, unsolved: ['unsolved'], wrong: ['wrong'], bookmarked: ['bookmarked'], all: null,
};
/** 📒 필터 처음 값: 문제집 전체(id는 불러온 뒤 fillBooks로 채움) · 유형 전체 · 상태 전체.
    과목에 들어올 때마다 이 값으로 시작한다 — 사람도 기억 못 할 지난번 필터를 남겨 두지 않는다 (사용자 2026-12-12) */
const ALL_PICK: WorkbookPick = { books: [], formats: [...WORKBOOK_FORMATS], results: [...WORKBOOK_RESULTS] };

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
/** 범위 이름: 과목 전체면 과목 이름, 여러 곳이면 "첫 곳 외 n곳" */
function scopeName(tree: TreeNode[], ids: Id[], subjectName: string) {
  const first = ids[0] ? findNode(tree, ids[0])?.label : undefined;
  if (!first || tree.every((n) => ids.includes(n.id))) return subjectName;
  return ids.length > 1 ? `${first} 외 ${ids.length - 1}곳` : first;
}
/** 개념 칸 (스크롤되는 2열) */
const conceptPane = () => document.querySelector<HTMLElement>('.subject-grid > main.col-2');

export function SubjectScreen({ target, onHome, canEdit: editMode = true, userId, onMagic: onMagicProp, renderManage, prefs, onPrefs, account }: SubjectScreenProps) {
  // 🐾 펫쌤 켜기(⚙️) = 설명 보이기 + 🎧 듣기. 처음에는 고른 쌤(기본 딱쌤)의 설명과 필기를 함께 본다
  // 설정은 계정에 저장(onPrefs) — 어느 기기로 들어와도 같다. 계정 값이 없으면 이 브라우저에 기억한 값
  const [noteChoice, setShowNotes] = useState(() => prefs?.showNotes ?? loadShowNotes());
  const [voice, setVoice] = useState<PetVoice>(() => (isPetVoice(prefs?.voice) ? prefs.voice : loadVoice()));
  const pickNotes = useCallback((on: boolean) => { saveShowNotes(on); setShowNotes(on); onPrefs?.({ showNotes: on }); }, [onPrefs]);
  const pickVoice = (v: typeof voice) => { saveVoice(v); setVoice(v); onPrefs?.({ voice: v }); };
  // 고른 적이 없으면 펫쌤·출처 모두 펼친다. 새 설명은 배포하면 바로 모두에게 보인다(따로 받는 단계 없음, 사용자 2026-12-09)
  const [sourceChoice, setShowSources] = useState(() => prefs?.showSources ?? loadShowSources());
  const showNotes = noteChoice ?? true;
  const showSources = sourceChoice ?? true;
  // 글씨 크기: 기기마다 (폰은 크게, 노트북은 보통처럼)
  const [textScale, setTextScale] = useState(loadTextScale);
  const pickScale = (v: number) => { saveTextScale(v); setTextScale(v); };
  // 문제 풀기 모양: 기기마다. 기본은 지금 목록 그대로, 고르면 한 문제씩 (사용자 2026-12-13)
  const [quizView, setQuizView] = useState<QuizView>(loadQuizView);
  const pickQuizView = (v: QuizView) => { saveQuizView(v); setQuizView(v); };
  // 🎮 탐험 맵: 개념 · 문제집과 따로 — 켜면 화면 전체를 덮고, 끄면 보던 화면 그대로 (사용자 2026-12-03)
  const [focus, setFocus] = useState(false);
  const { phase: gameIris, origin: gameIrisOrigin, runTransition: runGameIris } = useIrisTransition();
  const focusReadyResolveRef = useRef<(() => void) | null>(null);
  const handleFocusReady = useCallback(() => {
    const resolve = focusReadyResolveRef.current;
    focusReadyResolveRef.current = null;
    resolve?.();
  }, []);
  useEffect(() => () => {
    focusReadyResolveRef.current?.();
    focusReadyResolveRef.current = null;
  }, []);
  const exitFocus = useCallback(() => {
    focusReadyResolveRef.current?.();
    focusReadyResolveRef.current = null;
    runGameIris(() => setFocus(false), { ignoreWhileBusy: true });
  }, [runGameIris]);
  const [cello, setCello] = useState(false);
  const [celloColor, setCelloColor] = useState(() => loadCelloColor(target.subjectId));
  const endCello = () => setCello(false);
  const pickCelloColor = (color: CelloColor) => { saveCelloColor(target.subjectId, color); setCelloColor(color); };
  const pickSources = (on: boolean) => { saveShowSources(on); setShowSources(on); onPrefs?.({ showSources: on }); };
  const { data: officialSnap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  // ✏️는 누구 과목이든 내 화면 글만 고친다 — 그 글을 공식 위에 덮어 본다 (2026-12-02, 주인도 같다)
  const { edits, save: saveEdit, revert: revertEdit } = useTextEdits(target.subjectId);
  const { nodes: officialNodes, blocks: officialBlocks, revisions: officialRevisions, quizzes: officialQuizzes } = officialSnap ?? {};
  const biologyCourse = Boolean(officialSnap && hasGame(officialSnap.subject.name));
  const biologyContent = useMemo(() => biologyCourse && officialNodes && officialBlocks && officialRevisions && officialQuizzes
    ? withBiologyExamContent({ nodes: officialNodes, blocks: officialBlocks, revisions: officialRevisions, quizzes: officialQuizzes })
    : undefined, [biologyCourse, officialNodes, officialBlocks, officialRevisions, officialQuizzes]);
  const rawSnap = useMemo(() => officialSnap && withTextEdits(
    biologyContent ? { ...officialSnap, ...biologyContent } : officialSnap, edits,
  ), [officialSnap, biologyContent, edits]);
  const mine = useMemo(() => ({
    edited: editedIds(edits), save: saveEdit, revert: revertEdit,
    officialText: (id: string) => officialSnap?.revisions[id]?.markdown ?? officialSnap?.nodes.find((n) => n.id === id)?.label ?? '',
  }), [edits, saveEdit, revertEdit, officialSnap]);
  const exams = rawSnap?.exams;
  const nodes = rawSnap?.nodes;
  const tree = useMemo(() => nodes ? buildTree(nodes) : [], [nodes]);
  const exam = exams ? currentExam(exams) : undefined;
  const examScope = exam?.scopeNodeIds;
  // 개념 · 문제집 · 목차 · 문제 만들기 · 셀로판지 모두 시험 범위로 고른 가지만 (고른 게 없으면 전체) — 사용자 2026-12-01
  const scopeTree = useMemo(() => examScopeTree(tree, examScope), [tree, examScope]);
  const scopeUnitIds = useMemo(() => new Set(unitsInScope(scopeTree).map((unit) => unit.id)), [scopeTree]);
  const snap = useMemo(() => rawSnap && withExamQuizzes(rawSnap, scopeUnitIds), [rawSnap, scopeUnitIds]);
  const urls = useAssetUrls(target.subjectId);
  // 관리 화면 🪄에서 넣은 파일 처리가 아직 돌고 있으면 1열 아래에 진행 상황을 보여 준다
  const uploads = useUploads(target.subjectId).filter((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'saving');
  // 📒 필터: 들어올 때마다 전체로 시작, 이번에 들어와 있는 동안만 고른 값을 쓴다 (문제집을 껐다 켜도 그대로)
  // 문제집 id는 과목을 불러온 뒤에 알 수 있어 그릴 때 채운다 — 필터에서 한 번 고르면 그만둔다
  const lastPick = useRef<WorkbookPick | null>(null);
  const [fillBooks, setFillBooks] = useState(true);
  // 목차 [범위 수정]으로 고른 공부 범위 — 개념 · 문제집 · 문제 만들기가 같이 따른다. null = 시험 범위 전체.
  // 기억하지 않는다: 다음에 들어와 장이 빠져 있으면 내용이 사라진 줄 안다 (사용자 2026-12-12)
  const [workbookScope, setWorkbookScope] = useState<Id[] | null>(null);
  const [notesRaw, setNotes] = useState<WorkbookPick | null>(() => {
    if (!(target.view === 'notes' || target.quiz || target.challenge)) return null;
    const results = NOTE_FROM_TARGET[target.quiz ?? 'auto'];
    return results ? { ...ALL_PICK, results: [...results] } : ALL_PICK;
  });
  // 필터에서 고른 값(또는 방금 만든 문제를 보이게 넓힌 값)을 기억해 두었다가 문제집을 다시 켤 때 쓴다
  useEffect(() => { if (notesRaw && !fillBooks) lastPick.current = notesRaw; }, [notesRaw, fillBooks]);
  // 방금 저장한 내 문제 id — 과목을 다시 불러온 뒤 그 문제가 보이게 필터 · 범위를 넓히고 그리로 간다 (사용자 2026-12-13)
  const [made, setMade] = useState<Id[] | null>(null);
  // 개념 · 문제집 버튼은 따로 켜고 끈다 — 둘 다 켜면 양옆(폰은 위아래). 홈 바로가기로 문제집에 오면 문제집만 (사용자 2026-12-02)
  const [conceptOn, setConceptOn] = useState(() => !notesRaw);
  // 왼쪽 줄에서 여는 판(☰ 목차 · 필터 · ⚙ 설정)은 한 번에 하나만 — 열린 버튼은 ×로 바뀐다 (사용자 2026-12-01)
  const [panel, setPanel] = useState<RailPanel>(null);
  const tocOpen = panel === 'toc';
  const filterOpen = panel === 'filter';
  const settingsOpen = panel === 'settings';
  const togglePanel = (which: Exclude<RailPanel, null>) => setPanel((open) => (open === which ? null : which));
  // 폰 ⚙를 닫으면 들어온 길로: ☰ 목차 판이 열린 채 눌렀으면 목차로, 아래 막대에서 바로 눌렀으면 본문으로
  const [settingsBack, setSettingsBack] = useState<RailPanel>(null);
  const closePanel = (which: Exclude<RailPanel, null>) => setPanel((open) => (open === which ? null : open));
  const [workbookScroll, setWorkbookScroll] = useState<ScrollCommand>(() => ({ unitId: target.nodeId ?? null, nonce: 0 }));
  const jumpWorkbook = (unitId: Id | null) =>
    setWorkbookScroll((previous) => ({ unitId, align: 'start', nonce: previous.nonce + 1 }));
  const [workbookUnitId, setWorkbookUnitId] = useState<Id | null>(null);
  const workbookPane = useRef<HTMLElement | null>(null);
  // 펜툴이 문제집 글에도 칠하려면 칸 자체가 필요하다 (ref는 바뀌어도 다시 그리지 않으니 state로도 둔다)
  const [workbookEl, setWorkbookEl] = useState<HTMLElement | null>(null);
  const setWorkbookPane = useCallback((el: HTMLElement | null) => { workbookPane.current = el; setWorkbookEl(el); }, []);
  const workbookSpot = useRef<{ top: number; focus: HTMLElement | null } | null>(null);
  const [workbookReview, setWorkbookReview] = useState<{ blockId?: Id } | null>(null);
  // 개념은 늘 과목 전체. 들어오면 골라 온 곳(없으면 마지막으로 읽던 단원)으로 스크롤한다
  const [scrollCmd, setScrollCmd] = useState<ScrollCommand>(() => ({
    unitId: target.nodeId ?? loadLastUnit(target.subjectId), nonce: 0,
  }));
  const jumpTo = (command: Omit<ScrollCommand, 'nonce'>) =>
    setScrollCmd((previous) => ({ ...command, nonce: previous.nonce + 1 }));
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  const [side, setSide] = useState<Side>(NONE);
  const port = useData();
  const [me, setMe] = useState<Id | null>(userId ?? null);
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
  // 📝 포스트잇 붙이기: 셀로판지처럼 개념에서만, 오른쪽 아래 버튼으로 켜고 끈다 (사용자 2026-12-12). 켜 둔 동안 개념 칸을 누르면 그 자리에 붙는다
  const [postit, setPostit] = useState(false);
  // 듣기와 재생 조작은 같은 자리에서 바뀐다.
  const [listenHost, setListenHost] = useState<HTMLElement | null>(null);
  // 개념 칸 — 셀로판지 판이 누르기를 받는 곳
  const [conceptEl, setConceptEl] = useState<HTMLElement | null>(null);
  const [listenStop, setListenStop] = useState(0);
  const stopListen = () => setListenStop((n) => n + 1);
  // ⚙️ 안 ✨ 새 기능을 누르면 설정을 닫는다 (WhatsNew가 보내는 신호)
  // 소리 세트는 펫쌤을 따라간다 (끄면 기본 세트 — 잔잔한 피아노)
  useEffect(() => { setSoundSet(showNotes ? voice : 'base'); }, [showNotes, voice]);
  useEffect(() => {
    const shut = () => setPanel((open) => (open === 'settings' ? null : open));
    // 🎧가 받아 둔 쌤 목소리가 없을 때 ⚙️를 연다 (안에서 🎧 쌤 목소리 받기를 가리킨다, 사용자 2026-12-12 설계 — 12-13에 없앴다가 되돌림).
    // 폰에서 ×로 닫으면 본문으로 돌아간다
    const open = () => { setSettingsBack(null); setPanel('settings'); };
    window.addEventListener('wingwing:close-settings', shut);
    window.addEventListener('wingwing:open-settings', open);
    return () => {
      window.removeEventListener('wingwing:close-settings', shut);
      window.removeEventListener('wingwing:open-settings', open);
    };
  }, []);
  // 열린 판은 Esc로 닫는다. 판 안의 팝업(dialog)이 열려 있으면 그 팝업이 먼저.
  // 바깥(허공) 누르기로 닫히는 것은 필터 카드와 폰 판뿐 — PC ☰ 목차 · ⚙ 설정은 본문 옆에 붙어 가리지 않으니 자기 버튼으로만 여닫는다 (사용자 2026-12-12).
  // 왼쪽 줄의 판 버튼은 스스로 여닫으니 빼 둔다 — 넣으면 바깥 누르기로 닫힌 뒤 클릭이 다시 연다
  const panelOpen = panel !== null;
  const outsideCloses = panel === 'filter' || phone;
  // ⚙ '과목 관리' = 홈 ✎와 같은 주인 판 (앱 셸이 그린다)
  const [managing, setManaging] = useState(false);
  useEffect(() => {
    if (!panelOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setPanel(null); };
    const outside = (e: PointerEvent) => {
      // 안내 · 팝업(dialog, role=dialog) 안을 누른 것도 바깥이 아니다 — 사용법 안내를 넘기다 판이 닫히지 않게
      if (e.target instanceof Element && !e.target.closest('.toc-open, .wbf-pop, .rail-panel-btn, .fm-toc-btn, dialog, [role="dialog"]')) setPanel(null);
    };
    window.addEventListener('keydown', esc);
    if (outsideCloses) document.addEventListener('pointerdown', outside, true);
    return () => { window.removeEventListener('keydown', esc); document.removeEventListener('pointerdown', outside, true); };
  }, [panelOpen, outsideCloses]);
  // 셀로판지 판: Esc = 나가기 (떠 있는 판 · 설정 · 팝업 · 글쓰기 칸이 먼저 받는다)
  const celloOpen = !!cello;
  useEffect(() => {
    if (!celloOpen || panelOpen) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]') || (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]'))) return;
      setCello(false);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [celloOpen, panelOpen]);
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
  // 문제집을 닫으면 열기 전에 읽던 개념 자리로 (사용자 2026-11-27, F7). 열 때 개념 칸의 스크롤을 적어 둔다(notesSpot)
  const notesSpot = useRef<number | null>(null);
  const split = side.kind === 'make';
  // 되돌리기는 그린 뒤에 한다 — 개념(Reading)이 목차에서 고른 곳으로 스스로 옮겨 간 다음에 덮어써야 한다
  const pendingTop = useRef<number | null>(null);
  useEffect(() => {
    const top = pendingTop.current;
    if (top === null) return;
    pendingTop.current = null;
    requestAnimationFrame(() => { const pane = conceptPane(); if (pane) { allowScroll(); pane.scrollTop = top; } });
  });
  const { blocks, revisions } = rawSnap ?? {};
  // 개념 · 문제집 둘 다 목차에서 고른 범위만 (unitsInScope는 빈 배열을 전체로 보니 비었으면 따로 막는다)
  const readUnits = useMemo(() => blocks && revisions && workbookScope?.length !== 0
    ? unitsWithContent(unitsInScope(scopeTree, workbookScope), blocks, revisions, voice)
    : [], [scopeTree, workbookScope, blocks, revisions, voice]);
  const workbookUnits = readUnits;
  const rangeEmpty = workbookScope?.length === 0;
  const mastery = useMemo(() => (snap ? computeMastery(scopeTree, snap.quizzes, snap.attempts) : new Map()), [snap, scopeTree]);
  const books = useMemo(() => buildQuizBooks(rawSnap?.quizzes ?? [], rawSnap?.authors), [rawSnap?.quizzes, rawSnap?.authors]);
  const notes = notesRaw && fillBooks && !notesRaw.books.length && books.labels.size ? { ...notesRaw, books: [...books.labels.keys()] } : notesRaw;
  // 처음 들어오면 한 번 사용법 안내 (내용이 있는 과목에서만)
  const [touring, setTouring] = useState(() => !tourSeen(SUBJECT_TOUR_KEY));
  const onActiveUnit = useCallback((id: Id) => { setActiveUnitId(id); saveLastUnit(target.subjectId, id); }, [target.subjectId]);
  // 양옆: 개념 · 문제집 둘 다 켬. 🔍로 개념을 보러 가는 것(workbookReview)은 문제집만 볼 때만
  // 폰은 반반이 너무 좁아 하나씩만 보인다 (2026-12-13): 문제집을 켜면 문제집만, 개념을 누르면 개념만. 창이 좁아져 반반이 남았으면 문제집만 보인다(twoUp)
  const dual = !!notes && conceptOn;
  // 폰으로 좁아져 반반이 문제집 하나로 바뀌면 안 보이게 된 개념 칸의 듣기를 멈춘다 (그릴 때 한 번 맞춘다)
  const phoneHidesConcept = phone && dual;
  const [hidConcept, setHidConcept] = useState(phoneHidesConcept);
  if (hidConcept !== phoneHidesConcept) {
    setHidConcept(phoneHidesConcept);
    if (phoneHidesConcept) setListenStop((n) => n + 1);
  }
  // 양옆에서 🔍로 본 블록 (옆 개념 칸에 표시)
  const [lookBlockId, setLookBlockId] = useState<Id | null>(null);
  // 접속 상태: 관리 화면에 "지금 ○○ · 단원 · 개념/문제 보는 중"
  const viewingWorkbook = !!notes && !workbookReview;
  // 소리: 들어오면 읽기 곡, 문제집을 연 동안 풀기 곡, 떠나면 끈다. 개념 ↔ 문제집을 오가면 넘김 소리 (sound/audio)
  useStudySound(!!notes, viewingWorkbook);
  const locationUnitId = viewingWorkbook ? workbookUnitId : activeUnitId;
  const presenceUnit = snap?.nodes.find((n) => n.id === locationUnitId)?.label;
  const presenceView = focus ? '탐험 맵' : viewingWorkbook ? '문제집' : '개념';
  useEffect(() => {
    if (snap) port.reportPresence({ subjectId: snap.subject.id, subjectName: snap.subject.name, nodeLabel: presenceUnit, view: presenceView });
  }, [port, snap, presenceUnit, presenceView]);

  const snapReady = !!snap && tree.length > 0;
  // 과목 본문이 뜬 뒤 유휴 시간에 탐험 맵 청크를 조용히 미리 받아 두어 아이리스 대기 시간을 최소화한다
  const gameHere = !!snap && hasGame(snap.subject.name);
  useEffect(() => {
    if (!snapReady || !gameHere) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => { void preloadFocusMode(); }, { timeout: 2200 });
      return () => win.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => { void preloadFocusMode(); }, 1200);
    return () => window.clearTimeout(id);
  }, [snapReady, gameHere]);

  // 고치기·🪄는 주인 · 함께 만드는 사람만 — 그룹 · 공개 과목은 관리자도 읽기만 (서버도 404, 2026-12-12 역할 층)
  const canEdit = editMode && (!userId || snap?.subject.ownerId === userId || snap?.subject.myRole === 'editor');
  const celloOn = cello && !focus && !split && (!notes || (conceptOn && !phone));
  const blankUnits = celloOn ? scopeUnitIds : undefined;
  const subjectView = useMemo(() => ({ canEdit, showNotes, setShowNotes: pickNotes, voice, showSources, blankUnits, readOnly: false, mine }),
    [canEdit, showNotes, pickNotes, voice, showSources, blankUnits, mine]);

  // 화면 상태를 CSS가 :has()로 찾지 않게 속성으로 단다 (screenFlags.ts, INP). 폰 테마 배경은 목차 · 설정 · 옆 판이 열리면 감춘다
  const [subjectEl, setSubjectEl] = useState<HTMLDivElement | null>(null);
  // 오른쪽 아래 떠 있는 도구의 높이(--corner-h) — 폰은 그만큼 본문 칸 아래를 비워 글을 가리지 않는다 (phone.css, 2026-12-13). 듣기 막대가 펼쳐지면 늘어난다
  const watchCorner = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const host = el.closest<HTMLElement>('.subject');
    const ro = new ResizeObserver(() => host?.style.setProperty('--corner-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useTypingFlag(subjectEl);
  useBodyFlag('subject');
  useBodyFlag('subject-cover', !!snap && (tocOpen || settingsOpen || side.kind !== 'none'));

  if (isError) return <div className="subject-msg">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>;
  if (!snap) return <SubjectSkeleton />;
  // 발표판(P1)에서는 🪄를 숨긴다 (FEATURES.magic, 2026-12-13) — 빈 과목은 '곧 채워져요.'
  const onMagic = canEdit && FEATURES.magic ? onMagicProp : undefined;
  const onManage = canEdit && renderManage ? () => { setPanel(null); setManaging(true); } : undefined;

  // 이 과목에 설명이 있는 쌤 (⚙에서 "아직 없어요" 표시). 고른 쌤 설명이 없는 자리는 목소리 없는 설명으로 채운다
  const voicesHere = new Set(snap.blocks.map((b) => b.note?.voice).filter(isPetVoice));
  const activeUnit = readUnits.find(({ node }) => node.id === activeUnitId)?.node ?? readUnits[0]?.node;
  const viewChapterId = activeUnit ? ancestorsOf(snap.nodes, activeUnit.id)[0]?.id ?? activeUnit.id : null;
  // 🎮를 처음 누르면 지금 읽던 장의 맵부터 ("7장 …")
  const viewChapterNumber = Number(/^(\d+)장/.exec(snap.nodes.find((n) => n.id === viewChapterId)?.label.trim() ?? '')?.[1]) || null;
  const nodeIds = new Set<Id>();
  const addScopeNodes = (nodes: TreeNode[]) => nodes.forEach((node) => { nodeIds.add(node.id); addScopeNodes(node.children); });
  addScopeNodes(scopeTree);
  const scopeOr = (ids: Id[] | undefined | null) => {
    const kept = ids?.filter((id) => nodeIds.has(id)) ?? [];
    return kept.length ? kept : viewChapterId && nodeIds.has(viewChapterId) ? [viewChapterId] : scopeTree.map((n) => n.id);
  };
  // 목차: 문제집을 보는 중이면 문제집 안에서, 아니면 개념에서 그 자리로 옮긴다.
  function jump(id: Id | null) {
    // 고른 뒤에도 목차는 열어 둔다 — 이어서 다른 곳을 고를 수 있게 (사용자 2026-12-12). 폰만 목차가 본문을 통째로 덮어서 닫는다
    if (phone) closePanel('toc');
    // 양옆이면 두 칸 다 그 단원으로 (사용자 2026-12-02)
    if (dual && side.kind === 'none') {
      jumpWorkbook(id);
      jumpTo({ unitId: id });
      return;
    }
    if (viewingWorkbook) {
      if (side.kind === 'make') setSide(NONE);
      jumpWorkbook(id);
      return;
    }
    if (workbookReview) setWorkbookReview({});
    jumpTo({ unitId: id });
  }
  // 만들기를 묻지 않고 바로 닫는다
  const leave = () => setSide(NONE);
  // 문제집을 닫으면 문제집을 열기 전에 보던 개념 자리로
  const exitNotes = () => {
    if (!notes) return;
    // 양옆이었으면 개념은 보던 자리 그대로 — 가려져 있었을 때만 열기 전 자리로
    if (!dual) pendingTop.current = notesSpot.current;
    notesSpot.current = null; setConceptOn(true); setLookBlockId(null);
    workbookSpot.current = null;
    setNotes(null); setWorkbookReview(null); closePanel('filter'); leave();
  };
  const reviewWorkbookConcept = (unitId: Id, blockId: Id) => {
    // 양옆: 문제집은 그대로 두고 옆 개념 칸만 그 자리로 (사용자 2026-12-02)
    if (dual && side.kind === 'none' && !phone) { setLookBlockId(blockId); jumpTo({ unitId, blockId, align: 'center' }); return; }
    const pane = workbookPane.current;
    const focus = document.activeElement;
    if (pane) workbookSpot.current = { top: pane.scrollTop, focus: focus instanceof HTMLElement && pane.contains(focus) ? focus : null };
    setWorkbookReview({ blockId });
    jumpTo({ unitId, blockId, align: 'center' });
  };
  const backToWorkbook = () => {
    const spot = workbookSpot.current;
    workbookSpot.current = null;
    setWorkbookReview(null);
    if (spot) requestAnimationFrame(() => {
      const pane = workbookPane.current;
      if (!pane) return;
      allowScroll();
      pane.scrollTop = spot.top;
      spot.focus?.focus({ preventScroll: true });
    });
  };
  const making = side.kind === 'make';
  // 내 문제 만들기는 개념(또는 문제집)과 반반, 아니면 넓게
  const mode = making ? 'quiz-open' : 'read';
  // 문제집을 보는 중 (🔍로 개념을 보러 가면 문제집은 밑에 감춰 둔다 — 돌아오면 그 자리 그대로)
  const notesList = viewingWorkbook;
  // 양옆 배치는 내 문제 만들기가 열려 있지 않을 때만 (만들기는 문제집 | 만들기 반반). 폰은 하나씩 (2026-12-13)
  const twoUp = dual && !making && !phone;
  // 개념 칸이 보이는가: 개념만 · 양옆 · 문제집에서 🔍로 보러 감
  const conceptShown = !notes || twoUp || !!workbookReview;
  const lookId = workbookReview?.blockId ?? (twoUp ? lookBlockId : null);
  const shownBlockIds = lookId ? [lookId] : undefined;

  const reading = !split && !focus && (!notes || twoUp) && tree.length > 0;
  // 폰 ⚙ 설정은 목차 판 맨 위 줄(⌂ · ⚙)을 남긴 채 그 아래를 덮는다 — 그래서 설정 중에도 목차 판은 떠 있다
  const tocShown = tocOpen || (phone && settingsOpen);
  // 폰은 목차 · 설정이 내용 칸을 덮으니 떠 있는 버튼을 모두 감춘다
  const toolsShown = !split && !focus && (!phone || !tocShown);
  // PC ⚙ 설정은 ☰ 목차와 같은 자리(왼쪽 줄 바로 옆)에 붙어 열린다 — 본문을 가리지 않게 본문이 비켜 준다 (사용자 2026-12-12)
  const dockShown = tocShown || (settingsOpen && !phone);
  const postitOn = postit && reading && toolsShown;

  const help = () => { closePanel('settings'); setFocus(false); endCello(); exitNotes(); leave(); setTouring(true); };
  // 📒 필터 결과 — 왼쪽 줄 숫자 · 필터 패널이 같이 쓴다 (목록은 방금 답한 문제를 더 남겨 따로 센다)
  const wbView = notes ? workbookViewOf(snap, workbookUnits, books, notes) : null;
  // 방금 만든 내 문제: 지금 필터 · 범위에 안 걸리면 넓혀서 보이게 하고 그 문제로 간다 ("풀 수 있어요" 했는데 안 보이던 것)
  if (made) {
    setMade(null);
    const fresh = snap.quizzes.filter((q) => made.includes(q.id));
    if (notes && fresh[0]) {
      setNotes(revealInPick(notes, books, fresh)); setFillBooks(false);
      const shownUnits = new Set(workbookUnits.map(({ node }) => node.id));
      const outside = fresh.map((q) => q.nodeId).filter((id) => !shownUnits.has(id));
      if (workbookScope && outside.length) setWorkbookScope([...workbookScope, ...outside]);
      const blockId = quizMarkKey(fresh[0].id, 'q');
      setWorkbookScroll((previous) => ({ unitId: fresh[0]!.nodeId, blockId, align: 'center', nonce: previous.nonce + 1 }));
    }
  }
  // [N문제 풀기]: 판을 닫고 첫 문제로 가서 바로 풀 수 있게 초점을 둔다 (양옆이면 읽던 단원부터)
  const startWorkbook = (view: NonNullable<typeof wbView>) => {
    closePanel('filter');
    const first = firstWorkbookQuiz(workbookUnits, view.shown, twoUp ? activeUnit?.id : null);
    if (!first) { jumpWorkbook(twoUp ? activeUnit?.id ?? null : null); return; }
    const blockId = quizMarkKey(first.id, 'q');
    setWorkbookScroll((previous) => ({ unitId: first.nodeId, blockId, align: 'center', nonce: previous.nonce + 1 }));
    requestAnimationFrame(() => workbookPane.current?.querySelector<HTMLElement>(`[data-mark-block="${CSS.escape(blockId)}"]`)?.focus({ preventScroll: true }));
  };
  const pickWorkbook = (next: WorkbookPick) => {
    setNotes(next); setFillBooks(false);
    lastPick.current = next;
  };
  const openMake = () => {
    if (!notes) return;
    stopListen(); closePanel('filter');
    // 목차에서 범위를 골랐으면 그 범위가 처음부터 체크돼 있다 (사용자 2026-12-12)
    const scopeIds = workbookScope ?? (workbookUnitId && scopeUnitIds.has(workbookUnitId) ? [workbookUnitId] : scopeOr(undefined));
    setSide({ kind: 'make', format: notes.formats.length === 1 ? notes.formats[0]! : null, scopeIds });
  };
  const settingsPanel = (
    <SettingsPanel onTheme={(t) => onPrefs?.({ theme: t })} petOn={showNotes} onPetOn={pickNotes} voice={voice} voicesHere={voicesHere} onVoice={pickVoice} showSources={showSources} onSources={pickSources}
      textScale={textScale} onTextScale={pickScale} quizView={quizView} onQuizView={pickQuizView} onHelp={help} onClose={() => closePanel('settings')} onManage={onManage} account={account} />
  );

  const sidePanel = (() => {
    if (side.kind === 'make') {
      // 📒 문제집 줄의 ＋에서 온다 — 범위는 판 안에서 고르고, 닫으면 목록으로
      const { format, scopeIds } = side;
      const units = scopeIds.length ? unitsInScope(scopeTree, scopeIds) : [];
      return <MyQuizMaker key="workbook" snap={snap} units={units} scopeTitle={scopeName(tree, scopeIds, snap.subject.name)} format={format}
        scopeControl={<TreeCheck tree={scopeTree} value={scopeIds} onChange={(selection) => setSide({ kind: 'make', format, scopeIds: selection })} label="문제 만들기 범위" />}
        onClose={() => setSide(NONE)} onSaved={setMade} />;
    }
    return null;
  })();

  // 개념 · 문제집을 바꿔도 PC ☰ · ⚙는 열어 둔다(본문 옆에 붙어 있으니). 필터 카드와 폰 판(본문을 덮음)만 닫는다
  const keepDock = () => setPanel((open) => (phone || open === 'filter' ? null : open));
  // 문제집 버튼: 켜면 개념 옆에 문제집(양옆), 끄면 개념만. 하나만 켜져 있으면 그것은 끄지 않는다(빈 화면 방지)
  const toggleWorkbook = () => {
    // 집중모드에서 누르면 원래 화면으로 — 문제집이 꺼져 있었으면 켠다
    if (focus) { setFocus(false); setPanel(null); if (notes) return; }
    // 폰: 하나씩. 🔍로 개념을 보러 갔으면 문제집으로 돌아가고, 문제집을 보고 있으면 끄고 개념으로
    if (phone && notes) {
      keepDock();
      if (workbookReview) backToWorkbook(); else exitNotes();
      return;
    }
    if (notes && !conceptOn) return;
    keepDock();
    if (notes) { exitNotes(); return; }
    // 폰은 문제집만 (개념 칸 도구는 개념을 끌 때처럼 끈다)
    if (phone) { endCello(); setPostit(false); stopListen(); setConceptOn(false); }
    notesSpot.current = conceptPane()?.scrollTop ?? null;
    leave();
    setWorkbookReview(null);
    jumpWorkbook(activeUnit?.id ?? null);
    // 이번에 들어와 고른 필터가 있으면 그대로, 없으면 전체
    if (lastPick.current) { setNotes(lastPick.current); setFillBooks(false); }
    else { setNotes(ALL_PICK); setFillBooks(true); }
  };
  const changeWorkbookScope = (ids: Id[]) => {
    const all = scopeTree.every(({ id }) => ids.includes(id));
    setWorkbookScope(all ? null : ids);
    // 범위가 바뀌면 읽던 자리가 빠졌을 수 있다 — 두 칸 모두 범위 맨 앞으로
    jumpTo({ unitId: null });
    jumpWorkbook(null);
  };
  // 개념 버튼: 문제집이 켜져 있을 때만 끄고 켠다. 끄면 문제집만, 켜면 양옆
  const toggleConcept = () => {
    if (focus) { setFocus(false); setPanel(null); if (conceptOn || !notes) return; }
    if (!notes) return;
    keepDock();
    // 폰: 하나씩 — 개념을 누르면 문제집을 닫고 개념만 (다시 문제집을 누르면 읽던 단원에 맞춰 열린다)
    if (phone) { exitNotes(); return; }
    if (conceptOn) {
      endCello(); setPostit(false); stopListen(); setLookBlockId(null);
      setConceptOn(false);
      return;
    }
    if (workbookReview) backToWorkbook();
    if (workbookUnitId) jumpTo({ unitId: workbookUnitId });
    setConceptOn(true);
  };
  const toggleFocus = () => {
    setPanel(null);
    if (focus) {
      exitFocus();
      return;
    }
    let readyPromise: Promise<void> | undefined;
    runGameIris(
      () => {
        focusReadyResolveRef.current?.();
        readyPromise = new Promise<void>((resolve) => {
          focusReadyResolveRef.current = resolve;
        });
        stopListen(); endCello(); setPostit(false); leave();
        if (workbookReview) backToWorkbook();
        setFocus(true);
      },
      {
        prepare: preloadFocusMode,
        waitForReady: () => readyPromise ?? Promise.resolve(),
        ignoreWhileBusy: true,
      },
    );
  };
  const focusButton = gameHere && (
    <span
      style={{ display: 'contents' }}
      onPointerEnter={() => { void preloadFocusMode(); }}
      onFocus={() => { void preloadFocusMode(); }}
    >
      <FocusRailButton on={focus} disabled={tree.length === 0} onToggle={toggleFocus} />
    </span>
  );
  // 필터: 문제집 칸 오른쪽 아래. 누르면 듣기처럼 그 자리 위로 카드가 열린다 (사용자 2026-12-02)
  const filterButton = notes && wbView && <button type="button" className={`listen-main rail-panel-btn rail-filter ${filterOpen ? 'on' : ''}`} onClick={() => togglePanel('filter')}
    aria-expanded={filterOpen} aria-label={`필터 · ${wbView.left.results}문제`} title={filterOpen ? '필터 닫기' : '필터: 문제집 → 유형 → 상태'}>
    {filterOpen ? <X size={20} aria-hidden /> : <>
      <ListFilter size={20} aria-hidden />
      <span className="rail-count" aria-hidden>{wbView.left.results}</span>
    </>}
  </button>;
  // 개념 · 문제집 버튼: 켜진 것은 또렷하게, 꺼진 것은 흐리게 (글자 없이 — 이름은 마우스를 올리면 바로 옆에, data-tip)
  // 문제집 아이콘: 빨간 공책에 ×라 지우기 버튼처럼 보였다 — 개념 아이콘과 같은 그림 스타일 · 같은 남색 테두리 · 빨간 공책은 그대로 두고 ×만 ✓로 (2026-12-13, 사용자 "테두리 색 정도는 남겨놨으면")
  const viewButtons = <>
    <button type="button" className="study-view-toggle view-concept" aria-label="개념" aria-pressed={!focus && (phone ? conceptShown : !notes || conceptOn)}
      data-tip={focus || !notes ? '개념' : phone ? '개념 보기' : conceptOn ? '개념 끄기' : '개념 켜기'} onClick={toggleConcept}>
      <img src="/icons/view-concept.png" alt="" />
    </button>
    <button type="button" data-tour="notes" className="study-view-toggle view-workbook" aria-label="문제집" aria-pressed={!focus && (phone ? notesList : !!notes)}
      data-tip={focus ? '문제집' : !notes ? '문제집 켜기' : phone ? (workbookReview ? '문제집으로' : '문제집 끄기') : conceptOn ? '문제집 끄기' : '문제집'} onClick={toggleWorkbook}>
      <img src="/icons/view-workbook-check.png" alt="" />
    </button>
  </>;
  const home = <SubjectHome exams={snap.exams} onHome={onHome} />;
  // 폰에서 설정의 ×를 누르면 들어온 길로 돌아간다 (목차 판에서 열었으면 목차, 아래 막대에서 열었으면 본문)
  const settingsButton = <SettingsButton className="rail-btn rail-panel-btn" open={settingsOpen}
    onToggle={() => {
      if (settingsOpen) { setPanel(phone ? settingsBack : null); return; }
      setSettingsBack(panel === 'toc' ? 'toc' : null);
      setPanel('settings');
    }} />;
  // 왼쪽 줄: 디데이 · 🏠 · ☰ · 개념 · 문제집 · 🎮 … 맨 아래 ⚙. 펜툴은 글자를 끌어 고르면 그 자리에 뜬다 (사용자 2026-12-12)
  // 폰 아래 막대: 🏠(디데이는 그 위 작은 글씨) · ☰ · 개념 · 문제집 · 🎮 · ⚙ — 홈 · 설정 · 디데이가 ☰ 판 안에 숨어 있었다 (2026-12-13)
  const rail = <Rail tocOpen={tocShown} leading={home}
    onToc={() => setPanel(tocShown ? null : 'toc')}
    tools={phone ? undefined : <>
      {viewButtons}
      {focusButton}
    </>}
    trailing={phone ? <>{viewButtons}{focusButton}{settingsButton}</> : settingsButton} />;

  // PC ⚙ 설정: ☰ 목차와 같은 자리 · 같은 모양의 판 (한 번에 하나만 열린다)
  const settingsDock = settingsOpen && !phone && (
    <aside className="col col-1 col-scroll toc-open set-dock">{settingsPanel}</aside>
  );
  const toc = tocShown && (
    <aside className="col col-1 col-scroll toc-open">
      <Toc
        title={snap.subject.name}
        subjectId={snap.subject.id}
        tree={scopeTree}
        mastery={mastery}
        selectedId={null}
        openIds={NO_IDS}
        viewingId={notesList && !twoUp ? workbookUnitId : activeUnit?.id ?? null}
        onSelect={jump}
        workbookScope={workbookScope ?? undefined}
        onWorkbookScope={changeWorkbookScope}
        // 폰 설정은 아래 막대를 덮는다 — 그동안 닫기(×)는 목차 판 맨 위 줄 오른쪽
        trail={phone && settingsOpen ? settingsButton : undefined}
        cover={phone && settingsOpen ? <div className="toc-cover">{settingsPanel}</div> : undefined}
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
  const readingProps = { snap, units: readUnits, title: snap.subject.name, mastery, urls, onActiveUnit } as const;

  return (
    <SubjectViewContext.Provider value={subjectView}>
    {/* 수식을 끈 과목(셸 기호 $가 많은 과목)은 화면·편집기 모두 $를 글자 그대로 */}
    <MathContext.Provider value={snap.subject.mathEnabled !== false}>
    {/* 셀로판지 판 색: 핵심어 글자(--cello-ink) · 판(--cello-film) · 판 가장자리 (tokens.css) */}
    <div className="subject" ref={setSubjectEl}
      data-toc={tocShown ? '' : undefined} data-sheet={side.kind !== 'none' ? '' : undefined}
      data-cover={phone && settingsOpen ? '' : undefined}
      data-corner={toolsShown && (reading || ((notesList || twoUp) && !!filterButton)) ? '' : undefined}
      style={{ '--text-scale': textScale, ...(celloOn && { '--cello-ink': `var(--cello-${celloColor})`, '--cello-film': `var(--cello-${celloColor}-film)`, '--cello-edge': `var(--cello-${celloColor}-edge)` }) } as CSSProperties}>
      {rail}
      {touring && !notes && !focus && tree.length > 0 && <SubjectTour onClose={() => setTouring(false)} />}

      {/* dual = 개념 · 문제집 양옆(폰 위아래). */}
      <div className={`subject-grid mode-${mode}${twoUp ? ' dual' : ''}${dockShown ? ' toc-on' : ''}`}>
        {/* 개념은 늘 그대로 둔다 — 📒 목록을 보는 동안엔 그 밑에 감춰 두어(스크롤 자리 그대로) 나가면 읽던 곳 */}
        <main ref={setConceptEl} data-tour="read" className={`col col-2 col-scroll ${conceptShown && !focus ? '' : 'under-notes'}`} inert={!conceptShown || focus || undefined}>
          {workbookReview && <div className="wb-back-bar">
            <Button size="small" variant="ghost" onClick={backToWorkbook}>
              <ArrowLeft size={15} aria-hidden /> 문제집으로
            </Button>
          </div>}
          {tree.length === 0 ? (
            <div className="read-empty">
              <h2>아직 공부할 내용이 없어요</h2>
              {onMagic ? <>
                <p className="muted">🪄 마술봉에서 ① 원본을 넣고 ② ChatGPT ③ Gemini에 zip을 올려 ④ 결과를 넣으면 목차·설명·문제가 채워져요.</p>
                <Button variant="primary" onClick={() => onMagic(snap.subject.id)}>🪄 마술봉</Button>
              </> : <p className="muted">곧 채워져요.</p>}
            </div>
          ) : rangeEmpty ? (
            <div className="read-empty">
              <h2>고른 범위가 없어요</h2>
              <p className="muted">☰ 목차의 [범위 수정]에서 공부할 장을 골라 주세요.</p>
            </div>
          ) : (
            <Reading {...readingProps} highlightBlockIds={shownBlockIds} activeUnitId={activeUnit?.id ?? null}
              scrollCmd={scrollCmd}
              listenHost={reading && toolsShown ? listenHost : null} listen={{ stopN: listenStop }}
              penExtra={workbookEl} postitOn={postitOn} onPostitOff={() => setPostit(false)}
              scopeKey={snap.subject.id} scopeId={null} />
          )}
        </main>
        {celloOn && <Cello pane={conceptEl} phone={phone} color={celloColor} onColor={pickCelloColor} onExit={endCello} />}
        {notes && <section ref={setWorkbookPane} className={`col col-2 col-scroll notes-pane ${!notesList || focus ? 'away' : ''}`} inert={!notesList || focus || undefined} aria-label="문제집">
          <Workbook snap={snap} units={workbookUnits} title={snap.subject.name} me={me} books={books} pick={notes} urls={urls}
            rangeLimited={workbookScope !== null} oneByOne={quizView === 'one'}
            active={notesList && !focus} scrollCmd={workbookScroll} onActiveUnit={setWorkbookUnitId} onLook={reviewWorkbookConcept}
            onOpenFilter={() => setPanel('filter')} onMake={openMake} />
        </section>}
        {focus && (() => {
          const ResolvedFocusMode = focusModeModule?.default ?? LazyFocusMode;
          return (
            <Suspense fallback={<FocusSkeleton />}>
              <ResolvedFocusMode snap={officialSnap ?? snap} reading={rawSnap} voice={voice} chapterHint={viewChapterNumber} onExit={exitFocus} onReady={handleFocusReady} />
            </Suspense>
          );
        })()}
        {/* 칸마다 자기 오른쪽 아래에 자기 도구: 개념 = 포스트잇 · 셀로판지 · 듣기, 문제집 = 필터 (사용자 2026-12-02 · 12-12).
            세로로 쌓이는 좁은 칸(반반)에서 위부터 포스트잇 · 셀로판지 · 듣기 — 가로로 놓일 때도 같은 순서 */}
        {toolsShown && reading && <div className="float-corner for-concept" role="group" aria-label="개념 도구" ref={watchCorner}>
          <button type="button" data-tour="postit" className={`listen-main ${postit ? 'on' : ''}`} aria-label="포스트잇"
            aria-pressed={postit} title={postit ? '포스트잇 붙이기 끄기' : '포스트잇: 켜고 개념을 누르면 그 자리에 붙어요'}
            onClick={() => { if (phone) closePanel('settings'); setPostit(!postit); }}>
            <StickyNote size={20} aria-hidden />
          </button>
          <button type="button" data-tour="cello" className={`listen-main ${cello ? 'on' : ''}`} aria-label="셀로판지"
            aria-pressed={cello} title="셀로판지" onClick={() => { if (phone) closePanel('settings'); setCello(!cello); }}>
            <img className="rail-img" src={cello ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" />
          </button>
          {showNotes && <span className="study-listen-slot" ref={setListenHost} />}
          {!showNotes && <button type="button" className="listen-main" disabled aria-label="듣기" title="설정에서 펫쌤을 켜면 들을 수 있어요"><Headphones size={20} aria-hidden /></button>}
        </div>}
        {toolsShown && (notesList || twoUp) && filterButton && <div className="float-corner for-workbook" role="group" aria-label="문제집 도구" ref={watchCorner}>
          <div className="wbf-anchor">
            {filterOpen && notes && wbView && <div className="wbf-pop">
              <WorkbookFilter view={wbView} pick={notes} onPick={pickWorkbook} onMake={openMake}
                onDone={() => startWorkbook(wbView)} />
            </div>}
            {filterButton}
          </div>
        </div>}
        {side.kind !== 'none' && <aside className="col col-scroll col-3 sheet make">{sidePanel}</aside>}
        {toc}
        {/* ⚙ 설정: PC는 목차 자리. 폰 설정은 목차 판 맨 위 줄 아래(위 toc의 cover) */}
        {settingsDock}
      </div>

      <IrisCurtain phase={gameIris} origin={gameIrisOrigin} zIndex={140} />
      {managing && renderManage?.(snap.subject.id, () => setManaging(false))}
    </div>
    </MathContext.Provider>
    </SubjectViewContext.Provider>
  );
}

/** 🪄 마술봉 v2 — 과목 주인이 원본 → 가공(ChatGPT) → 생성(Gemini) → 반영까지 (앱 셸이 #/make?subject=로 연다) */
export { MakePage } from './make/MakePage';
