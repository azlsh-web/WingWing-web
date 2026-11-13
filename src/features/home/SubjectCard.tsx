/**
 * 홈 2열 과목 카드 (한 줄에 하나, 1열 순서대로).
 *   1줄: 과목명 · ✏️(마우스 올리면) · 할 일이 있을 때만 🎙 · ▶ 학습 시작 · 🪄(반영 대기 수)
 *   2줄: 수업일 · 가장 가까운 시험 D-day
 *   3줄: 한 달 달력(일정 관리: 수업일 · 할 일 · 휴강 · 시험) | 자료 관리(칸별 파일 수 · 반영 대기 · 단원 수, 누르면 3열 🪄)
 * 학습 통계는 나중에 (지금은 자료를 받아 구조에 맞게 보여 주는 데 집중).
 * 🎙는 녹음 앱을 켜는 걸 잊지 않게 하는 버튼: 수업 15분 전부터 깜빡 → "녹음 시작했어요" → 끝나면 "전사본 넣기 N".
 */
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Play } from 'lucide-react';
import type { HomeScreenProps } from '../../app/contracts';
import { dday, isoDate, liveSession, nextExam, pendingTranscripts, progressUnitId, sessionTodo, sessionsBetween, termRange, unappliedLectures } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { IsoDate, SubjectSnapshot } from '../../types/schema';
import { useToast } from '../../ui';
import { SubjectForm } from './SubjectForm';
import { DAYS, scheduleText } from './labels';

export type HomeSide = { kind: 'magic' | 'day'; subjectId: string; date?: IsoDate } | null;

const pad = (n: number) => String(n).padStart(2, '0');

/** 한 달 달력: 수업일(테두리) · 할 일(주황) · 휴강(취소선) · 시험(빨강 + D-day) */
function MonthCalendar({ snap, now, selected, onDay }: { snap: SubjectSnapshot; now: Date; selected?: IsoDate; onDay: (date: IsoDate) => void }) {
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
  return (
    <div className="cal" aria-label={`${snap.subject.name} ${ym.m}월 달력`}>
      <div className="cal-head">
        <button onClick={() => move(-1)} aria-label="지난달"><ChevronLeft size={14} aria-hidden /></button>
        <span>{ym.y === now.getFullYear() ? '' : `${ym.y}년 `}{ym.m}월</span>
        <button onClick={() => move(1)} aria-label="다음 달"><ChevronRight size={14} aria-hidden /></button>
      </div>
      <div className="cal-grid">
        {DAYS.map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {cells.map((date, i) => {
          if (!date) return <span key={`b${i}`} />;
          const list = sessions.filter((x) => x.date === date);
          const live = list.filter((x) => !x.cancelled);
          const todo = live.some((x) => sessionTodo(snap, x, now));
          const off = list.length > 0 && !live.length;
          const exam = examOn.get(date);
          const dd = exam ? dday(exam, now) : null;
          const cls = ['cal-day', live.length ? 'cls' : '', todo ? 'todo' : '', off ? 'off' : '', exam ? 'exam' : '', date === today ? 'today' : '', date === selected ? 'sel' : ''].join(' ');
          const label = [`${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`, live.length && '수업', todo && '할 일 있음', off && '휴강', exam && `${exam.name} 시험${dd !== null && dd >= 0 ? ` D-${dd}` : ''}`].filter(Boolean).join(', ');
          return (
            <button key={date} className={cls} onClick={() => onDay(date)} aria-label={label} title={label}>
              <span>{Number(date.slice(8))}</span>
              {exam && <em>{exam.name}{dd !== null && dd >= 0 ? <><br />D-{dd}</> : null}</em>}
            </button>
          );
        })}
      </div>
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

export function SubjectCard({ snap, now, side, onSide, onOpen, flash, canEdit = true }: {
  snap: SubjectSnapshot; now: Date; side: HomeSide; onSide: (s: HomeSide) => void; onOpen: HomeScreenProps['onOpen']; flash: boolean;
  /** 열람자는 보기만: ✏️·🎙·🪄·자료 관리 없음, 달력 날짜는 눌러도 열지 않는다 */
  canEdit?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const subjectId = snap.subject.id;
  const waiting = snap.materials.filter((m) => !m.appliedAt).length + unappliedLectures(snap.lectures).length;
  const on = (kind: 'magic') => side?.kind === kind && side.subjectId === subjectId;
  const toggle = (kind: 'magic') => onSide(on(kind) ? null : { kind, subjectId });
  const count = (kind: string) => snap.materials.filter((m) => m.kind === kind).length;
  const transcripts = snap.lectures.filter((l) => l.transcriptText.trim()).length;
  const units = snap.nodes.filter((n) => n.kind === 'unit').length;
  const exam = nextExam(snap.exams, now);
  const dd = exam ? dday(exam, now) : null;
  const openDay = (date: IsoDate) => canEdit && onSide(side?.kind === 'day' && side.subjectId === subjectId && side.date === date ? null : { kind: 'day', subjectId, date });

  return (
    <section id={`card-${subjectId}`} className={`mg-card ${flash ? 'flash' : ''}`} aria-label={snap.subject.name}>
      <header className="mg-head">
        <h2 title={snap.subject.name}>{snap.subject.name}</h2>
        {canEdit && <button className="mg-edit" onClick={() => setEditing(true)} aria-label="과목 정보 고치기" title="과목 정보 고치기"><Pencil size={15} aria-hidden /></button>}
        <span className="mg-spacer" />
        {canEdit && <RecordButton snap={snap} now={now} onDay={openDay} />}
        <button className="icon-btn primary" onClick={() => onOpen({ subjectId, nodeId: progressUnitId(snap) })} aria-label="학습 시작" title="학습 시작"><Play size={16} aria-hidden /></button>
        {canEdit && <button className={`icon-btn ${on('magic') ? 'on' : ''}`} onClick={() => toggle('magic')} aria-pressed={on('magic')}
          aria-label="마술봉: 자료 넣고 목차·설명 채우기" title="🪄 자료 넣고 목차·설명 채우기">
          🪄{waiting > 0 && <span className="icon-badge">{waiting}</span>}
        </button>}
      </header>
      <p className="mg-line">
        {scheduleText(snap.subject.schedule) || '수업 시간 없음'}
        {exam && <> · <b className="mg-dday">{exam.name} {dd === null ? '날짜 미정' : dd === 0 ? 'D-DAY' : `D-${dd}`}</b></>}
      </p>
      <div className="mg-body">
        <MonthCalendar snap={snap} now={now} selected={side?.kind === 'day' && side.subjectId === subjectId ? side.date : undefined} onDay={openDay} />
        {canEdit && <button className={`mg-mat ${on('magic') ? 'on' : ''}`} onClick={() => toggle('magic')} aria-pressed={on('magic')} title="자료 관리: 🪄에서 넣고 반영해요">
          <span className="mg-mat-row"><span>📘 교재 <b>{count('textbook')}</b></span><span>📄 강의노트 <b>{count('slides')}</b></span><span>📝 기출 <b>{count('past-exam')}</b></span><span>📎 기타 <b>{count('other')}</b></span><span>🎙 전사본 <b>{transcripts}</b></span></span>
          <span className="mg-mat-state">
            {waiting > 0 ? <em>🪄 반영 대기 {waiting}</em> : snap.materials.length + transcripts > 0 ? <span className="ok">✓ 모두 반영됨</span> : <span className="muted">아직 자료가 없어요 — 눌러서 넣기</span>}
            <span className="muted"> · 목차 단원 {units}개</span>
          </span>
        </button>}
      </div>
      {editing && <SubjectForm snap={snap} onClose={() => setEditing(false)} />}
    </section>
  );
}
