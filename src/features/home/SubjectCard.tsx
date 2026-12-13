/**
 * ✎ 과목 주인 판 — 홈 카드의 ✎ · 과목 안 ⚙ '과목 관리'(내 과목만)로 뜨는 팝업, 바깥을 누르면 닫힌다 (사용자 2026-11-27 · 12-08).
 *   머리줄: 과목 이름 · 🪄 마술봉 · 과목 정보 고치기 · 순서 ‹ › · 🗑 지우기 · 할 일이 있을 때만 🎙
 *   발표판(P1)에서는 🪄 · 🎙 · 달력의 할 일 · 녹음본 색을 숨긴다 (FEATURES.magic, 2026-12-13 — 전사본은 🪄로만 반영된다)
 *   그 아래: 공개 신청 · 펜툴 스위치(공개는 신청 → 관리자 승인, 2026-12-08), 수업 시간 · D-day, 한 달 달력
 *   그 아래: 함께 만드는 사람 · 그룹 (People, 2026-12-12 역할 층) — 발표판에서는 숨김 (app/features.ts, 2026-12-13)
 *   맨 아래: 들어온 🚩 신고 · 공유 신청이 있을 때만 (QuizInbox)
 * 함께 만드는 사람에게는 🪄 · 달력 · 사람 목록 · 신고만 — 정보 · 순서 · 지우기 · 공개 · 펜툴은 주인 일이라 숨긴다(서버도 404)
 *   날짜를 누르면 판 오른쪽(폰은 달력 아래)에 그 날 하루(DayPanel)
 * 예전 홈 2열 과목 카드 · 관리 모드를 이 판 하나로 옮겼다. 할 일은 글 목록이 아니라 달력 칸 색으로만.
 * 🎙는 녹음 앱을 켜는 걸 잊지 않게 하는 버튼: 수업 15분 전부터 깜빡 → "녹음 시작했어요" → 끝나면 "전사본 넣기 N".
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import type { HomeScreenProps } from '../../app/contracts';
import { FEATURES } from '../../app/features';
import { calendarDay, dday, isoDate, liveSession, nextExam, pendingTranscripts, sessionTodo, sessionsBetween, termRange, TRANSCRIPT_TODO_DAYS } from '../../core';
import { useData, useRefreshSubject, useSubjectCalendars } from '../../data/DataProvider';
import type { IsoDate, SubjectSnapshot } from '../../types/schema';
import { Button, Modal, OnOff, useToast } from '../../ui';
import { QuizInbox } from './QuizInbox';
import { DayPanel } from './DayPanel';
import { PUBLISH_TEXT, publishState } from './publishState';
import { People } from './People';
import { SubjectForm } from './SubjectForm';
import { DAYS, scheduleText } from './labels';

const pad = (n: number) => String(n).padStart(2, '0');

/** 달력 색 뜻 (작은 범례). 그 달에 나온 것만 보인다 */
const LEGEND = [
  { key: 'cls', label: '수업' },
  { key: 'extra', label: '보강' },
  { key: 'past', label: '지난 수업' },
  { key: 'todo', label: '할 일' },
  { key: 'got', label: '녹음본' },
  { key: 'off', label: '휴강' },
  { key: 'exam', label: '시험' },
  { key: 'today', label: '오늘' },
] as const;
type LegendKey = (typeof LEGEND)[number]['key'];

/** 한 달 달력: 예정 수업(테두리) · 보강(점) · 지난 수업(흐린 바탕) · 할 일(주황: 녹음 확인 · 일주일 안 전사본) · 녹음본 들어옴(초록) · 휴강(취소선) · 시험(빨강 + D-day) · 오늘(동그라미)
 *  녹음본 · 할 일 색은 넣을 수 있는 사람(관리 모드)에게만. 열람자·공부 모드에선 할 수 없는 일이라 수업일·시험·휴강만 */
function MonthCalendar({ snap, now, selected, onDay, canEdit }: { snap: SubjectSnapshot; now: Date; selected?: IsoDate; onDay: (date: IsoDate) => void; canEdit: boolean }) {
  // 처음엔 이번 달, 학기 밖이면 학기 첫 달
  const { start, end } = termRange(snap.subject);
  const today = isoDate(now);
  const first = today < start || today > end ? start : today;
  const [ym, setYm] = useState(() => ({ y: Number(first.slice(0, 4)), m: Number(first.slice(5, 7)) }));
  const monthStart = new Date(ym.y, ym.m - 1, 1);
  const days = new Date(ym.y, ym.m, 0).getDate();
  const from = `${ym.y}-${pad(ym.m)}-01`;
  const to = `${ym.y}-${pad(ym.m)}-${pad(days)}`;
  const sessions = sessionsBetween(snap.subject, snap.classEvents, from, to);
  const examOn = new Map(snap.exams.filter((e) => e.date).map((e) => [isoDate(new Date(e.date!)), e]));
  const move = (d: number) => setYm(({ y, m }) => { const x = new Date(y, m - 1 + d, 1); return { y: x.getFullYear(), m: x.getMonth() + 1 }; });

  const cells: (IsoDate | null)[] = [...Array(monthStart.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => `${ym.y}-${pad(ym.m)}-${pad(i + 1)}`)];
  const seen = new Set<LegendKey>();
  const buttons = cells.map((date, i) => {
    if (!date) return <span key={`b${i}`} />;
    const day = calendarDay(snap, sessions, date, now);
    // 바탕 색은 하나만: 할 일 > 녹음본 들어옴 > 지난 수업 > 예정 수업(테두리)
    const todo = canEdit && FEATURES.magic && day.todo;
    const got = canEdit && FEATURES.magic && !todo && day.got;
    const past = day.cls && day.past && !todo && !got;
    const exam = examOn.get(date);
    const dd = exam ? dday(exam, now) : null;
    const isToday = date === today;
    const marks: [LegendKey, boolean][] = [['cls', day.cls && !day.past && !todo], ['extra', day.extra], ['past', past], ['todo', todo], ['got', got], ['off', day.off], ['exam', !!exam], ['today', isToday]];
    for (const [k, on] of marks) if (on) seen.add(k);
    const cls = ['cal-day', day.cls ? 'cls' : '', day.extra ? 'extra' : '', past ? 'past' : '', todo ? 'todo' : '', got ? 'got' : '', day.off ? 'off' : '', exam ? 'exam' : '', isToday ? 'today' : '', date === selected ? 'sel' : ''].join(' ');
    const label = [`${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`, isToday && '오늘', day.cls && (day.extra ? '보강' : '수업'), past && '지난 수업', got && '녹음본 들어옴', todo && '할 일 있음', day.off && '휴강', exam && `${exam.name} 시험${dd !== null && dd >= 0 ? ` D-${dd}` : ''}`].filter(Boolean).join(', ');
    return (
      <button key={date} className={cls} onClick={() => onDay(date)} aria-label={label} title={label}>
        <span>{Number(date.slice(8))}</span>
        {exam && <em>{exam.name}{dd !== null && dd >= 0 ? <><br />D-{dd}</> : null}</em>}
      </button>
    );
  });
  return (
    <div className="cal" aria-label={`${snap.subject.name} ${ym.m}월 달력`}>
      <div className="cal-head">
        <button onClick={() => move(-1)} aria-label="지난달"><ChevronLeft size={14} aria-hidden /></button>
        <span>{ym.y === now.getFullYear() ? '' : `${ym.y}년 `}{ym.m}월</span>
        <button onClick={() => move(1)} aria-label="다음 달"><ChevronRight size={14} aria-hidden /></button>
      </div>
      <div className="cal-grid">
        {DAYS.map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {buttons}
      </div>
      {seen.size > 0 && (
        <ul className="cal-legend" aria-label="달력 색 뜻">
          {LEGEND.filter((x) => seen.has(x.key)).map((x) => (
            <li key={x.key} title={x.key === 'todo' ? `녹음 시작 확인 · 끝난 지 ${TRANSCRIPT_TODO_DAYS}일 안 된 수업의 전사본 넣기` : undefined}>
              <i className={`cal-key ${x.key}`} aria-hidden />{x.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 공개 · 펜툴 — 공개는 주인이 신청하고 관리자가 승인한다(2026-12-08). 관리자가 내린 과목(잠김)은 신청 못 한다(서버도 403).
 *  상태는 점 색 + 글(비공개 · 신청 중 · 공개됨 · 반려됨 · 관리자가 내림), 버튼은 상태에 맞는 한 가지 (2026-12-13) */
function OwnerSwitches({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // 공개 상태는 과목 목록(짧게 새로 받음 · 창으로 돌아오면 다시 받음) 쪽을 먼저 본다 — 다른 계정에서 승인 · 반려한 것이 바로 보이게
  const fresh = useSubjectCalendars().data?.find((x) => x.subject.id === snap.subject.id)?.subject;
  const s = fresh ?? snap.subject;
  const state = publishState(s);
  const text = PUBLISH_TEXT[state];
  async function run(f: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try { const done = await f(); await client.invalidateQueries(); toast(done); }
    catch (e) { toast((e as { userMessage?: string }).userMessage ?? '바꾸지 못했어요. 다시 시도해 주세요.', 'error'); }
    finally { setBusy(false); }
  }
  const act = () => {
    if (state === 'off' || state === 'rejected') void run(async () => ((await port.requestPublish(s.id, true)).published ? `${s.name}: 공개했어요` : `${s.name}: 공개 신청했어요. 관리자가 승인하면 공개돼요`));
    else if (state === 'on') void run(async () => { await port.updateSubject(s.id, { published: false }); return `${s.name}: 나만 보게 바꿨어요`; });
    else if (state === 'wait') void run(async () => { await port.requestPublish(s.id, false); return `${s.name}: 공개 신청을 취소했어요`; });
  };
  return (
    <div className="mg-switches">
      <span className="mg-sw" title={text.tip}>
        공개<b className={`mg-pub ${state}`}><i className={`mg-dot ${state}`} aria-hidden />{text.label}</b>
        {text.action && <Button size="small" variant="ghost" disabled={busy} onClick={act}>{text.action}</Button>}
      </span>
      <span className="mg-sw" title="켜면 친구도 펜툴을 써요. 장을 다시 반영해도 펜 표시는 이어져요">펜툴<OnOff label="친구 펜툴" on={s.penEnabled === true} onChange={(on) => void run(async () => { await port.updateSubject(s.id, { penEnabled: on }); return on ? `${s.name}: 친구도 펜을 써요` : `${s.name}: 펜을 막았어요`; })} /></span>
      {state === 'rejected' && <p className="mg-pub-note" role="status">관리자가 공개 신청을 받지 않았어요. 내용을 고친 뒤 다시 신청할 수 있어요.</p>}
    </div>
  );
}

/** 🎙 녹음 알림 버튼: 할 일이 있을 때만 보인다 */
function RecordButton({ snap, now, onDay }: { snap: SubjectSnapshot; now: Date; onDay: (date: IsoDate) => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const live = liveSession(snap, now);
  const todo = live ? sessionTodo(snap, live, now) : null;
  const pending = pendingTranscripts(snap, now);

  async function started() {
    const date = isoDate(now);
    const prev = snap.lectures.find((l) => l.date === date);
    try {
      await port.saveLectureSession({ id: prev?.id, subjectId: snap.subject.id, date, liveScratchpad: prev?.liveScratchpad ?? '', transcriptText: prev?.transcriptText ?? '', recording: 'started' });
      await refresh(snap.subject.id);
      toast('녹음 중으로 표시했어요. 수업이 끝나면 전사본을 넣어 주세요.');
    } catch { toast('저장하지 못했어요.', 'error'); }
  }

  if (live && todo === 'start-recording') return <button className="rec-btn blink" onClick={() => void started()} title="녹음 앱을 켰으면 눌러 주세요">🎙 녹음 시작했어요</button>;
  if (live && todo === 'recording') return <button className="rec-btn on" onClick={() => onDay(live.date)} title="오늘 수업">● 녹음 중</button>;
  if (pending.length) return <button className="rec-btn wait" onClick={() => onDay(pending[pending.length - 1]!.date)} title={pending.map((x) => x.date).join(', ')}>🎙 전사본 넣기 {pending.length}</button>;
  return null;
}

export function SubjectCard({ snap, now, onClose, onMagic, onMove, canPrev, canNext, onDelete, owner = true, userId }: {
  snap: SubjectSnapshot; now: Date; onClose: () => void;
  /** 내가 주인인가 (아니면 함께 만드는 사람 — 주인 일 버튼을 숨긴다) */
  owner?: boolean;
  userId?: string;
  /** 🪄 마술봉 */
  onMagic: HomeScreenProps['onMagic'];
  /** 순서 ‹ ›: 내 과목끼리 한 칸 앞(-1) · 뒤(1) */
  onMove: (dir: -1 | 1) => void; canPrev: boolean; canNext: boolean;
  /** 🗑 — 묻는 창은 홈이 띄운다 */
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState<IsoDate | null>(null);
  const subjectId = snap.subject.id;
  const name = snap.subject.name;
  const exam = nextExam(snap.exams, now);
  const dd = exam ? dday(exam, now) : null;
  const openDay = (date: IsoDate) => setDay((d) => (d === date ? null : date));

  const actions = (
    <div className="mg-head">
      {FEATURES.magic && <button className="mg-edit" onClick={() => onMagic(subjectId)} aria-label="🪄 마술봉" title="🪄 마술봉: 자료를 넣고 AI로 채우기"><span aria-hidden>🪄</span></button>}
      {owner && (
        <>
          <button className="mg-edit" onClick={() => setEditing(true)} aria-label="과목 정보 고치기" title="과목 정보 고치기"><Pencil size={15} aria-hidden /></button>
          <span className="mg-order">
            <button className="mg-edit" disabled={!canPrev} onClick={() => onMove(-1)} aria-label="순서 앞으로" title="순서 앞으로"><ChevronLeft size={16} aria-hidden /></button>
            <button className="mg-edit" disabled={!canNext} onClick={() => onMove(1)} aria-label="순서 뒤로" title="순서 뒤로"><ChevronRight size={16} aria-hidden /></button>
          </span>
          <button className="mg-edit mg-del" onClick={onDelete} aria-label={`${name} 지우기`} title="과목 지우기"><Trash2 size={15} aria-hidden /></button>
        </>
      )}
      {/* 그 날 하루가 열려 있으면 거기에 같은 버튼이 있다 */}
      {FEATURES.magic && !day && <RecordButton snap={snap} now={now} onDay={openDay} />}
    </div>
  );

  // 과목 정보 고치기 창은 판 밖(형제)에 둔다 — 안에 두면 그 창을 닫을 때 판도 같이 닫힌다(dialog close가 위로 전해짐)
  return (
    <>
      <Modal open title={name} onClose={onClose} aside={actions} closeButton>
        <div className={`mg-panel ${day ? 'with-day' : ''}`}>
          <div className="mg-main">
            {owner && <OwnerSwitches snap={snap} />}
            <p className="mg-line">
              {scheduleText(snap.subject.schedule) || '수업 시간 없음'}
              {exam && <> · <b className="mg-dday">{exam.name} {dd === null ? '날짜 미정' : dd === 0 ? 'D-DAY' : `D-${dd}`}</b></>}
            </p>
            <MonthCalendar snap={snap} now={now} selected={day ?? undefined} onDay={openDay} canEdit />
          </div>
          {day && <DayPanel key={day} snap={snap} date={day} now={now} onClose={() => setDay(null)} />}
        </div>
        {(FEATURES.coMakers || (FEATURES.groups && owner)) && <People subject={snap.subject} owner={owner} userId={userId} onLeft={onClose} />}
        <QuizInbox subjectId={subjectId} />
      </Modal>
      {editing && <SubjectForm snap={snap} onClose={() => setEditing(false)} />}
    </>
  );
}
