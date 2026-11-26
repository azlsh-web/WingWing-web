/**
 * 과목 화면 — 📒 버튼 하나로 [개념 ↔ 오답노트]. 버튼 줄은 PC·폰 같은 순서(☰ 폰만 · 📒 · 🎧 · ⚔️), PC는 📒가 🏠 바로 오른쪽(숫자 배지 없음). ❔ 사용법은 ⚙️ 안에.
 * 📒 오른쪽은 빈칸 채우기 버튼(늘 있음, 폰은 떠 있는 🎧 위). 🎧는 ⚙️에서 펫쌤을 켰을 때만 있다. 폰은 하단바에 ☰ · 📒 · ⚔️ 셋만 두고, 🎧는 본문 오른쪽 아래에 떠 있다(듣는 중엔 하단바가 듣기 조작으로).
 * 학습: 1열 목차(숙련도 링, ✨ 방금 바뀐 단원). 🪄 마술봉(① 파일 넣기 ② 프롬프트 복사 ③ 답 붙여넣기)은 관리 화면에 — 여기는 공부만
 *       2열 브릿지↔개념 Box · 3열 포스트잇 ↔ ⚔️ 문제 도전(고른 범위의 새 문제를 그 자리에서 만들어 바로 풀기)
 * 오답노트: 지금까지 만든 문제 전부를 틀린·안 푼·별표·전부로 다시 푼다.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Home, Menu } from 'lucide-react';
import type { QuizFilter, SubjectScreenProps } from '../../app/contracts';
import { ancestorsOf, buildTree, computeMastery, currentExam, findNode, quizBlockIds, subjectTerm, unitsInScope } from '../../core';
import { TermSelect, saveTermPick } from '../../components/TermSelect';
import { useAssetUrls, useData, useSubjectSnapshot } from '../../data/DataProvider';
import { isPetVoice, type Id, type PetVoice, type Quiz, type QuizFormat } from '../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../types/schema';
import { Button } from '../../ui';
import { LeaveSolve } from './quiz/LeaveSolve';
import { Postits } from './notes/Postits';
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
import './subject.css';
import './phone.css';



/** 3열: 포스트잇 / ⚔️ 도전 = 고른 범위(여러 곳)의 문제 바로 풀기 */
type Side = { kind: 'postit' } | { kind: 'solve'; scopeIds: Id[]; visit: number; format?: QuizFormat | null; set?: string | null; making?: boolean; filter?: QuizFilter; back?: QuizFormat | null; openBook?: boolean; resume?: { order: Id[]; quizId: Id } };
// back: 풀기·만들기를 닫고 돌아오면 문제 고르기를 이 유형의 ③ 문제집부터 보여 준다


// 마지막으로 읽던 단원 — 이 브라우저에만 기억 (없거나 막혀 있으면 전체 범위 맨 앞)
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
  // 빈칸 채우기 모드: 머리줄 📒 오른쪽 버튼 하나로 켜고 끈다 (목차 범위가 바뀌어도 그대로)
  const [blankMode, setBlankMode] = useState(loadBlankMode);
  const toggleBlank = () => { saveBlankMode(!blankMode); setBlankMode(!blankMode); };
  const pickSources = (on: boolean) => { saveShowSources(on); setShowSources(on); onPrefs?.({ showSources: on }); };
  const { data: snap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const urls = useAssetUrls(target.subjectId);
  // 관리 화면 🪄에서 넣은 파일 처리가 아직 돌고 있으면 1열 아래에 진행 상황을 보여 준다
  const uploads = useUploads(target.subjectId).filter((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'saving');
  const [tab, setTab] = useState<'study' | 'notes'>(target.view ?? (target.quiz ? 'notes' : 'study'));
  // 그냥 들어오면 전체 범위를 열고 마지막으로 읽던 단원으로 스크롤 (특정 단원을 골라 온 때만 그 범위)
  const [selectedId, setSelectedId] = useState<Id | null>(target.nodeId ?? null);
  const [focusUnitId, setFocusUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  // ⚙️ 설정은 3열을 차지하지 않고 위에 떠 있다 — 문제를 풀다가도 나가지 않고 바로 연다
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
  // 폰: 목차는 ☰ 서랍 — 열어서 고르면 닫힌다 (PC는 늘 1열)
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
  // 풀이 중 개념은 가리고, 컨닝할 때만 해당 항목을 비춘다
  const [solvingQuiz, setSolvingQuiz] = useState<{ quiz?: Quiz; graded: boolean }>({ graded: false });
  const [peekQuiz, setPeekQuiz] = useState<Quiz | undefined>();
  // PC: 가려진 2열을 누르면 풀이 패널에 "컨닝할까요?"를 묻게 한다 (누를 때마다 1씩)
  const [peekAsk, setPeekAsk] = useState(0);
  // 풀이 중에 다른 곳(🏠·목차·📒·⚔️·⚙️)을 누르면 바로 가지 않고 "풀이를 나갈까요?"를 묻는다 — 어느 버튼이든 같은 팝업, 같은 기능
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

  // 이 과목에 설명이 있는 쌤 (⚙️에서 "아직 없어요" 표시). 고른 쌤 설명이 없는 자리는 목소리 없는 설명으로 채운다
  const voicesHere = new Set(snap.blocks.map((b) => b.note?.voice).filter(isPetVoice));
  const selected = selectedId ? findNode(tree, selectedId) : null;
  // 단원을 고르면 그 단원이 속한 절을 펼쳐 읽고, 그 단원으로 스크롤한다
  const readScope = selected?.kind === 'unit' && selected.parentId ? findNode(tree, selected.parentId) : selected;
  const readingIds = solvingQuiz.quiz ? new Set([solvingQuiz.quiz.nodeId, ...snap.blocks.filter((b) => solvingQuiz.quiz && (quizBlockIds(solvingQuiz.quiz, snap.blocks).includes(b.id) || b.id === look?.blockId)).map((b) => b.nodeId)]) : null;
  const readUnits = unitsWithContent(unitsInScope(tree, readingIds ? [...readingIds] : readScope ? [readScope.id] : undefined), snap.blocks, snap.revisions, voice);
  const openIds = new Set(selectedId ? [...ancestorsOf(snap.nodes, selectedId).map((n) => n.id), selectedId] : []);
  const activeUnit = (activeUnitId && findNode(tree, activeUnitId)) || readUnits[0]?.node || null;

  const exam = currentExam(snap.exams);
  // 풀이 방식은 다가오는 시험 설정을 따른다. 미정·시험 없음은 클로즈북처럼
  const openBook = exam?.examType === 'open-book';

  function select(id: Id | null) {
    setTocOpen(false);
    setSelectedId(id);
    setFocusUnitId(id);
    const n = id ? findNode(tree, id) : null;
    // 장·절을 고르면 읽는 단원도 그 범위의 첫 단원부터 (이전 범위의 단원이 남지 않게)
    setActiveUnitId(n?.kind === 'unit' ? n.id : null);
    // 정보는 1열 → 2열 → 3열로 흐른다: 목차를 고르면 하던 것(문제·듣기)은 처음부터, 새 범위로 다시 연다
    if (side.kind === 'solve' && side.scopeIds.join() !== (id ?? '')) setSide({ ...side, scopeIds: id ? [id] : tree.map((n) => n.id), visit: Date.now() });
    setNotePick(null); // 📒 문제집도 새 범위의 목록부터
  }
  const inlinePostits = side.kind === 'postit' && tree.length > 0;
  // ⚔️ 범위: 처음엔 목차에서 고른 곳(과목 이름을 고르면 전체). 문제 고르기에서 여러 곳으로 바꿀 수 있다
  // 범위 체크 기본값 = 1열에서 고른 곳. 아무것도 안 골랐으면(과목 전체) 전부 체크해서 보여 준다
  const challenge = () => setSide({ kind: 'solve', scopeIds: selectedId ? [selectedId] : tree.map((n) => n.id), visit: Date.now() });
  // 바로가기로 들어온 첫 화면(visit 0)의 빈 범위도 과목 전체
  const solveIds = side.kind === 'solve' ? (side.visit === 0 && !side.scopeIds.length ? tree.map((n) => n.id) : side.scopeIds) : [];
  const solveList = unitsInScope(tree, solveIds);
  const solveUnits = solveIds.length ? new Set(solveList.map((u) => u.id)) : undefined;
  const firstId = solveIds[0];
  const firstLabel = firstId ? findNode(tree, firstId)?.label : undefined;
  const solveTitle = !firstLabel || tree.every((n) => solveIds.includes(n.id)) ? snap.subject.name : solveIds.length > 1 ? `${firstLabel} 외 ${solveIds.length - 1}곳` : firstLabel;

  const notesUnitIds = selected ? new Set(unitsInScope(tree, [selected.id]).map((u) => u.id)) : undefined;
  const solving = side.kind === 'solve';
  // 유형에 관계없이 같은 3열에서 푼다
  // 📒 문제집: 2열 문제 목록 + 3열 풀기 (문제를 3열에서 푸는 다른 화면과 같은 배치)
  const mode = tab === 'notes' ? 'quiz-open' : solving ? 'quiz-open' : 'read';
  // 고르기(①②③)까지는 폰에서 시트, ③을 눌러 풀기가 시작되면 화면 전체
  const solveStarted = side.kind === 'solve' && side.format !== undefined && !side.making;
  const mobileSolve = phone && ((solveStarted && tab === 'study') || !!notePick);
  // 폰 컨닝: 풀이 화면을 잠깐 숨기고 2열(그 단원 개념, 묻는 항목 강조)을 화면 전체로 보여 준다 — PC와 같은 내용
  const phonePeek = mobileSolve && (!!peekQuiz || !!look?.open);
  // 오픈북이면 개념을 보며 푼다. 그 외(클로즈북·미정·시험 없음)는 유형에 관계없이 풀이 중 2열을 가리고, 컨닝할 때만 그 항목을 비춘다
  // 맞히고 나면 다시 보여 준다(복습) — 그 문제가 묻는 항목을 비춘 채로
  // ⚔️ 도전은 시작 팝업에서 고른 풀이 방식(처음 값은 시험 설정), 📒 오답노트는 시험 설정 그대로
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

  // 폰: 목차 서랍과 아래 시트(문제 고르기·설정)는 한 번에 하나만. 빈 곳을 누르면 둘 다 닫힌다
  // 내 문제 만들기는 쓰던 게 날아가지 않게 빈 곳으로 닫지 않는다
  const sheetOpen = tab === 'study' && !inlinePostits && side.kind !== 'postit' && !solveStarted;
  const backdropCloses = tocOpen || (sheetOpen && !(side.kind === 'solve' && side.making));
  const closeSheet = () => { if (sheetOpen) setSide({ kind: 'postit' }); };
  const closeAll = () => { setTocOpen(false); if (!(side.kind === 'solve' && side.making)) closeSheet(); };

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
      <FormatPick snap={snap} unitIds={solveUnits} scopeTitle={solveTitle} tree={tree} scopeIds={solveIds} onScope={(ids) => setSide({ ...side, scopeIds: ids })} startFormat={side.back} openBook={side.openBook ?? openBook}
        onPick={(format, set, filter, book) => setSide({ ...side, format, set: set ?? null, filter, openBook: book, resume: undefined, visit: Date.now() })}
        onMake={(format) => setSide({ ...side, making: true, format, resume: undefined })}
        resume={resumePick}
        onResume={(book) => { if (resume) setSide({ kind: 'solve', scopeIds: resume.scopeIds, format: resume.format, set: resume.set, filter: resume.filter, openBook: book, resume: { order: resume.order, quizId: resume.quizId }, visit: Date.now() }); }} />
    ) : side.kind === 'solve' ? (
      <QuizPanel key={side.visit} snap={snap} title={`⚔️ ${side.format ? QUIZ_FORMAT_LABEL[side.format] : '전부'}${side.set ? ` · ${side.set === 'official' ? 'WingWing 공식' : `✍️ ${snap.authors?.find((x) => x.id === side.set)?.nickname ?? '친구'}`}` : ''}`} scopeTitle={solveTitle} initialFilter={side.filter ?? 'auto'}
        unitIds={solveUnits} format={side.format} set={side.set} onCurrent={onCurrentQuiz} onPeek={setPeekQuiz} onLook={onLook} onConcept={goConcept} openBook={solveOpenBook} peekAsk={peekAsk} peekByPet={phone}
        resume={side.resume} onProgress={(order, quizId) => {
          // 다 풀면 이어 풀 것이 없다
          const next = quizId ? { scopeIds: solveIds, format: side.format ?? null, set: side.set ?? null, filter: side.filter, openBook: solveOpenBook, order, quizId } : null;
          saveResume(snap.subject.id, next); setResume(next);
        }}
        onClose={() => setSide({ ...side, back: side.format, format: undefined, resume: undefined })} urls={urls} />
    ) : (
      <>
        <Postits key={activeUnit?.id ?? 'none'} snap={snap} unit={activeUnit} urls={urls} />
      </>
    );

  // 폰은 1행 아래 내용 칸 하나에 본문·덮개·시트·서랍을 겹쳐 둔다. 위에 보일 것이 뒤에 오도록 DOM 순서로 정한다(z-index 안 씀)
  // 본문 → 덮개 → 시트(3열) → 서랍(1열). PC는 1열이 맨 앞(왼쪽 칸·Tab 순서), 덮개는 폰만
  const backdrop = phone && backdropCloses && <button type="button" className="toc-backdrop" onClick={closeAll} aria-label={tocOpen ? '목차 닫기' : '닫기'} />;
  const toc = (
    <aside className={`col col-1 col-scroll ${tocOpen ? 'toc-open' : ''}`} data-tour="toc" inert={mobileSolve || undefined}>
      <Toc
        title={snap.subject.name}
        subjectId={snap.subject.id}
        tree={tree}
        mastery={mastery}
        selectedId={selectedId}
        openIds={openIds}
        viewingId={tab === 'study' && tree.length > 0 ? activeUnit?.id ?? null : null}
        onSelect={(id) => guard(() => select(id))}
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

  // 도구 막대: PC는 머리줄 안에 그대로(display: contents), 폰은 내용 칸 아래 세 번째 줄 — 1행·내용·막대가 자기 칸만 쓴다
  const tools = (
    <div className="subject-tools">
      {/* 폰에서만 보인다: 아래 막대 맨 왼쪽 ☰ 목차 (PC는 1열이 늘 보임) */}
      <button type="button" className="toc-open-btn" onClick={() => { if (!tocOpen) closeSheet(); setTocOpen(!tocOpen); }} aria-expanded={tocOpen} aria-label={`목차 열기 (지금: ${selected?.label ?? '전체'})`} title={selected?.label ?? '전체'}>
        <Menu size={20} aria-hidden />
      </button>
      {/* 📒 개념 ↔ 오답노트를 버튼 하나로 오간다 (켜지면 오답노트) */}
      <button type="button" data-tour="notes" className={`magic-btn ${tab === 'notes' ? 'notes-on' : ''}`} aria-pressed={tab === 'notes'}
        onClick={() => guard(() => { setTocOpen(false); closeSheet(); setTab(tab === 'notes' ? 'study' : 'notes'); })}
        aria-label={tab === 'notes' ? '개념으로 돌아가기' : '오답노트 열기'}
        title={tab === 'notes' ? '📖 개념으로 돌아가기' : '📒 오답노트'}>
        {/* 지금 보는 쪽 책이 앞 (개념 = 파랑, 오답노트 = 빨강). 버튼 이름은 aria-label이 말한다 */}
        <img className="books-icon" src={tab === 'notes' ? '/icons/books-wrong.svg' : '/icons/books-concept.svg'} alt="" />
      </button>
      {/* 빈칸 채우기: PC는 📒 바로 오른쪽, 폰은 떠 있는 🎧 위(phone.css). 문제 푸는 중(답 확인·컨닝)에는 가리지 않는다. 그림이 켜짐/꺼짐을 보여 준다 */}
      <button type="button" data-tour="blank" className="magic-btn blank-btn" aria-pressed={blankMode} onClick={toggleBlank}
        aria-label="빈칸 채우기" title={blankMode ? '빈칸 채우기 끄기' : '빈칸 채우기: 개념의 핵심어를 가려요 (눌러서 확인)'}>
        <img className="blank-icon" src={blankMode ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" />
      </button>
      {/* PC: 📒는 🏠 바로 오른쪽, 나머지(🎧 · ⚔️ · ⚙️)는 오른쪽 끝 — 지금 어느 책을 보는지가 먼저라서 */}
      <span className="subject-spacer spacer-pc" />
      <span className="listen-host" ref={setListenHost} />
      <button data-tour="challenge" className={`magic-btn ${side.kind === 'solve' ? 'on' : ''}`} disabled={!tree.length}
        onClick={() => guard(() => { setTab('study'); setTocOpen(false); if (side.kind === 'solve') setSide({ kind: 'postit' }); else challenge(); })}
        aria-label="문제 도전: 지금 범위의 문제 풀기" title={tree.length ? '⚔️ 문제 도전: 목차에서 고른 범위(없으면 지금 단원)의 문제 풀기' : '목차가 생기면 문제를 풀 수 있어요'}>
        ⚔️
      </button>
    </div>
  );

  return (
    <SubjectViewContext.Provider value={{ canEdit, showNotes, setShowNotes: pickNotes, voice, showSources, blank: blankMode && !solvingQuiz.quiz && !peekQuiz }}>
    <div className={`subject ${mobileSolve ? 'has-solve' : ''} ${phonePeek ? 'phone-peek' : ''}`} style={{ '--text-scale': textScale } as CSSProperties}>
      <header className="subject-top">
        <button className="subject-back" onClick={() => guard(onHome)} aria-label="홈으로" title="홈으로"><Home size={18} aria-hidden /></button>
        {/* 맨 윗줄은 홈과 같다: 🏠 · 학기 · ⚙️. 학기를 바꾸면 그 학기 홈으로 (사용자 2026-11-25) */}
        <TermSelect value={subjectTerm(snap.subject)} onPick={(key) => guard(() => { saveTermPick(key); onHome(); })} />
        {/* 폰 머리줄용 빈칸(🏠 ↔ ⚙️). PC에선 📒 뒤 빈칸이 대신한다 */}
        <span className="subject-spacer spacer-phone" />
        {!phone && tools}
        <SettingsButton open={settingsOpen} onToggle={() => { setTocOpen(false); setSettingsOpen(!settingsOpen); }} />
      </header>
      {touring && tab === 'study' && tree.length > 0 && <SubjectTour onClose={() => setTouring(false)} />}

      <div className={`subject-grid mode-${mode}`}>
        {!phone && toc}

        {tab === 'notes' ? (
          <>
            <main className="col col-2 col-scroll" inert={(mobileSolve && !phonePeek) || undefined}>
              {peekQuiz ? <Reading snap={snap} units={readUnits} title={snap.subject.name} mastery={mastery} urls={urls} activeUnitId={peekQuiz.nodeId} focusUnitId={peekQuiz.nodeId} onActiveUnit={onActiveUnit} listenHost={null} highlightBlockIds={quizBlockIds(peekQuiz, snap.blocks)} />
                // 📒 오답노트에서 🔍를 누르면 2열이 문제 목록 대신 그 개념(누른 항목 비춤)
                : look && solvingQuiz.quiz ? <Reading snap={snap} units={readUnits} title={snap.subject.name} mastery={mastery} urls={urls} activeUnitId={solvingQuiz.quiz.nodeId} focusUnitId={solvingQuiz.quiz.nodeId} onActiveUnit={onActiveUnit} listenHost={null} highlightBlockIds={lookedBlockIds} /> : <Workbook snap={snap} units={unitsInScope(tree, selected ? [selected.id] : undefined)} title={`📒 ${selected?.label ?? snap.subject.name} 문제집`}
                picked={notePick} onPick={(q) => setNotePick(q.id)} />}
            </main>
            {backdrop}
            <aside className={`col col-scroll col-3 ${notePick ? 'solve-full' : 'sheet-idle'}`}>
              {notePick
                ? <QuizPanel key={notePick} snap={snap} unitIds={notesUnitIds} scopeTitle={selected?.label ?? '과목 전체'} title="📒 문제집" initialFilter="all" onlyIds={[notePick]}
                    onClose={() => setNotePick(null)} onConcept={goConcept} onCurrent={onCurrentQuiz} onPeek={setPeekQuiz} onLook={onLook} openBook={openBook} urls={urls} />
                : <p className="muted wb-hint">왼쪽에서 문제를 누르면 여기서 풀어요.</p>}
            </aside>
          </>
        ) : (
          <>
            {/* 풀이 패널은 항상 같은 자리에 두어 선택 기록과 연습장을 유지한다. */}
            {/* 포스트잇일 때는 2열이 3열 자리까지 차지하고 단원마다 그 옆에 포스트잇을 그린다 (스크롤·줄 맞춤 함께) */}
            <main data-tour="read" className={`col col-2 col-scroll ${inlinePostits ? 'with-postits' : ''} ${blur2 ? 'blurred' : ''}`} inert={(mobileSolve && !phonePeek) || undefined}>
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
                <Reading snap={snap} units={readUnits} title={readScope?.label ?? snap.subject.name} mastery={mastery} urls={urls}
                  highlightBlockIds={shownBlockIds} activeUnitId={activeUnit?.id ?? null} focusUnitId={peekQuiz?.nodeId ?? focusUnitId}
                  onActiveUnit={onActiveUnit} listenHost={tab === 'study' ? listenHost : null} scopeKey={selectedId ?? 'all'} scopeId={readScope?.id ?? null}
                  renderSide={inlinePostits ? (node) => <Postits snap={snap} unit={node} urls={urls} /> : undefined} />
              )}
            </main>
            {/* 폰: 고르기·설정은 아래에서 올라오는 시트, 풀기가 시작되면 화면 전체. 포스트잇만 있을 땐 숨김(단원 아래에 붙어 있다) */}
            {backdrop}
            {!inlinePostits && <aside className={`col col-scroll col-3 ${side.kind === 'postit' ? 'sheet-idle' : solveStarted ? 'solve-full' : 'sheet'}`}>{sidePanel}</aside>}
          </>
        )}
        {phone && toc}
        {/* 폰 🔍: 개념 화면 전체(펜툴 그대로)에서 풀던 문제로 돌아온다. 컨닝과 달리 시간·횟수 없음 — 내용 칸 아래쪽에 떠 있다 */}
        {look?.open && phonePeek && !peekQuiz && <button type="button" className="solve-peek-back" onClick={() => setLook({ ...look, open: false })}>문제로 돌아가기</button>}
      </div>
      {phone && tools}

      {/* ⚙️ 설정: PC는 오른쪽 위에 떠 있고, 폰은 1행 아래(내용·막대 칸)에서 올라오는 시트. 바깥을 누르면 닫힌다 */}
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
