/**
 * 과목 화면 — 맨 윗줄 없이 버튼은 한곳에 (설계 지도 F0 · F2 · F11, 사용자 2026-11-27).
 * PC는 왼쪽 한 줄(⌂ · ☰ │ 🎧 · 빈칸 · OX · 3지 · 5지 │ 📒 … ⚙), 폰은 아래 막대(☰ │ 같은 순서 │ 📒)이고 ⌂ · ⚙는 ☰ 판 맨 위 줄 — Rail.tsx.
 * 개념은 늘 과목 전체를 넓게 펼친다. ☰ 목차는 그 자리로 옮겨 갈 뿐 범위를 고르지 않는다(누르면 판이 닫힘).
 * OX · 3지 · 5지 = 그 유형 문제 고르기가 왼쪽 줄 옆에 뜨고(범위 처음 값 = 지금 보던 장), 풀기 · 내 문제 만들기 · 📒 오답노트는 개념과 반반.
 * 🪄 마술봉은 관리 화면에 — 여기는 공부만. ❔ 사용법은 ⚙ 안에.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Home } from 'lucide-react';
import type { QuizFilter, SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, quizBlockIds, unitsInScope } from '../../core';
import { useAssetUrls, useData, useSubjectSnapshot } from '../../data/DataProvider';
import { isPetVoice, type Id, type PetVoice, type Quiz, type QuizFormat } from '../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { Button } from '../../ui';
import { LeaveSolve } from './quiz/LeaveSolve';
import { Workbook } from './quiz/Workbook';
import { FormatPick } from './quiz/FormatPick';
import { MyQuizMaker } from './quiz/MyQuizMaker';
import { QuizPanel } from './quiz/QuizPanel';
import { loadResume, saveResume, type QuizResume } from './quiz/resume';
import { unitsWithContent } from './notes/content';
import { Reading } from './notes/Reading';
import { Toc } from './notes/Toc';
import { MagicPanel } from './magic/MagicPanel';
import { SUBJECT_TOUR_KEY, SubjectTour } from './Tour';
import { tourSeen } from '../../ui/Tour';
import { useUploads } from './magic/uploads';
import { SubjectViewContext, loadBlankMode, saveBlankMode, loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveShowNotes, saveShowSources, saveTextScale, saveVoice } from './notes/view';
import { SettingsButton, SettingsPanel } from './notes/PetMenu';
import { getBgm, setBgm, setSoundSet } from './sound/audio';
import { Rail } from './Rail';
import { railFormat, type RailFormat } from './railFormat';
import './subject.css';
import './phone.css';



/** 문제 칸: 'postit' = 없음(개념이 넓게) / 'solve' = 문제 고르기(떠 있는 판) → 풀기 · 내 문제 만들기(개념과 반반) */
type Side = { kind: 'postit' } | { kind: 'solve'; scopeIds: Id[]; visit: number; format?: QuizFormat | null; set?: string | null; making?: boolean; filter?: QuizFilter; back?: QuizFormat | null; openBook?: boolean; resume?: { order: Id[]; quizId: Id } };
// back: 문제 고르기를 이 유형의 ③ 문제집부터 보여 준다 (왼쪽 줄 OX · 3지 · 5지, 풀기 · 만들기를 닫고 돌아올 때)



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
  const [side, setSide] = useState<Side>(target.challenge ? { kind: 'solve', scopeIds: target.nodeId ? [target.nodeId] : [], visit: 0 } : { kind: 'postit' });
  const [notePick, setNotePick] = useState<Id | null>(null); // 📒 문제집에서 고른 문제
  // ⚔️ 이어 풀기: 마지막 도전을 풀던 자리 (이 브라우저에만)
  const [resume, setResume] = useState<QuizResume | null>(() => loadResume(target.subjectId));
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
  // 떠 있는 판(☰ 목차 · 문제 고르기)도 Esc로 닫는다 — 판 안의 팝업(dialog)이 열려 있으면 그 팝업만 닫히게 둔다
  const picking = side.kind === 'solve' && side.format === undefined && !side.making;
  useEffect(() => {
    if (!tocOpen && !picking) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setTocOpen(false);
      setSide((cur) => (cur.kind === 'solve' && cur.format === undefined && !cur.making ? { kind: 'postit' } : cur));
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
  // 풀이 중 개념은 가리고, 컨닝할 때만 해당 항목을 비춘다
  const [solvingQuiz, setSolvingQuiz] = useState<{ quiz?: Quiz; graded: boolean }>({ graded: false });
  const [peekQuiz, setPeekQuiz] = useState<Quiz | undefined>();
  // PC: 가려진 2열을 누르면 풀이 패널에 "컨닝할까요?"를 묻게 한다 (누를 때마다 1씩)
  const [peekAsk, setPeekAsk] = useState(0);
  // 풀이 중에 다른 곳(⌂ · 목차 · 📒 · 유형)을 누르면 바로 가지 않고 "풀이를 나갈까요?"를 묻는다 — 어느 버튼이든 같은 팝업, 같은 기능
  const [leaveAsk, setLeaveAsk] = useState(false);
  const onCurrentQuiz = useCallback((quiz: Quiz | undefined, graded: boolean) => { setSolvingQuiz({ quiz, graded }); if (quiz) setFocusUnitId(quiz.nodeId); }, []);
  // 🔍 관련 개념 보기: 비추는 항목을 누른 선지의 개념으로 바꾼다(n = 같은 것을 다시 눌러도 다시 그 자리로). 폰은 개념 화면 전체로 넘어간다(open)
  const [lookState, setLook] = useState<{ quizId: Id; blockId: Id; n: number; open: boolean } | null>(null);
  const lookQuizId = solvingQuiz.quiz?.id;
  const onLook = (blockId: Id) => {
    if (lookQuizId) setLook((l) => ({ quizId: lookQuizId, blockId, n: (l?.n ?? 0) + 1, open: window.matchMedia('(max-width: 760px)').matches }));
  };
  // 다음 문제로 넘어가거나 풀이를 닫으면 비춘 선지는 없는 것으로 본다
  const look = lookState && lookState.quizId === lookQuizId ? lookState : null;
  useEffect(() => {
    if (!look) return;
    // 이미 비추던 항목이면 Reading이 다시 스크롤하지 않으니 여기서 그 자리로 간다
    const frame = requestAnimationFrame(() => document.querySelector(`.col-2 [data-mark-block="${look.blockId}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    return () => cancelAnimationFrame(frame);
  }, [look]);

  const tree = useMemo(() => (snap ? buildTree(snap.nodes) : []), [snap]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const [listenHost, setListenHost] = useState<HTMLElement | null>(null);
  // 처음 들어오면 한 번 사용법 안내 (내용이 있는 과목에서만)
  const [touring, setTouring] = useState(() => !tourSeen(SUBJECT_TOUR_KEY));
  const onActiveUnit = useCallback((id: Id) => { setActiveUnitId(id); saveLastUnit(target.subjectId, id); }, [target.subjectId]);
  // 접속 상태: 관리 화면에 "지금 ○○ · 단원 · 개념/문제 보는 중"
  const port = useData();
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
  // 개념은 과목 전체를 펼친다. 풀이 중에는 그 문제(와 🔍로 본 선지)의 단원만
  const readingIds = solvingQuiz.quiz ? new Set([solvingQuiz.quiz.nodeId, ...snap.blocks.filter((b) => solvingQuiz.quiz && (quizBlockIds(solvingQuiz.quiz, snap.blocks).includes(b.id) || b.id === look?.blockId)).map((b) => b.nodeId)]) : null;
  const readUnits = unitsWithContent(unitsInScope(tree, readingIds ? [...readingIds] : undefined), snap.blocks, snap.revisions, voice);
  const activeUnit = (activeUnitId && findNode(tree, activeUnitId)) || readUnits[0]?.node || null;
  // 지금 보던 장 — 문제 고르기 · 📒 범위의 처음 값 (설계 지도 F3)
  const viewChapterId = activeUnit ? ancestorsOf(snap.nodes, activeUnit.id)[0]?.id ?? activeUnit.id : null;

  const exam = currentExam(snap.exams);
  // 풀이 방식은 다가오는 시험 설정을 따른다. 미정·시험 없음은 클로즈북처럼
  const openBook = exam?.examType === 'open-book';

  // ☰ 목차: 그 자리로 옮겨 가고 판을 닫는다(범위는 그대로 과목 전체). 📒를 보던 중이면 개념으로
  function jump(id: Id | null) {
    setTocOpen(false);
    if (tab === 'notes') { setTab('study'); setNotePick(null); }
    setFocusUnitId(id);
    setFocusKey((n) => n + 1);
  }
  const col3Empty = side.kind === 'postit';
  // 바로가기로 들어온 첫 화면(visit 0)의 빈 범위는 과목 전체
  const solveIds = side.kind === 'solve' ? (side.visit === 0 && !side.scopeIds.length ? tree.map((n) => n.id) : side.scopeIds) : [];
  const solveList = unitsInScope(tree, solveIds);
  const solveUnits = solveIds.length ? new Set(solveList.map((u) => u.id)) : undefined;
  const firstId = solveIds[0];
  const firstLabel = firstId ? findNode(tree, firstId)?.label : undefined;
  const solveTitle = !firstLabel || tree.every((n) => solveIds.includes(n.id)) ? snap.subject.name : solveIds.length > 1 ? `${firstLabel} 외 ${solveIds.length - 1}곳` : firstLabel;

  const notesScope = notesScopeId ? findNode(tree, notesScopeId) : null;
  const notesUnitIds = notesScope ? new Set(unitsInScope(tree, [notesScope.id]).map((u) => u.id)) : undefined;
  const making = side.kind === 'solve' && !!side.making;
  // 고르기까지는 떠 있는 판(폰은 내용 칸 전체), 풀기가 시작되면 개념과 반반(폰은 화면 전체)
  const solveStarted = side.kind === 'solve' && side.format !== undefined && !side.making;
  // 풀기 · 내 문제 만들기 · 📒 오답노트는 개념과 반반, 아니면 개념이 넓게
  const mode = tab === 'notes' || solveStarted || making ? 'quiz-open' : 'read';
  const mobileSolve = phone && ((solveStarted && tab === 'study') || !!notePick);
  // 폰 컨닝: 풀이 화면을 잠깐 숨기고 개념(그 단원, 묻는 항목 강조)을 화면 전체로 보여 준다 — PC와 같은 내용
  const phonePeek = mobileSolve && (!!peekQuiz || !!look?.open);
  // 오픈북이면 개념을 보며 푼다. 그 외(클로즈북·미정·시험 없음)는 유형에 관계없이 풀이 중 개념을 가리고, 컨닝할 때만 그 항목을 비춘다
  // 맞히고 나면 다시 보여 준다(복습) — 그 문제가 묻는 항목을 비춘 채로
  // 문제 고르기는 시작 팝업에서 고른 풀이 방식(처음 값은 시험 설정), 📒 오답노트는 시험 설정 그대로
  const solveOpenBook = tab !== 'notes' && side.kind === 'solve' && side.openBook !== undefined ? side.openBook : openBook;
  const blur2 = !solveOpenBook && !!solvingQuiz.quiz && !solvingQuiz.graded && !peekQuiz;
  const questionBlockIds = solvingQuiz.quiz ? quizBlockIds(solvingQuiz.quiz, snap.blocks) : [];
  // 강조는 한 번에 하나: 처음엔 문제가 묻는 항목, 🔍를 누르면 그 선지 항목으로 바뀐다
  const lookedBlockIds = look ? [look.blockId] : questionBlockIds;
  const shownBlockIds = peekQuiz ? quizBlockIds(peekQuiz, snap.blocks) : solvingQuiz.quiz && (solveOpenBook || solvingQuiz.graded) ? lookedBlockIds : undefined;
  // 이어 풀기 버튼에 쓸 것: 그사이 지워진 문제는 빼고 센다
  const resumeLeft = resume ? resume.order.filter((id) => snap.quizzes.some((q) => q.id === id && !q.retired)) : [];
  const resumePick = resume && resumeLeft.length ? { format: resume.format, set: resume.set, at: Math.max(0, resumeLeft.indexOf(resume.quizId)) + 1, total: resumeLeft.length, openBook: resume.openBook } : undefined;
  const goConcept = () => { setTab('study'); setSide({ kind: 'postit' }); setNotePick(null); setPeekQuiz(undefined); setFocusUnitId(solvingQuiz.quiz?.nodeId ?? focusUnitId); };

  // 목차 판과 문제 고르기 판은 한 번에 하나만. 바깥(덮개)을 누르면 둘 다 닫힌다
  // 내 문제 만들기는 쓰던 게 날아가지 않게 바깥을 눌러도 닫지 않는다
  const sheetOpen = tab === 'study' && !col3Empty && !solveStarted;
  const backdropCloses = tocOpen || (sheetOpen && !making);
  const closeSheet = () => { if (sheetOpen) setSide({ kind: 'postit' }); };
  const closeAll = () => { setTocOpen(false); if (!making) closeSheet(); };

  // 다 풀기 전(지금 문제가 있음)에만 묻는다. [나가기]는 누른 버튼과 상관없이 풀이만 끝내고 개념으로 (goConcept). 다 풀고 결과 화면이면 버튼대로 바로 간다
  const guard = (go: () => void) => { if (solvingQuiz.quiz) setLeaveAsk(true); else go(); };

  // 사용법 안내는 개념 화면에서 하니, 풀던 중이면 먼저 묻는다
  const help = () => { setSettingsOpen(false); guard(() => { setTab('study'); setSide({ kind: 'postit' }); setTouring(true); }); };
  const settingsPanel = (
    <SettingsPanel onTheme={(t) => onPrefs?.({ theme: t })} petOn={showNotes} onPetOn={pickNotes} voice={voice} voicesHere={voicesHere} onVoice={pickVoice} showSources={showSources} onSources={pickSources}
      textScale={textScale} onTextScale={pickScale} onHelp={help} onClose={() => setSettingsOpen(false)} account={account} />
  );

  const sidePanel =
    side.kind === 'solve' && side.making ? (
      <MyQuizMaker key={solveIds.join() || 'all'} snap={snap} units={solveList} scopeTitle={solveTitle} format={side.format ?? null}
        onClose={() => setSide({ ...side, making: false, back: side.format ?? null, format: undefined })} />
    ) : side.kind === 'solve' && side.format === undefined ? (
      // 유형 버튼을 바꿔 누르면 새로 연다(visit) — 고르던 단계가 앞 유형 것으로 남지 않게
      <FormatPick key={side.visit} snap={snap} unitIds={solveUnits} scopeTitle={solveTitle} tree={tree} scopeIds={solveIds} onScope={(ids) => setSide({ ...side, scopeIds: ids })} startFormat={side.back} openBook={side.openBook ?? openBook}
        onPick={(format, set, filter, book) => setSide({ ...side, format, set: set ?? null, filter, openBook: book, resume: undefined, visit: Date.now() })}
        onMake={(format) => setSide({ ...side, making: true, format, resume: undefined })}
        resume={resumePick}
        onResume={(book) => { if (resume) setSide({ kind: 'solve', scopeIds: resume.scopeIds, format: resume.format, set: resume.set, filter: resume.filter, openBook: book, resume: { order: resume.order, quizId: resume.quizId }, visit: Date.now() }); }} />
    ) : side.kind === 'solve' ? (
      <QuizPanel key={side.visit} snap={snap} title={`${side.format ? QUIZ_FORMAT_LABEL[side.format] : '전부'}${side.set ? ` · ${side.set === 'official' ? 'WingWing 공식' : `✍️ ${snap.authors?.find((x) => x.id === side.set)?.nickname ?? '친구'}`}` : ''}`} scopeTitle={solveTitle} initialFilter={side.filter ?? 'auto'}
        unitIds={solveUnits} format={side.format} set={side.set} onCurrent={onCurrentQuiz} onPeek={setPeekQuiz} onLook={onLook} onConcept={goConcept} openBook={solveOpenBook} peekAsk={peekAsk} peekByPet={phone}
        resume={side.resume} onProgress={(order, quizId) => {
          // 다 풀면 이어 풀 것이 없다
          const next = quizId ? { scopeIds: solveIds, format: side.format ?? null, set: side.set ?? null, filter: side.filter, openBook: solveOpenBook, order, quizId } : null;
          saveResume(snap.subject.id, next); setResume(next);
        }}
        onClose={() => setSide({ ...side, back: side.format, format: undefined, resume: undefined })} urls={urls} />
    ) : null;

  // 왼쪽 줄(폰은 아래 막대) 버튼 — 누르면 떠 있던 ⚙ 설정은 닫힌다
  const openFormat = (f: RailFormat) => guard(() => {
    setTocOpen(false); setNotePick(null); setTab('study');
    // 같은 유형 고르기가 이미 떠 있으면 닫는다 (버튼을 다시 누름)
    if (picking && side.kind === 'solve' && side.back === f) setSide({ kind: 'postit' });
    else setSide({ kind: 'solve', scopeIds: viewChapterId ? [viewChapterId] : tree.map((n) => n.id), visit: Date.now(), back: f });
  });
  const toggleNotes = () => guard(() => {
    setTocOpen(false); closeSheet();
    if (tab !== 'notes') setNotesScopeId(viewChapterId);
    setTab(tab === 'notes' ? 'study' : 'notes');
  });
  const withoutSettings = (go: () => void) => () => { setSettingsOpen(false); go(); };
  const settingsButton = <SettingsButton className="rail-btn" open={settingsOpen} onToggle={() => { setTocOpen(false); setSettingsOpen(!settingsOpen); }} />;
  const rail = (
    <Rail phone={phone} tocOpen={tocOpen} blank={blankMode} notes={tab === 'notes'} quizReady={tree.length > 0}
      format={tab === 'study' && side.kind === 'solve' ? railFormat(side.format !== undefined ? side.format : side.back) : null}
      onHome={() => guard(onHome)}
      // 폰은 ⚙가 ☰ 판 안이라, 설정을 보다가 ☰를 누르면 ⚙를 눌렀던 목차 판으로 돌아간다
      onToc={withoutSettings(() => { if (!tocOpen) closeSheet(); setTocOpen(!tocOpen); })}
      onBlank={withoutSettings(toggleBlank)}
      onFormat={(f) => { setSettingsOpen(false); openFormat(f); }}
      onNotes={withoutSettings(toggleNotes)}
      listenSlot={setListenHost}
      settings={settingsButton} />
  );

  // 내용 칸에서 위에 보일 것이 뒤에 오도록 DOM 순서로 정한다(z-index 대신): 본문 → 덮개 → 문제 칸 → 목차 판
  const backdrop = backdropCloses && <button type="button" className="toc-backdrop" onClick={closeAll} aria-label={tocOpen ? '목차 닫기' : '닫기'} />;
  const toc = tocOpen && (
    <aside className="col col-1 col-scroll toc-open" inert={mobileSolve || undefined}>
      <Toc
        title={snap.subject.name}
        subjectId={snap.subject.id}
        tree={tree}
        mastery={mastery}
        selectedId={null}
        openIds={NO_IDS}
        viewingId={tab === 'study' && tree.length > 0 ? activeUnit?.id ?? null : null}
        onSelect={(id) => guard(() => jump(id))}
        // 폰: 맨 위 줄 왼쪽 ⌂ · 오른쪽 ⚙ (PC는 왼쪽 줄에 있다)
        lead={phone ? <button type="button" className="rail-btn" onClick={() => guard(onHome)} aria-label="홈으로" title="홈으로"><Home size={20} aria-hidden /></button> : undefined}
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

  return (
    <SubjectViewContext.Provider value={{ canEdit, showNotes, setShowNotes: pickNotes, voice, showSources, blank: blankMode && !solvingQuiz.quiz && !peekQuiz }}>
    <div className={`subject ${mobileSolve ? 'has-solve' : ''} ${phonePeek ? 'phone-peek' : ''}`} style={{ '--text-scale': textScale } as CSSProperties}>
      {!phone && rail}
      {touring && tab === 'study' && tree.length > 0 && <SubjectTour onClose={() => setTouring(false)} />}

      <div className={`subject-grid mode-${mode}`}>
        {tab === 'notes' ? (
          <>
            <main className="col col-2 col-scroll" inert={(mobileSolve && !phonePeek) || undefined}>
              {peekQuiz ? <Reading snap={snap} units={readUnits} title={snap.subject.name} mastery={mastery} urls={urls} activeUnitId={peekQuiz.nodeId} focusUnitId={peekQuiz.nodeId} onActiveUnit={onActiveUnit} listenHost={null} highlightBlockIds={quizBlockIds(peekQuiz, snap.blocks)} />
                // 📒 오답노트에서 🔍를 누르면 문제 목록 대신 그 개념(누른 항목 비춤)
                : look && solvingQuiz.quiz ? <Reading snap={snap} units={readUnits} title={snap.subject.name} mastery={mastery} urls={urls} activeUnitId={solvingQuiz.quiz.nodeId} focusUnitId={solvingQuiz.quiz.nodeId} onActiveUnit={onActiveUnit} listenHost={null} highlightBlockIds={lookedBlockIds} /> : <Workbook snap={snap} units={unitsInScope(tree, notesScope ? [notesScope.id] : undefined)} title={`📒 ${notesScope?.label ?? snap.subject.name} 문제집`}
                picked={notePick} onPick={(q) => setNotePick(q.id)} />}
            </main>
            {backdrop}
            <aside className={`col col-scroll col-3 ${notePick ? 'solve-full' : 'sheet-idle'}`}>
              {notePick
                ? <QuizPanel key={notePick} snap={snap} unitIds={notesUnitIds} scopeTitle={notesScope?.label ?? '과목 전체'} title="📒 문제집" initialFilter="all" onlyIds={[notePick]}
                    onClose={() => setNotePick(null)} onConcept={goConcept} onCurrent={onCurrentQuiz} onPeek={setPeekQuiz} onLook={onLook} openBook={openBook} urls={urls} />
                : <p className="muted wb-hint">왼쪽에서 문제를 누르면 여기서 풀어요.</p>}
            </aside>
          </>
        ) : (
          <>
            {/* 풀이 패널은 항상 같은 자리에 두어 선택 기록과 연습장을 유지한다. */}
            <main data-tour="read" className={`col col-2 col-scroll ${blur2 ? 'blurred' : ''}`} inert={(mobileSolve && !phonePeek) || undefined}>
              {/* 가린 개념은 visibility로 감춰 읽기·Tab에서 빠지고, 이 덮개만 누를 수 있다 */}
              {blur2 && <button type="button" className="peek-cover" onClick={() => setPeekAsk((n) => n + 1)} aria-label="개념 컨닝하기"><span aria-hidden>🙈</span></button>}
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
                <Reading snap={snap} units={readUnits} title={snap.subject.name} mastery={mastery} urls={urls}
                  highlightBlockIds={shownBlockIds} activeUnitId={activeUnit?.id ?? null} focusUnitId={peekQuiz?.nodeId ?? focusUnitId} focusKey={focusKey}
                  onActiveUnit={onActiveUnit} listenHost={tab === 'study' ? listenHost : null} scopeKey={`at-${focusKey}`} scopeId={null} />
              )}
            </main>
            {/* 문제 고르기는 떠 있는 판(폰은 내용 칸 전체), 만들기는 개념 옆, 풀기가 시작되면 개념 옆 반반(폰은 화면 전체) */}
            {backdrop}
            {!col3Empty && <aside className={`col col-scroll col-3 ${solveStarted ? 'solve-full' : making ? 'sheet make' : 'sheet pick'}`}>{sidePanel}</aside>}
          </>
        )}
        {toc}
        {/* 폰 🔍: 개념 화면 전체(펜툴 그대로)에서 풀던 문제로 돌아온다. 컨닝과 달리 시간·횟수 없음 — 내용 칸 아래쪽에 떠 있다 */}
        {look?.open && phonePeek && !peekQuiz && <button type="button" className="solve-peek-back" onClick={() => setLook({ ...look, open: false })}>문제로 돌아가기</button>}
      </div>
      {phone && rail}

      {/* ⚙ 설정: PC는 왼쪽 줄 맨 아래 ⚙ 옆에 떠 있고, 폰은 내용 칸 전체. 바깥을 누르면(폰은 막대 버튼을 누르면) 닫힌다 */}
      {settingsOpen && <>
        <button type="button" className="set-float-backdrop" onClick={() => setSettingsOpen(false)} aria-label="설정 닫기" />
        <div className="set-float">{settingsPanel}</div>
      </>}
      <LeaveSolve open={leaveAsk} onStay={() => setLeaveAsk(false)} onLeave={() => { setLeaveAsk(false); goConcept(); }} />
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
