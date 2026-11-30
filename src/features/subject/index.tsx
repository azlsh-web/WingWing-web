/** 과목 화면. 개념과 문제집은 같은 목차로 이동한다. */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, Home } from 'lucide-react';
import type { SubjectScreenProps } from '../../app/contracts';
import { buildTree, computeMastery, currentExam, examUnits, findNode, unitsInScope, withExamQuizzes } from '../../core';
import { useAssetUrls, useData, useSubjectSnapshot } from '../../data/DataProvider';
import { isPetVoice, type Id, type PetVoice, type QuizFormat } from '../../types/schema';
import { Button, TreeCheck } from '../../ui';
import { Workbook } from './quiz/Workbook';
import { MyQuizMaker } from './quiz/MyQuizMaker';
import { unitsWithContent } from './notes/content';
import { Reading, type ScrollCommand } from './notes/Reading';
import { Toc } from './notes/Toc';
import { MagicPanel } from './magic/MagicPanel';
import { SUBJECT_TOUR_KEY, SubjectTour } from './Tour';
import { tourSeen } from '../../ui/Tour';
import { useUploads } from './magic/uploads';
import { SubjectViewContext, loadBlankMode, saveBlankMode, loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveShowNotes, saveShowSources, saveTextScale, saveVoice } from './notes/view';
import { SettingsButton, SettingsPanel } from './notes/PetMenu';
import { setBgm, setSoundSet } from './sound/audio';
import { Rail } from './Rail';
import './subject.css';
import './phone.css';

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
  const { data: rawSnap, isError, refetch } = useSubjectSnapshot(target.subjectId);
  const exams = rawSnap?.exams;
  const nodes = rawSnap?.nodes;
  const exam = exams ? currentExam(exams) : undefined;
  const examUnitIds = useMemo(() => nodes && exams && exam?.scopeNodeIds.length ? new Set(examUnits(nodes, exams, exam)) : undefined, [nodes, exams, exam]);
  const snap = useMemo(() => rawSnap && withExamQuizzes(rawSnap, examUnitIds), [rawSnap, examUnitIds]);
  const urls = useAssetUrls(target.subjectId);
  // 관리 화면 🪄에서 넣은 파일 처리가 아직 돌고 있으면 1열 아래에 진행 상황을 보여 준다
  const uploads = useUploads(target.subjectId).filter((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'saving');
  const [tab, setTab] = useState<'study' | 'notes'>(() => target.view ?? (target.quiz || target.challenge ? 'notes' : 'study'));
  const [workbookOpened, setWorkbookOpened] = useState(tab === 'notes');
  const [activeUnitId, setActiveUnitId] = useState<Id | null>(() => target.nodeId ?? loadLastUnit(target.subjectId));
  const [workbookUnitId, setWorkbookUnitId] = useState<Id | null>(null);
  const [scrollCmd, setScrollCmd] = useState<ScrollCommand>(() => ({ unitId: activeUnitId, align: 'start', nonce: 0 }));
  const [workbookScroll, setWorkbookScroll] = useState<ScrollCommand>(() => ({ unitId: target.nodeId ?? null, align: 'start', nonce: 0 }));
  const [lookBlockId, setLookBlockId] = useState<Id>();
  const [make, setMake] = useState<{ scopeIds: Id[]; format: QuizFormat | null } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  useEffect(() => { setBgm(tab === 'notes' ? 'solve' : 'read'); return () => setBgm(null); }, [tab]);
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
  useEffect(() => {
    if (!phone || !tocOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setTocOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [phone, tocOpen]);
  // ☰ 목차를 열면 지금 보는 단원 줄에 초점 — 키보드로 바로 옮겨 간다
  useEffect(() => {
    if (!tocOpen) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>('.col-1.toc-open .toc-row.on .toc-label, .col-1.toc-open .toc-all')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [tocOpen]);
  const tree = useMemo(() => (nodes ? buildTree(nodes) : []), [nodes]);
  const blocks = rawSnap?.blocks;
  const revisions = rawSnap?.revisions;
  const readUnits = useMemo(() => blocks && revisions ? unitsWithContent(unitsInScope(tree), blocks, revisions, voice) : [], [tree, blocks, revisions, voice]);
  const mastery = useMemo(() => (snap ? computeMastery(tree, snap.quizzes, snap.attempts) : new Map()), [snap, tree]);
  const [listenHost, setListenHost] = useState<HTMLElement | null>(null);
  // 처음 들어오면 한 번 사용법 안내 (내용이 있는 과목에서만)
  const [touring, setTouring] = useState(() => !tourSeen(SUBJECT_TOUR_KEY));
  const onActiveUnit = useCallback((id: Id) => { setActiveUnitId(id); saveLastUnit(target.subjectId, id); }, [target.subjectId]);
  // 접속 상태: 관리 화면에 "지금 ○○ · 단원 · 개념/문제 보는 중"
  const viewingId = tab === 'notes' ? workbookUnitId : activeUnitId;
  const presenceUnit = snap?.nodes.find((n) => n.id === viewingId)?.label;
  const presenceView = tab === 'notes' ? '문제집' : '개념';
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
  const inWorkbook = tab === 'notes';
  function jump(id: Id | null) {
    if (phone) setTocOpen(false);
    setMake(null);
    if (inWorkbook) {
      setWorkbookScroll((prev) => ({ unitId: id, align: 'start', nonce: prev.nonce + 1 }));
    } else {
      setLookBlockId(undefined);
      setScrollCmd((prev) => ({ unitId: id, align: 'start', nonce: prev.nonce + 1 }));
    }
  }

  function openWorkbook() {
    setWorkbookOpened(true);
    setTab('notes');
  }

  function openConcept() {
    setMake(null);
    setLookBlockId(undefined);
    setScrollCmd((prev) => ({ unitId: activeUnitId ?? workbookUnitId, align: 'start', nonce: prev.nonce + 1 }));
    setTab('study');
  }

  const toggleWorkbook = () => {
    if (phone) setTocOpen(false);
    if (inWorkbook) openConcept();
    else openWorkbook();
  };
  const help = () => { setSettingsOpen(false); openConcept(); setTouring(true); };
  const openSettings = () => { if (phone) setTocOpen(false); setSettingsOpen(!settingsOpen); };
  const makeUnits = make?.scopeIds.length ? unitsInScope(tree, make.scopeIds).filter((unit) => !examUnitIds || examUnitIds.has(unit.id)) : [];
  const makeFirst = make?.scopeIds[0] ? findNode(tree, make.scopeIds[0])?.label : undefined;
  const makeTitle = make && makeFirst && !tree.every((node) => make.scopeIds.includes(node.id))
    ? makeFirst + (make.scopeIds.length > 1 ? ` 외 ${make.scopeIds.length - 1}곳` : '') : snap.subject.name;
  const settingsPanel = (
    <SettingsPanel onTheme={(t) => onPrefs?.({ theme: t })} petOn={showNotes} onPetOn={pickNotes} voice={voice} voicesHere={voicesHere} onVoice={pickVoice} showSources={showSources} onSources={pickSources}
      textScale={textScale} onTextScale={pickScale} onHelp={help} onClose={() => setSettingsOpen(false)} account={account} />
  );

  const settingsButton = <SettingsButton className="rail-btn" open={settingsOpen} onToggle={openSettings} />;
  const rail = (
    <Rail phone={phone} tocOpen={tocOpen} blank={blankMode} notes={inWorkbook} onHome={onHome}
      onToc={() => { setSettingsOpen(false); setTocOpen((open) => !open); }}
      onBlank={() => { setSettingsOpen(false); if (inWorkbook) openConcept(); toggleBlank(); }}
      onNotes={() => { setSettingsOpen(false); toggleWorkbook(); }}
      listenSlot={setListenHost} settings={settingsButton} />
  );

  const toc = tocOpen && (
    <aside className="col col-1 col-scroll toc-open">
      <Toc
        title={snap.subject.name}
        subjectId={snap.subject.id}
        tree={tree}
        mastery={mastery}
        selectedId={null}
        openIds={NO_IDS}
        viewingId={viewingId}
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
  return (
    <SubjectViewContext.Provider value={{ canEdit, showNotes, setShowNotes: pickNotes, voice, showSources, blank: blankMode && !lookBlockId }}>
    <div className="subject" style={{ '--text-scale': textScale } as CSSProperties}>
      {!phone && rail}
      {touring && !inWorkbook && tree.length > 0 && <SubjectTour onClose={() => setTouring(false)} />}

      <div className="subject-grid">
        {toc}
        {workbookOpened && (
          <main className="col col-2 col-scroll" hidden={!inWorkbook || !!make}>
            <Workbook snap={snap} units={readUnits} title={snap.subject.name} urls={urls} me={me}
              active={inWorkbook && !make} scrollCmd={workbookScroll} onActiveUnit={setWorkbookUnitId} initialFilter={target.quiz}
              onLook={(unitId, blockId) => {
                setLookBlockId(blockId);
                setScrollCmd((prev) => ({ unitId, blockId, align: 'center', nonce: prev.nonce + 1 }));
                setTab('study');
              }}
              onMake={(format) => {
                const unitId = workbookUnitId ?? readUnits[0]?.node.id;
                if (unitId) setMake({ scopeIds: [unitId], format });
              }} />
          </main>
        )}
        {inWorkbook && make && (
          <main className="col col-2 col-scroll">
            <div className="read"><MyQuizMaker snap={snap} units={makeUnits} scopeTitle={makeTitle} format={make.format}
              scopeControl={<TreeCheck tree={tree} value={make.scopeIds} label="문제 만들기 범위" onChange={(scopeIds) => setMake({ ...make, scopeIds })} />}
              onClose={() => setMake(null)} /></div>
          </main>
        )}
        {!inWorkbook && (
          <main data-tour="read" className="col col-2 col-scroll">
            {lookBlockId && <div className="notes-back-bar">
              <Button size="small" variant="ghost" onClick={openWorkbook}><ArrowLeft size={15} aria-hidden /> 문제집으로</Button>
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
              <Reading snap={snap} units={readUnits} title={snap.subject.name} mastery={mastery} urls={urls} onActiveUnit={onActiveUnit}
                highlightBlockIds={lookBlockId ? [lookBlockId] : undefined} activeUnitId={activeUnitId}
                scrollCmd={scrollCmd} listenHost={listenHost} scopeKey={snap.subject.id} />
            )}
          </main>
        )}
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
