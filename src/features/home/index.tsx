/**
 * 홈 — 맨 위 작은 흐린 학기 글자(‹ ›로 한 학기씩) + 그 학기 과목만 (사용자 2026-11-27, 설계 지도 H0~H3).
 *   PC: 과목 카드를 가로 한 줄로 늘어놓고 좌우로 넘긴다. 아래쪽은 비워 둔다(나중에 놀이 자리)
 *   폰: 세로 목록
 *   과목을 누르면 지난번에 보던 단원부터 열린다(학습 화면이 기억). 빨간 점 = 지금 수업 중
 *   내가 만든 과목에만 작은 ✎ → 그 과목 주인 판(달력 · 🪄 · 정보 · 공개 · 펜툴 · 🚩 · 순서 · 지우기, SubjectManage)
 *   ＋ 과목 추가(줄 맨 끝, PC 오른쪽 · 폰 아래) → 새 과목 만들기 · 🔍 공개 과목 담기 (AddSubject).
 *   아주대 계정이면 누구나 만든다(2026-12-08). 공개 과목은 담아야 홈에 뜬다 — 홈 = 내 과목 + 담은 과목
 *   맨 위(2026-12-11): 이어서 공부하기 카드 + 최근 7일 푼 문제(HomeToday), 과목 카드마다 진행 막대 · 다가오는 시험 D-day.
 *     숫자는 홈 요약(useHomeStats — 내 풀이 줄만, 과목 전체는 받지 않는다)에서 src/core로 센다
 * 🏠 · ⚙(설정 · 계정 · 로그아웃 · 관리자 화면)는 앱 셸이 그리는 왼쪽 줄에 있다 — 어느 화면이든 같은 1열 (2026-12-12, AppFrame).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Play, Plus, Users } from 'lucide-react';
import type { HomeScreenProps, LoginReason, SubjectTarget } from '../../app/contracts';
import { dday, liveSession, nextExam, subjectTerm, termKey, termLabel, termOfDate, type QuizTally, type Term } from '../../core';
import { queryKeys, useData, useSubjectCalendars } from '../../data/DataProvider';
import type { Subject, SubjectCalendar } from '../../types/schema';
import { Loading, Skel, SkelLines } from '../../ui';
import { tourSeen } from '../../ui/Tour';
import { HOME_EMPTY_TOUR_KEY, HOME_TOUR_KEY, HomeTour } from './HomeTour';
import { HomeToday } from './HomeToday';
import { saveLastSubject } from './today';
import { useHomeNumbers } from './useHomeNumbers';
import { SubjectManage } from './SubjectManage';
import { Groups } from './Groups';
import { FEATURES } from '../../app/features';
import { AddSubject } from './AddSubject';
import { useNow } from './useNow';
import { SubjectForm } from './SubjectForm';
import { TermForm } from './TermForm';
import { hasTodo, scheduleText } from './labels';
import { loadAddedTerms, loadTermPick, saveAddedTerm, saveTermPick, startTermPick, termList } from './term';
import './home.css';

/** 로그인 전 둘러보기에서 ＋ 과목 추가를 누를 때 로그인 팝업에 보일 말 — '보기'가 아니라 '추가'하러 온 사람이다 (2026-12-13) */
const ADD_NEEDS_LOGIN: LoginReason = {
  title: '로그인하면 과목을 추가할 수 있어요',
  text: `${FEATURES.magic ? '내 수업 과목을 만들거나 친구들이 공개한 과목을' : '친구들이 공개한 과목을'} 담으면 내 계정에 남아요. 같은 학교 학생인지 구글 계정으로 확인하고, 비밀번호는 받지 않아요.`,
};

/**
 * 과목 카드 위 띠: 빈 그라데이션 대신 과목 이름 첫 글자 + 과목 코드 · 교수 (2026-12-13, 덜 만든 것처럼 보였다).
 * 바탕 색은 과목마다 네 가지 중 하나 — 카드끼리 구별되게. 폰 세로 목록에서는 띠를 숨긴다(home.css)
 */
function initialOf(name: string): string {
  return Array.from(name.trim()).find((ch) => /[\p{L}\p{N}]/u.test(ch))?.toUpperCase() ?? '·';
}
function toneOf(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 4;
}
function CardBand({ subject }: { subject: Subject }) {
  const meta = [subject.code, subject.professor].filter(Boolean).join(' · ');
  return (
    <span className="hs-band" data-tone={toneOf(subject.id)} aria-hidden>
      <b className="hs-initial">{initialOf(subject.name)}</b>
      {meta && <small className="hs-meta">{meta}</small>}
    </span>
  );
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

/**
 * 다음 화면 데이터 미리 받기: 과목 카드에 마우스가 잠깐 머물거나 키보드로 닿으면 그 과목 전체(약 480kB)를 먼저 받아 둔다.
 * 화면 코드는 홈이 한가할 때 미리 받는데(App) 데이터는 누른 뒤에야 받기 시작해, 누르고 나서 뼈대 화면을 보는 시간이 그만큼 길었다.
 * - 과목 화면과 같은 캐시 키라 열 때 다시 받지 않는다(5분 안). 이미 받아 둔 과목이면 아무 요청도 안 한다
 * - 스쳐 지나가는 카드마다 받지 않게 0.12초 머물 때만, 터치는 뺀다(손가락으로 목록을 넘기다 닿는 것 — 폰 데이터를 아낀다)
 */
function usePrefetchSubject() {
  const port = useData();
  const client = useQueryClient();
  const timer = useRef(0);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const warm = (subjectId: string) => {
    cancel();
    timer.current = window.setTimeout(() => {
      void client.prefetchQuery({ queryKey: queryKeys.snapshot(subjectId), queryFn: () => port.getSnapshot(subjectId) });
    }, 120);
  };
  return { warm, cancel };
}

/**
 * 과목 카드 진행 막대: 전체 문제 중 맞은 만큼 O 색 · 틀린 만큼 X 색, 나머지(안 푼 것)는 빈 줄. 글자 %는 쓰지 않는다.
 * 문제가 없는 과목은 그리지 않는다
 */
function ProgressBar({ tally }: { tally: QuizTally | undefined }) {
  if (!tally?.total) return null;
  const { total, right, wrong } = tally;
  return (
    <span className="hs-bar" role="img" aria-label={`문제 ${total}개 중 ${right + wrong}개 풀었고 ${wrong}개 틀렸어요`}>
      <i className="o" style={{ width: `${(right / total) * 100}%` }} />
      <i className="x" style={{ width: `${(wrong / total) * 100}%` }} />
    </span>
  );
}

export function HomeScreen({ onOpen, onMagic, canEdit = true, userId, onAskLogin, notice, tourAgain = 0 }: HomeScreenProps) {
  // 카드 · 달력에 필요한 것만 한 번에. 과목 전체는 ✎ 관리 판을 열 때(아래) · 과목을 열 때만 받는다
  const { data: snapshots = [], isPending: pending } = useSubjectCalendars();
  // 남의 과목의 만든 사람 닉네임 (과목 행에 실려 온다 — 목록을 따로 받지 않는다)
  const subjectRows = snapshots.map((x) => x.subject);
  const ownerName = new Map(subjectRows.map((x) => [x.id, x.ownerName]));
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState(false);
  const [grouping, setGrouping] = useState(false);
  // 사용법 안내: auto = 처음 한 번(본 적 있으면 안 뜸) · asked = ⚙ ❔로 다시 보기 · off = 닫음
  const [tour, setTour] = useState<'auto' | 'asked' | 'off'>('auto');
  // 왼쪽 줄 ⚙ ❔ 사용법 다시 보기: 누른 횟수가 늘면 안내를 다시 띄운다 (그리는 중에 맞춘다 — effect로 하면 한 번 더 그린다)
  const [toursAsked, setToursAsked] = useState(tourAgain);
  if (tourAgain !== toursAsked) { setToursAsked(tourAgain); setTour('asked'); }
  const [manageId, setManageId] = useState<string | null>(null);
  const port = useData();
  const now = useNow(30_000);
  useEffect(() => { port.reportPresence({ view: '홈' }); }, [port]);

  // 학기: 처음엔 오늘이 속한 학기, 고른 학기는 이 브라우저에 기억
  const [addingTerm, setAddingTerm] = useState(false);
  const [addedTerms, setAddedTerms] = useState(loadAddedTerms);
  // 로그인 전 둘러보기(샘플)에는 과목 없는 기본 학기를 넣지 않는다
  const terms = termList(subjectRows, now, addedTerms, !onAskLogin);
  const [termPick, setTermPick] = useState<string | null>(loadTermPick);
  // 이번에 직접 넘겼나 — 지난번에 기억한 학기가 비었으면 오늘 학기부터 연다 (startTermPick)
  const [pickedNow, setPickedNow] = useState(false);
  const startPick = startTermPick(termPick, terms.map(termKey), new Set(subjectRows.map((x) => termKey(subjectTerm(x)))), pickedNow, pending);
  const picked = terms.findIndex((t) => termKey(t) === startPick);
  // 기억한 학기가 없거나 이제 넘길 수 없는 학기면 오늘 학기 (늘 들어 있다)
  const at = picked >= 0 ? picked : Math.max(0, terms.findIndex((t) => termKey(t) === termKey(termOfDate(now))));
  const term = terms[at]!;
  const older = terms[at + 1];
  const newer = at > 0 ? terms[at - 1] : undefined;
  const pickTerm = (key: string) => { setTermPick(key); saveTermPick(key); setPickedNow(true); };
  function addTerm(next: Term) {
    saveAddedTerm(next);
    setAddedTerms(loadAddedTerms());
    pickTerm(termKey(next));
    setAddingTerm(false);
  }

  const inTerm = snapshots.filter((x) => termKey(subjectTerm(x.subject)) === termKey(term));
  // 고치는 건 내 과목 · 함께 만드는 과목뿐 — 그룹 · 공개 과목은 관리자도 보기만 (서버도 404, 2026-12-12 역할 층)
  const mine = (x: SubjectCalendar) => canEdit && (!userId || x.subject.ownerId === userId || x.subject.myRole === 'editor');
  const { ref: rowRef, can: rowCan, page: rowPage } = useSideScroll([inTerm.length, canEdit, !!onAskLogin]);
  const prefetch = usePrefetchSubject();

  // 얼마나 했는지 · 어디서 이어 갈지 (useHomeNumbers) — 숫자도 맨 위 카드도 보고 있는 학기의 과목만.
  // 빈 학기에서 다른 학기 과목을 이어서 공부하기로 올리면 그 학기 문제집으로 가 버렸다 (2026-12-13) — 비면 아래 [과목 추가] 안내만
  const termIds = inTerm.map((x) => x.subject.id);
  const numbers = useHomeNumbers(termIds, now);
  const { summary, resume } = numbers;
  const resumeSubject = inTerm.find((x) => x.subject.id === resume?.subjectId)?.subject;
  const open = (target: SubjectTarget) => { saveLastSubject(target.subjectId); onOpen(target); };

  const addButton = (cls: string) => (
    <button className={cls} onClick={() => (onAskLogin ? onAskLogin(ADD_NEEDS_LOGIN) : setAdding(true))}><Plus size={16} aria-hidden /><span>과목 추가</span></button>
  );
  // 로그인 전 둘러보기에도 ＋ 과목 추가는 보인다 — 누르면 로그인을 받는다 (실제 과목으로 가는 문)
  const canAdd = canEdit || !!onAskLogin;

  // 사용법 안내: 과목이 하나도 없는 새 계정은 ＋ 과목 추가부터 짚는 짧은 안내 (보고 있는 학기가 비었을 때 ❔로 다시 봐도 이것)
  const emptyTour = !inTerm.length;
  // 로그인 전 둘러보기에는 저절로 띄우지 않는다 — 처음 온 사람의 첫 화면을 가리지 않게. 로그인한 뒤 처음 한 번 뜬다
  const autoTour = tour === 'auto' && !onAskLogin && !tourSeen(emptyTour ? HOME_EMPTY_TOUR_KEY : HOME_TOUR_KEY) && (!emptyTour || (!snapshots.length && canAdd));
  const touring = !pending && (tour === 'asked' || autoTour);

  return (
    <div className="home">
      <nav className="home-term" aria-label="학기">
        <button className="term-step" disabled={!older} onClick={() => older && pickTerm(termKey(older))} aria-label="앞 학기" title={older ? termLabel(older) : undefined}><ChevronLeft size={14} aria-hidden /></button>
        <span className="term-now" aria-live="polite">{termLabel(term)}</span>
        <button className="term-step" disabled={!newer} onClick={() => newer && pickTerm(termKey(newer))} aria-label="다음 학기" title={newer ? termLabel(newer) : undefined}><ChevronRight size={14} aria-hidden /></button>
        <button className="term-step term-add" onClick={() => setAddingTerm(true)}><Plus size={14} aria-hidden />학기 추가</button>
        {/* 자유 그룹 (2026-12-12 역할 층) — 로그인한 사람만. 발표판에서는 숨김 (app/features.ts) */}
        {FEATURES.groups && canEdit && !onAskLogin && <button className="term-step term-add" onClick={() => setGrouping(true)}><Users size={14} aria-hidden />그룹</button>}
      </nav>
      {notice}

      <main className="home-main">
        <HomeToday pending={pending && !snapshots.length} subject={resumeSubject} unit={numbers.resumeUnit} unitPending={!!resume?.unitId && numbers.pending}
          tally={numbers.resumeTally} summary={summary} statsPending={numbers.pending} pet={numbers.pet} onOpen={open} />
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
            {canAdd && addButton('home-add')}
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
                const owner = userId && x.subject.ownerId !== userId ? `과목 주인 · ${ownerName.get(id) ?? '익명'}` : undefined;
                const todo = mine(x) && FEATURES.magic && hasTodo(x, now);
                // 다가오는 시험까지 남은 날 (날짜가 정해진 시험만)
                const exam = nextExam(x.exams, now);
                const dd = exam ? dday(exam, now) : null;
                return (
                  <li key={id} className="hs-item">
                    <button className="hs-open" onClick={() => open({ subjectId: id })} title={owner}
                      onPointerEnter={(e) => { if (e.pointerType === 'mouse') prefetch.warm(id); }} onPointerLeave={prefetch.cancel} onFocus={() => prefetch.warm(id)} onBlur={prefetch.cancel}
                      aria-label={`${name} 학습 시작${live ? ', 지금 수업 중' : ''}${when ? ` (${when})` : ''}${exam && dd !== null ? `, ${exam.name} 시험 ${dd === 0 ? '오늘' : `${dd}일 전`}` : ''}`}>
                      <CardBand subject={x.subject} />
                      <span className="hs-body">
                        <span className="hs-name">{live && <i className="hs-live" aria-hidden />}<span>{name}</span></span>
                        {when && <small className="hs-sched">{when}</small>}
                        {numbers.pending ? <Skel h={6} w="100%" className="hs-bar-skel" /> : <ProgressBar tally={summary?.tallies.get(id)} />}
                      </span>
                      {exam && dd !== null && <b className="hs-dday" aria-hidden>{dd === 0 ? 'D-DAY' : `D-${dd}`}</b>}
                      <span className="hs-play" aria-hidden><Play size={13} /></span>
                    </button>
                    {mine(x) && (
                      <button className="hs-edit" onClick={() => setManageId(id)} aria-label={`${name} 고치기${todo ? ', 할 일 있음' : ''}`} title={`과목 관리: 달력 · ${FEATURES.magic ? '🪄 · ' : ''}정보 · 공개 · 펜툴 · 신고 · 순서 · 지우기`}>
                        <Pencil size={13} aria-hidden />{todo && <i className="hs-todo" aria-hidden />}
                      </button>
                    )}
                  </li>
                );
              })}
              {canAdd && <li className="hs-item hs-add-item">{addButton('hs-add')}</li>}
            </ul>
            <button className="hs-arrow" disabled={!rowCan.right} onClick={() => rowPage(1)} aria-label="다음 과목 보기"><ChevronRight size={20} aria-hidden /></button>
          </div>
        )}
      </main>

      {manageId && <SubjectManage subjectId={manageId} userId={userId} onClose={() => setManageId(null)} onMagic={onMagic} />}

      {touring && <HomeTour onClose={() => setTour('off')} canEdit={canEdit} guest={!!onAskLogin} empty={emptyTour} />}

      {FEATURES.groups && grouping && <Groups userId={userId} onClose={() => setGrouping(false)} />}

      {addingTerm && <TermForm terms={terms} now={now} onAdd={addTerm} onClose={() => setAddingTerm(false)} />}

      {/* [새 과목 만들기]는 🪄로 이어진다 — 발표판(P1)에서는 공개 과목 담기만 (FEATURES.magic, 2026-12-13) */}
      {adding && <AddSubject onClose={() => setAdding(false)} onCreate={FEATURES.magic ? () => { setAdding(false); setCreating(true); } : undefined} />}

      {FEATURES.magic && creating && (
        <SubjectForm defaultTerm={term} nextOrder={inTerm.length} onClose={() => setCreating(false)}
          onCreated={(id) => onMagic(id)} />
      )}
    </div>
  );
}

export { SubjectManage } from './SubjectManage';
