/**
 * 홈 — 학기 → 과목으로 좁혀 간다 (아주BB처럼).
 *   맨 위: 학기 선택
 *   1열: 그 학기 과목 (상태 점: 빨강 깜빡 = 수업 중, 주황 = 전사본 대기 + 오른쪽 대기 수). ✏️로 순서 옮기기·지우기. 누르면 2열이 그 카드로
 *        관리 모드가 아니면 1열이 전부: 과목에 마우스를 올리면 수업 시간과 ▶ 학습 시작이 그 줄에 뜬다 (달력은 관리용이라 뺀다)
 *   2열: 과목 카드를 1열 순서대로 한 줄에 하나 (관리 모드만). 아니면 준비 중 안내
 *   3열: 평소 비어 있고, 누르면 그 날 하루 · 🪄 (학습 통계는 나중에)
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Pencil, Play, Plus, Settings, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import type { HomeScreenProps } from '../../app/contracts';
import { clockNow, compareTermDesc, liveSession, pendingTranscripts, subjectTerm, termKey, termLabel, termOfDate, type Term } from '../../core';
import { useAllSnapshots, useData } from '../../data/DataProvider';
import type { SubjectSnapshot } from '../../types/schema';
import { Button, Modal, useToast } from '../../ui';
import { tourSeen } from '../../ui/Tour';
import { DayPanel } from './DayPanel';
import { HOME_TOUR_KEY, HomeTour } from './HomeTour';
import { SubjectCard, type HomeSide } from './SubjectCard';
import { SubjectForm } from './SubjectForm';
import { scheduleText } from './labels';
import { DEMO_NAME, createDemoSubject } from './demo';
import './home.css';

function useNow(ms: number) {
  const [now, setNow] = useState(() => clockNow());
  useEffect(() => { const t = window.setInterval(() => setNow(clockNow()), ms); return () => window.clearInterval(t); }, [ms]);
  return now;
}

const TERM_KEY = 'wingwing:term';
const loadTerm = (): string | null => { try { return localStorage.getItem(TERM_KEY); } catch { return null; } };

export function HomeScreen({ onOpen, renderMagic, canEdit = true, settings }: HomeScreenProps) {
  const { snapshots, pending } = useAllSnapshots();
  const [creating, setCreating] = useState(false);
  const [touring, setTouring] = useState(() => !tourSeen(HOME_TOUR_KEY));
  const presencePort = useData();
  useEffect(() => { presencePort.reportPresence({ view: '홈' }); }, [presencePort]);
  const [side, setSide] = useState<HomeSide>(null);
  // ⚙️ 안 ✨ 새 기능을 누르면 설정을 닫는다 (WhatsNew가 보내는 신호)
  useEffect(() => {
    const shut = () => setSide((s) => (s?.kind === 'settings' ? null : s));
    window.addEventListener('wingwing:close-settings', shut);
    return () => window.removeEventListener('wingwing:close-settings', shut);
  }, []);
  const [managing, setManaging] = useState(false);
  const [deleting, setDeleting] = useState<SubjectSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [order, setOrder] = useState<string[] | null>(null); // 끄는 동안의 임시 순서
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);
  const flashTimer = useRef<number | undefined>(undefined);

  // 학기: 기본은 오늘이 속한 학기, 고른 학기는 이 브라우저에 기억
  const current = termOfDate(now);
  const terms = new Map<string, Term>([[termKey(current), current]]);
  for (const x of snapshots) { const t = subjectTerm(x.subject); terms.set(termKey(t), t); }
  const termList = [...terms.values()].sort(compareTermDesc);
  const [termPick, setTermPick] = useState<string | null>(loadTerm);
  const term = (termPick && terms.get(termPick)) || current;
  const pickTerm = (key: string) => { setTermPick(key); setSide(null); try { localStorage.setItem(TERM_KEY, key); } catch { /* 기억 못 해도 지금은 쓴다 */ } };

  const inTerm = snapshots.filter((x) => termKey(subjectTerm(x.subject)) === termKey(term));
  const list = order ? order.flatMap((id) => inTerm.filter((x) => x.subject.id === id)) : inTerm;
  const sideSnap = side ? snapshots.find((x) => x.subject.id === side.subjectId) : undefined;

  function pick(id: string) {
    document.getElementById(`card-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setFlashId(id);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashId(null), 1500);
  }

  async function saveOrder(ids: string[]) {
    try { await port.reorderSubjects(ids); await client.invalidateQueries(); }
    catch { toast('순서를 저장하지 못했어요.', 'error'); }
    finally { setOrder(null); }
  }
  // 순서 옮기기: ⠿를 누른 채 위아래로 끌면 그 줄이 손가락·마우스를 따라 자리를 바꾸고, 놓으면 저장
  const listRef = useRef<HTMLUListElement>(null);
  const dragOffset = useRef(0);
  function onGripDown(e: ReactPointerEvent, id: string) {
    e.preventDefault();
    const li = (e.currentTarget as HTMLElement).closest('li');
    dragOffset.current = e.clientY - (li?.getBoundingClientRect().top ?? e.clientY);
    setDragId(id);
    setOrder(inTerm.map((x) => x.subject.id));
  }
  useEffect(() => {
    if (!dragId) return;
    const move = (e: PointerEvent) => {
      const ul = listRef.current;
      if (!ul) return;
      // 끄는 줄의 가운데가 다른 줄의 가운데를 넘으면 자리를 바꾼다
      const rows = [...ul.querySelectorAll<HTMLElement>('li[data-id]')];
      const center = e.clientY - dragOffset.current + (rows[0]?.offsetHeight ?? 0) / 2;
      const others = rows.filter((r) => r.dataset.id !== dragId);
      let at = others.findIndex((r) => center < r.getBoundingClientRect().top + r.offsetHeight / 2);
      if (at < 0) at = others.length;
      const ids = others.map((r) => r.dataset.id!);
      ids.splice(at, 0, dragId);
      setOrder((prev) => (prev && prev.join() === ids.join() ? prev : ids));
    };
    const up = () => { const ids = order; setDragId(null); if (ids) void saveOrder(ids); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [dragId, order]); // eslint-disable-line react-hooks/exhaustive-deps -- 끄는 동안의 순서로 저장
  function onHandleKey(e: KeyboardEvent, id: string) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const ids = inTerm.map((x) => x.subject.id);
    const i = ids.indexOf(id);
    const j = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void saveOrder(ids);
  }

  async function makeDemo() {
    setBusy(true);
    try {
      const id = await createDemoSubject(port);
      await client.invalidateQueries();
      pickTerm(termKey(current));
      window.setTimeout(() => pick(id), 300);
      toast('체험 과목을 만들었어요. ▶로 들어가 보세요.');
    } catch (e) {
      toast(e instanceof Error ? e.message : '체험 과목을 만들지 못했어요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeSubject(snap: SubjectSnapshot) {
    setBusy(true);
    try {
      await port.deleteSubject(snap.subject.id);
      if (side?.subjectId === snap.subject.id) setSide(null);
      await client.invalidateQueries();
      toast(`${snap.subject.name} 과목을 지웠어요.`);
      setDeleting(null);
    } catch {
      toast('과목을 지우지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="home">
      <header className="home-top">
        <span className="home-brand">WingWing</span>
        <select className="term-select" aria-label="학기" value={termKey(term)} onChange={(e) => pickTerm(e.target.value)}>
          {termList.map((t) => <option key={termKey(t)} value={termKey(t)}>{termLabel(t)}</option>)}
        </select>
        <span className="home-spacer" />
        <button className="home-help" data-tour="home-help" onClick={() => setTouring(true)} aria-label="사용법 다시 보기" title="사용법 다시 보기">❔</button>
        {settings && (
          <button className={`home-gear ${side?.kind === 'settings' ? 'on' : ''}`} data-tour="settings" onClick={() => setSide(side?.kind === 'settings' ? null : { kind: 'settings', subjectId: '' })}
            aria-pressed={side?.kind === 'settings'} aria-label="설정" title="설정: 사용법 · 계정"><Settings size={18} aria-hidden /></button>
        )}
      </header>

      <aside className="home-side" aria-label="내 과목">
        <div className="side-head">
          <h2 className="side-title">내 과목</h2>
          {canEdit && inTerm.length > 0 && (managing
            ? <Button size="small" variant="primary" onClick={() => setManaging(false)}>완료</Button>
            : <button className="side-edit" onClick={() => setManaging(true)} aria-label="과목 순서 옮기기·지우기" title="순서 옮기기 · 지우기"><Pencil size={14} aria-hidden /></button>)}
        </div>
        <ul className={`side-list ${dragId ? 'sorting' : ''}`} ref={listRef}>
          {list.map((x) => {
            const live = !!liveSession(x, now);
            // 전사본 대기는 넣을 수 있는 사람(관리 모드)에게만 알린다
            const waiting = canEdit ? pendingTranscripts(x, now).length : 0;
            return (
              <li key={x.subject.id} data-id={x.subject.id} className={dragId === x.subject.id ? 'dragging' : ''}>
                {managing && <button className="side-grip" aria-label={`${x.subject.name} 순서 옮기기 (끌거나 위·아래 화살표)`} onPointerDown={(e) => onGripDown(e, x.subject.id)} onKeyDown={(e) => onHandleKey(e, x.subject.id)}><GripVertical size={14} aria-hidden /></button>}
                {canEdit ? (
                  <button className="side-row" onClick={() => pick(x.subject.id)} title={x.subject.name}>
                    {(live || waiting > 0) && <i className={`side-dot ${live ? 'live' : 'wait'}`} aria-label={live ? '수업 중' : '전사본 대기'} />}
                    <span className="side-name">{x.subject.name}</span>
                    {waiting > 0 && <em className="side-count" aria-label={`전사본 대기 ${waiting}개`}>{waiting}</em>}
                  </button>
                ) : (
                  // 관리 모드가 아니면 줄 하나가 곧 입구: 마우스를 올리면 수업 시간과 ▶가 뜬다
                  <button className="side-row side-go" onClick={() => onOpen({ subjectId: x.subject.id })}
                    aria-label={`${x.subject.name} 학습 시작${scheduleText(x.subject.schedule) ? ` (${scheduleText(x.subject.schedule)})` : ''}`}>
                    {live && <i className="side-dot live" aria-label="수업 중" />}
                    <span className="side-text">
                      <span className="side-name">{x.subject.name}</span>
                      {scheduleText(x.subject.schedule) && <small className="side-sched">{scheduleText(x.subject.schedule)}</small>}
                    </span>
                    <span className="side-play" aria-hidden><Play size={13} /></span>
                  </button>
                )}
                {managing && <button className="side-del" onClick={() => setDeleting(x)} aria-label={`${x.subject.name} 지우기`} title="과목 지우기"><Trash2 size={15} aria-hidden /></button>}
              </li>
            );
          })}
        </ul>
        {canEdit && <Button variant="ghost" className="side-add" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />과목 추가</Button>}
        {canEdit && !snapshots.some((x) => x.subject.name === DEMO_NAME) && (
          <Button variant="ghost" className="side-demo" disabled={busy} onClick={() => void makeDemo()} title="모든 기능을 확인할 수 있게 예시 데이터를 채운 과목을 만들어요">
            {busy ? '체험 과목 만드는 중…' : '🧪 체험 과목 만들기'}
          </Button>
        )}
      </aside>

      <Modal open={!!deleting} title="과목을 지울까요?" onClose={() => !busy && setDeleting(null)}
        actions={<>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>취소</Button>
          <Button variant="danger" disabled={busy} onClick={() => deleting && void removeSubject(deleting)}>{busy ? '지우는 중…' : '영구히 지우기'}</Button>
        </>}>
        <p><strong>{deleting?.subject.name}</strong>의 목차·설명·포스트잇·문제·풀이 기록·자료·달력이 모두 지워져요. 되돌릴 수 없어요.</p>
      </Modal>

      <main className="home-main">
        {pending && !snapshots.length && <p className="muted" role="status">불러오는 중…</p>}
        {!pending && !inTerm.length && (
          <div className="home-empty">
            <h2>{termLabel(term)} 과목이 없어요</h2>
            <p className="muted">과목을 만들고 🪄에서 교재·강의노트를 넣으면 목차와 설명이 채워져요.</p>
            {canEdit && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />과목 추가</Button>}
          </div>
        )}
        {canEdit ? list.map((x) => (
          <SubjectCard key={x.subject.id} snap={x} now={now} side={side} onSide={setSide} onOpen={onOpen} flash={flashId === x.subject.id} canEdit={canEdit} />
        )) : inTerm.length > 0 && (
          // 처음 온 사람이 어디서 시작할지 바로 알게: 입구(1열)를 가리키고, 공사 중 안내는 작게 뒤로
          <div className="home-hint">
            <p className="home-hint-main">
              <span className="home-hint-arrow" aria-hidden><span className="wide">←</span><span className="narrow">↑</span></span>
              <span><span className="wide">왼쪽</span><span className="narrow">위</span>에서 과목을 눌러 시작하세요</span>
            </p>
            <p className="muted">지난번에 보던 단원부터 이어서 열려요.</p>
            <p className="home-soon muted">🚧 내 과목 만들기·자료 관리는 곧 열려요.</p>
          </div>
        )}
      </main>

      <aside className={`home-col3 col-scroll ${side ? 'sheet' : ''}`} aria-label="자세히">
        {side?.kind === 'settings' && settings && (
          <section className="home-settings" aria-label="설정">
            <div className="panel-head"><strong>⚙️ 설정</strong><button className="st-close" onClick={() => setSide(null)} aria-label="설정 닫기">✕</button></div>
            {settings(() => { setSide(null); setTouring(true); })}
          </section>
        )}
        {sideSnap && side?.kind === 'magic' && renderMagic(sideSnap.subject.id, () => setSide(null), (nodeId) => onOpen({ subjectId: sideSnap.subject.id, nodeId }))}
        {sideSnap && side?.kind === 'day' && side.date && <DayPanel key={side.date} snap={sideSnap} date={side.date} now={now} onClose={() => setSide(null)} />}
      </aside>

      {touring && !pending && inTerm.length > 0 && <HomeTour onClose={() => setTouring(false)} canEdit={canEdit} />}

      {creating && (
        <SubjectForm defaultTerm={term} nextOrder={inTerm.length} onClose={() => setCreating(false)}
          onCreated={(id) => { window.setTimeout(() => pick(id), 300); setSide({ kind: 'magic', subjectId: id }); }} />
      )}
    </div>
  );
}
