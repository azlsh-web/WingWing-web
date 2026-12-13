/**
 * ✎ 과목 관리 판: 달력에서 고른 그 날 하루 (PC는 달력 오른쪽, 폰은 아래).
 * 수업 시간 · 할 일(녹음 시작 확인 / 전사본 넣기 · 녹음 없음) · 휴강으로 · 시간 바꾸기, 빈 날 · 휴강한 날은 보강 추가(기본 시각 = 그 과목 수업 시간).
 * 발표판(P1)에서는 녹음 · 전사본 할 일을 숨긴다 (FEATURES.magic — 전사본은 숨긴 🪄로만 반영된다, 2026-12-13).
 */
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FEATURES } from '../../app/features';
import { isoDate, sessionTodo, sessionsBetween, weekOf, type Session } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { IsoDate, SubjectSnapshot } from '../../types/schema';
import { Button, TimeSelect, useToast } from '../../ui';
import { canAddExtra, extraDefault } from './extraTime';
import { DAYS } from './labels';

function TimeEdit({ start, end, label, onSave, onCancel }: { start: string; end: string; label: string; onSave: (s: string, e: string) => void; onCancel: () => void }) {
  const [s, setS] = useState(start);
  const [e, setE] = useState(end);
  return (
    <div className="day-time">
      <TimeSelect label={`${label} 시작`} value={s} onChange={(v) => { setS(v); if (e <= v) setE(v.replace(/^(\d+)/, (h) => String(Math.min(23, Number(h) + 1)).padStart(2, '0'))); }} />
      <span aria-hidden>→</span>
      <TimeSelect label={`${label} 끝`} value={e} after={s} onChange={setE} />
      <Button size="small" variant="primary" onClick={() => onSave(s, e)}>저장</Button>
      <Button size="small" variant="ghost" onClick={onCancel}>취소</Button>
    </div>
  );
}

export function DayPanel({ snap, date, now, onClose }: { snap: SubjectSnapshot; date: IsoDate; now: Date; onClose: () => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null); // 시간 바꾸는 중인 수업(시작 시각) 또는 'extra'
  const fileInput = useRef<HTMLInputElement>(null);
  const subjectId = snap.subject.id;
  const sessions = sessionsBetween(snap.subject, snap.classEvents, date, date);
  const lecture = snap.lectures.find((l) => l.date === date);
  const d = new Date(`${date}T00:00`);
  const week = weekOf(snap.subject, date);
  const extra = extraDefault(snap.subject.schedule, sessions, d.getDay());

  async function run(work: () => Promise<unknown>, done: string) {
    try { await work(); await refresh(subjectId); toast(done); setEditing(null); }
    catch (e) { toast(e instanceof Error ? e.message : '저장하지 못했어요.', 'error'); }
  }
  const saveLecture = (patch: { transcriptText?: string; recording?: 'started' | 'none' }) =>
    port.saveLectureSession({ id: lecture?.id, subjectId, date, liveScratchpad: lecture?.liveScratchpad ?? '', transcriptText: patch.transcriptText ?? lecture?.transcriptText ?? '', recording: patch.recording ?? lecture?.recording });

  async function readTranscript(file: File | undefined) {
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name) && !file.type.startsWith('text/')) { toast('전사본은 .txt 파일로 넣어 주세요.', 'error'); return; }
    const text = await file.text();
    await run(() => saveLecture({ transcriptText: text }), '전사본을 넣었어요. 🪄 마술봉에서 반영할 수 있어요.');
  }

  const changeTime = (x: Session, s: string, e: string) => run(
    () => x.extra || x.changed
      ? port.saveClassEvent({ id: x.eventId, subjectId, date, kind: x.extra ? 'extra' : 'change', startTime: s, endTime: e })
      : port.saveClassEvent({ subjectId, date, kind: 'change', startTime: s, endTime: e }),
    '수업 시간을 바꿨어요.',
  );

  return (
    <section className="day" aria-label="그 날 수업">
      <header className="panel-head">
        {/* 과목 이름은 ✎ 판 제목에 있으니 날짜만 */}
        <strong>{Number(date.slice(5, 7))}/{Number(date.slice(8))}({DAYS[d.getDay()]}){week ? ` · ${week}주차` : ''}</strong>
        <button className="panel-x" onClick={onClose} aria-label="닫기"><X size={16} aria-hidden /></button>
      </header>

      {sessions.length === 0 && <p className="muted">수업이 없는 날이에요.</p>}

      {sessions.map((x) => {
        const todo = FEATURES.magic ? sessionTodo(snap, x, now) : null;
        const past = x.date < isoDate(now) || (x.date === isoDate(now) && todo === 'transcript');
        return (
          <div key={x.startTime + x.eventId} className={`day-sess ${x.cancelled ? 'off' : ''} ${todo ? 'todo' : ''}`}>
            <div className="day-time-line">
              <b>{x.startTime}–{x.endTime}</b>
              {x.extra && <span className="tag">보강</span>}
              {x.changed && <span className="tag">시간 바뀜</span>}
              {x.cancelled && <span className="tag">휴강</span>}
            </div>

            {!x.cancelled && !FEATURES.magic && !past && <div className="day-todo"><span className="muted">예정</span></div>}
            {!x.cancelled && FEATURES.magic && (
              <div className="day-todo">
                {todo === 'start-recording' && <><span>녹음 앱을 켜고 눌러 주세요</span><Button size="small" variant="primary" onClick={() => void run(() => saveLecture({ recording: 'started' }), '녹음 중으로 표시했어요.')}>🎙 녹음 시작했어요</Button></>}
                {todo === 'recording' && <span>● 녹음 중 · 끝나면 전사본을 넣어 주세요</span>}
                {todo === 'transcript' && (
                  <>
                    <span>할 일: 전사본 넣기</span>
                    <Button size="small" variant="primary" onClick={() => fileInput.current?.click()}>파일 넣기</Button>
                    <Button size="small" variant="ghost" onClick={() => void run(() => saveLecture({ recording: 'none' }), '이번 수업은 녹음 없음으로 표시했어요.')}>녹음 없음</Button>
                  </>
                )}
                {!todo && lecture?.transcriptText.trim() && <span>✓ 전사본 받음 {lecture.appliedAt ? '· 반영됨' : '· 🪄 마술봉에서 반영 대기'}</span>}
                {!todo && !lecture?.transcriptText.trim() && lecture?.recording === 'none' && <span className="muted">녹음 없음 <button className="link" onClick={() => void run(() => saveLecture({ recording: 'started' }), '다시 전사본을 기다려요.')}>되돌리기</button></span>}
                {!todo && !past && !lecture && <span className="muted">예정</span>}
              </div>
            )}

            {editing === x.startTime
              ? <TimeEdit start={x.startTime} end={x.endTime} label="수업" onSave={(s, e) => void changeTime(x, s, e)} onCancel={() => setEditing(null)} />
              : (
                <div className="day-actions">
                  {x.cancelled
                    ? <button className="link" onClick={() => void run(() => port.deleteClassEvent(x.eventId!), '휴강을 취소했어요.')}>휴강 취소</button>
                    : x.extra
                      ? <><button className="link" onClick={() => setEditing(x.startTime)}>시간 바꾸기</button><button className="link" onClick={() => void run(() => port.deleteClassEvent(x.eventId!), '보강을 지웠어요.')}>보강 지우기</button></>
                      : <><button className="link" onClick={() => void run(() => port.saveClassEvent({ subjectId, date, kind: 'cancel' }), '휴강으로 표시했어요.')}>휴강으로</button><button className="link" onClick={() => setEditing(x.startTime)}>시간 바꾸기</button>{x.changed && <button className="link" onClick={() => void run(() => port.deleteClassEvent(x.eventId!), '원래 시간으로 돌렸어요.')}>원래 시간으로</button>}</>}
                </div>
              )}
          </div>
        );
      })}

      {/* 수업이 없는 날 · 휴강한 날 — 휴강한 수업 아래에 */}
      {canAddExtra(sessions) && (
        editing === 'extra'
          ? <TimeEdit start={extra.start} end={extra.end} label="보강" onSave={(s, e) => void run(() => port.saveClassEvent({ subjectId, date, kind: 'extra', startTime: s, endTime: e }), '보강을 넣었어요.')} onCancel={() => setEditing(null)} />
          : <Button size="small" onClick={() => setEditing('extra')}>＋ 보강 추가</Button>
      )}

      <input ref={fileInput} type="file" accept=".txt,.md,text/plain" hidden onChange={(e) => { void readTranscript(e.target.files?.[0]); e.target.value = ''; }} />
    </section>
  );
}
