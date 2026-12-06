/**
 * 홈 — 맨 위 작은 흐린 학기 글자(‹ ›로 한 학기씩) + 그 학기 과목만 (사용자 2026-11-27, 설계 지도 H0~H3).
 *   PC: 과목 카드를 가로 한 줄로 늘어놓고 좌우로 넘긴다. 아래쪽은 비워 둔다(나중에 놀이 자리)
 *   폰: 세로 목록
 *   과목을 누르면 지난번에 보던 단원부터 열린다(학습 화면이 기억). 빨간 점 = 지금 수업 중
 *   내가 만든 과목에만 작은 ✎ → 그 과목 관리 판(달력 · 🪄 · 정보 · 순서 · 지우기, SubjectCard)
 *   ＋ 과목 추가는 만들기 권한이 있을 때만, 줄 맨 끝(PC 오른쪽 · 폰 아래)
 * 홈에는 ⌂ · ⚙ · 계정 칸이 없다 — 설정 · 로그아웃 · 개발자 화면은 과목 안 ⚙에서.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Play, Plus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import type { HomeScreenProps } from '../../app/contracts';
import { clockNow, liveSession, subjectTerm, termKey, termLabel, termOfDate, type Term } from '../../core';
import { useData, useSubjectCalendars, useSubjectSnapshot } from '../../data/DataProvider';
import type { SubjectCalendar } from '../../types/schema';
import { Button, Loading, Modal, Skel, SkelLines, useToast } from '../../ui';
import { tourSeen } from '../../ui/Tour';
import { HOME_TOUR_KEY, HomeTour } from './HomeTour';
import { SubjectCard } from './SubjectCard';
import { SubjectForm } from './SubjectForm';
import { TermForm } from './TermForm';
import { hasTodo, scheduleText } from './labels';
import { loadAddedTerms, loadTermPick, saveAddedTerm, saveTermPick, termList } from './term';
import './home.css';

function useNow(ms: number) {
  const [now, setNow] = useState(() => clockNow());
  useEffect(() => { const t = window.setInterval(() => setNow(clockNow()), ms); return () => window.clearInterval(t); }, [ms]);
  return now;
}

/** PC 가로 줄: 넘칠 때만 ‹ › 화살표, 세로 휠도 옆으로 넘긴다. 폰(세로 목록)에서는 넘칠 일이 없어 아무것도 안 한다 */
function useSideScroll(deps: unknown[]) {
  const ref = useRef<HTMLUListElement>(null);
  const [can, setCan] = useState({ left: false, right: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setCan({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
    const wheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener('scroll', check, { passive: true });
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener('scroll', check); el.removeEventListener('wheel', wheel); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps -- 과목 수가 바뀔 때 다시 잰다
  const page = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return { ref, can, page };
}

export function HomeScreen({ onOpen, onMagic, canEdit = true, userId }: HomeScreenProps) {
  // 카드 · 달력에 필요한 것만 한 번에. 과목 전체는 ✎ 관리 판을 열 때(아래) · 과목을 열 때만 받는다
  const { data: snapshots = [], isPending: pending } = useSubjectCalendars();
  // 남의 과목의 만든 사람 닉네임 (과목 행에 실려 온다 — 목록을 따로 받지 않는다)
  const subjectRows = snapshots.map((x) => x.subject);
  const ownerName = new Map(subjectRows.map((x) => [x.id, x.ownerName]));
  const [creating, setCreating] = useState(false);
  const [touring, setTouring] = useState(() => !tourSeen(HOME_TOUR_KEY));
  const [manageId, setManageId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SubjectCalendar | null>(null);
  const [busy, setBusy] = useState(false);
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);
  useEffect(() => { port.reportPresence({ view: '홈' }); }, [port]);

  // 학기: 처음엔 오늘이 속한 학기, 고른 학기는 이 브라우저에 기억
  const [addingTerm, setAddingTerm] = useState(false);
  const [addedTerms, setAddedTerms] = useState(loadAddedTerms);
  const terms = termList(subjectRows, now, addedTerms);
  const [termPick, setTermPick] = useState<string | null>(loadTermPick);
  const picked = terms.findIndex((t) => termKey(t) === termPick);
  // 기억한 학기가 없거나 이제 넘길 수 없는 학기면 오늘 학기 (늘 들어 있다)
  const at = picked >= 0 ? picked : Math.max(0, terms.findIndex((t) => termKey(t) === termKey(termOfDate(now))));
  const term = terms[at]!;
  const older = terms[at + 1];
  const newer = at > 0 ? terms[at - 1] : undefined;
  const pickTerm = (key: string) => { setTermPick(key); saveTermPick(key); };
  function addTerm(next: Term) {
    saveAddedTerm(next);
    setAddedTerms(loadAddedTerms());
    pickTerm(termKey(next));
    setAddingTerm(false);
  }

  const inTerm = snapshots.filter((x) => termKey(subjectTerm(x.subject)) === termKey(term));
  // 고치는 건 내 과목뿐 — 남이 공개한 과목은 개발자 모드에서도 보기만 (서버도 404)
  const mine = (x: SubjectCalendar) => canEdit && (!userId || x.subject.ownerId === userId);
  const myInTerm = inTerm.filter(mine);
  // 관리 판(달력 · 과목 정보 · 목차)은 과목 전체가 필요하다
  const { data: manageSnap } = useSubjectSnapshot(manageId);
  const myAt = manageId ? myInTerm.findIndex((x) => x.subject.id === manageId) : -1;
  const { ref: rowRef, can: rowCan, page: rowPage } = useSideScroll([inTerm.length, canEdit]);

  // 순서는 내 과목끼리만 줄 세운다(서버가 남의 과목 순서를 받지 않는다)
  async function move(dir: -1 | 1) {
    const ids = myInTerm.map((x) => x.subject.id);
    const j = myAt + dir;
    if (myAt < 0 || j < 0 || j >= ids.length) return;
    [ids[myAt], ids[j]] = [ids[j]!, ids[myAt]!];
    try { await port.reorderSubjects(ids); await client.invalidateQueries(); }
    catch { toast('순서를 저장하지 못했어요.', 'error'); }
  }

  async function removeSubject(snap: SubjectCalendar) {
    setBusy(true);
    try {
      await port.deleteSubject(snap.subject.id);
      setManageId(null);
      await client.invalidateQueries();
      toast(`${snap.subject.name} 과목을 지웠어요.`);
      setDeleting(null);
    } catch {
      toast('과목을 지우지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const addButton = (cls: string) => (
    <button className={cls} onClick={() => setCreating(true)}><Plus size={16} aria-hidden /><span>과목 추가</span></button>
  );

  return (
    <div className="home">
      <nav className="home-term" aria-label="학기">
        <button className="term-step" disabled={!older} onClick={() => older && pickTerm(termKey(older))} aria-label="앞 학기" title={older ? termLabel(older) : undefined}><ChevronLeft size={14} aria-hidden /></button>
        <span className="term-now" aria-live="polite">{termLabel(term)}</span>
        <button className="term-step" disabled={!newer} onClick={() => newer && pickTerm(termKey(newer))} aria-label="다음 학기" title={newer ? termLabel(newer) : undefined}><ChevronRight size={14} aria-hidden /></button>
        <button className="term-step term-add" onClick={() => setAddingTerm(true)}><Plus size={14} aria-hidden />학기 추가</button>
      </nav>

      <main className="home-main">
        {pending && !snapshots.length && (
          // 과목 카드 모양 네 장 — 띠 + 이름 · 시간 줄 (실제 카드 .hs-item 크기 그대로)
          <Loading what="과목" className="hs-wrap hs-skel">
            <ul className="hs-list" aria-hidden>
              {Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="hs-item"><span className="hs-skel-card"><Skel h={64} w="100%" className="hs-skel-band" /><span className="hs-body"><SkelLines n={2} /></span></span></li>
              ))}
            </ul>
          </Loading>
        )}
        {!pending && !inTerm.length && (
          <div className="home-empty">
            <p>{termLabel(term)} 과목이 없어요</p>
            {canEdit && addButton('home-add')}
          </div>
        )}
        {inTerm.length > 0 && (
          <div className="hs-wrap">
            <button className="hs-arrow" disabled={!rowCan.left} onClick={() => rowPage(-1)} aria-label="앞 과목 보기"><ChevronLeft size={20} aria-hidden /></button>
            <ul className="hs-list" ref={rowRef} aria-label={`${termLabel(term)} 과목`}>
              {inTerm.map((x) => {
                const { id, name, schedule } = x.subject;
                const live = !!liveSession(x, now);
                const when = scheduleText(schedule);
                const owner = userId && x.subject.ownerId !== userId ? `만든 사람 · ${ownerName.get(id) ?? '익명'}` : undefined;
                const todo = mine(x) && hasTodo(x, now);
                return (
                  <li key={id} className="hs-item">
                    <button className="hs-open" onClick={() => onOpen({ subjectId: id })} title={owner}
                      aria-label={`${name} 학습 시작${live ? ', 지금 수업 중' : ''}${when ? ` (${when})` : ''}`}>
                      <span className="hs-band" aria-hidden />
                      <span className="hs-body">
                        <span className="hs-name">{live && <i className="hs-live" aria-hidden />}<span>{name}</span></span>
                        {when && <small className="hs-sched">{when}</small>}
                      </span>
                      <span className="hs-play" aria-hidden><Play size={13} /></span>
                    </button>
                    {mine(x) && (
                      <button className="hs-edit" onClick={() => setManageId(id)} aria-label={`${name} 고치기${todo ? ', 할 일 있음' : ''}`} title="달력 · 🪄 마술봉 · 과목 정보 · 순서 · 지우기">
                        <Pencil size={13} aria-hidden />{todo && <i className="hs-todo" aria-hidden />}
                      </button>
                    )}
                  </li>
                );
              })}
              {canEdit && <li className="hs-item hs-add-item">{addButton('hs-add')}</li>}
            </ul>
            <button className="hs-arrow" disabled={!rowCan.right} onClick={() => rowPage(1)} aria-label="다음 과목 보기"><ChevronRight size={20} aria-hidden /></button>
          </div>
        )}
      </main>

      {manageSnap && (
        <SubjectCard key={manageSnap.subject.id} snap={manageSnap} now={now} onClose={() => setManageId(null)} onMagic={onMagic}
          onMove={(dir) => void move(dir)} canPrev={myAt > 0} canNext={myAt >= 0 && myAt < myInTerm.length - 1} onDelete={() => setDeleting(manageSnap)} />
      )}

      <Modal open={!!deleting} title="과목을 지울까요?" onClose={() => !busy && setDeleting(null)}
        actions={<>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>취소</Button>
          <Button variant="danger" disabled={busy} onClick={() => deleting && void removeSubject(deleting)}>{busy ? '지우는 중…' : '영구히 지우기'}</Button>
        </>}>
        <p><strong>{deleting?.subject.name}</strong>의 목차·설명·포스트잇·문제·풀이 기록·자료·달력이 모두 지워져요. 되돌릴 수 없어요.</p>
      </Modal>

      {touring && !pending && inTerm.length > 0 && <HomeTour onClose={() => setTouring(false)} canEdit={canEdit} />}

      {addingTerm && <TermForm terms={terms} onAdd={addTerm} onClose={() => setAddingTerm(false)} />}

      {creating && (
        <SubjectForm defaultTerm={term} nextOrder={inTerm.length} onClose={() => setCreating(false)}
          onCreated={(id) => onMagic(id)} />
      )}
    </div>
  );
}
