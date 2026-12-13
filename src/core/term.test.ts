import { describe, expect, it } from 'vitest';
import type { ClassEvent, Exam, LectureSession, Subject, SubjectSnapshot, TreeNodeRow } from '../types/schema';
import { calendarDay, examUnits, firstWeekday, isoDate, liveSession, nextExam, pendingTranscripts, sessionAlert, sessionTodo, sessionsBetween, termLabel, termOfDate, termShort, termRange, weekOf } from './term';

const subject = (extra: Partial<Subject> = {}): Subject => ({
  id: 's', ownerId: 'u', name: '생명과학', createdAt: '2026-09-01T00:00:00+09:00',
  schedule: [{ dayOfWeek: 2, startTime: '10:30', endTime: '11:45' }, { dayOfWeek: 4, startTime: '10:30', endTime: '11:45' }],
  termYear: 2026, termSeason: 'fall', ...extra,
});
const snap = (lectures: LectureSession[] = [], classEvents: ClassEvent[] = [], s = subject()): SubjectSnapshot => ({
  subject: s, exams: [], nodes: [], blocks: [], revisions: {}, assets: [], materials: [], quizzes: [], attempts: [], quizStates: [], lectures, classEvents,
});
const lec = (date: string, extra: Partial<LectureSession> = {}): LectureSession => ({ id: date, subjectId: 's', date, liveScratchpad: '', transcriptText: '', createdAt: date, ...extra });
const ev = (date: string, kind: ClassEvent['kind'], t?: [string, string]): ClassEvent => ({ id: `${kind}-${date}`, subjectId: 's', date, kind, startTime: t?.[0], endTime: t?.[1], createdAt: date });

describe('학기', () => {
  it('날짜가 속한 학기 (1~2월은 앞 학년도 겨울학기)', () => {
    expect(termLabel(termOfDate(new Date(2026, 10, 11)))).toBe('2026학년 2학기');
    expect(termLabel(termOfDate(new Date(2027, 0, 10)))).toBe('2026학년 겨울학기');
    expect(termLabel(termOfDate(new Date(2026, 6, 1)))).toBe('2026학년 여름학기');
    expect(termShort(termOfDate(new Date(2026, 10, 11)))).toBe('26-2');
    expect(termShort(termOfDate(new Date(2027, 0, 10)))).toBe('26-겨울');
    expect(termShort(termOfDate(new Date(2026, 3, 1)))).toBe('26-1');
  });

  it('정규학기는 3월·9월 첫 평일부터 16주', () => {
    expect(isoDate(firstWeekday(2026, 3))).toBe('2026-03-02'); // 3/1 일요일
    const r = termRange(subject());
    expect(r.start).toBe('2026-09-01');
    expect(weekOf(subject(), '2026-09-01')).toBe(1);
    expect(weekOf(subject(), '2026-11-11')).toBe(11);
    expect(weekOf(subject(), '2027-01-30')).toBeNull();
  });

  it('계절학기는 적은 첫·마지막 수업일', () => {
    expect(termRange(subject({ termSeason: 'summer', termStart: '2026-06-22', termEnd: '2026-07-14' }))).toEqual({ start: '2026-06-22', end: '2026-07-14' });
  });
});

describe('달력', () => {
  it('기본 시간표 + 휴강·보강·시간 변경', () => {
    const list = sessionsBetween(subject(), [ev('2026-11-12', 'cancel'), ev('2026-11-10', 'change', ['13:00', '14:15']), ev('2026-11-14', 'extra', ['09:00', '10:15'])], '2026-11-09', '2026-11-15');
    expect(list.map((x) => `${x.date} ${x.startTime}${x.cancelled ? ' 휴강' : ''}${x.extra ? ' 보강' : ''}`)).toEqual([
      '2026-11-10 13:00', '2026-11-12 10:30 휴강', '2026-11-14 09:00 보강',
    ]);
  });

  it('날짜별 할 일: 15분 전부터 녹음 확인 → 끝나면 전사본 → 넣거나 "녹음 없음"이면 끝', () => {
    const x = sessionsBetween(subject(), [], '2026-11-10', '2026-11-10')[0]!;
    expect(sessionTodo(snap(), x, new Date(2026, 10, 10, 10, 0))).toBeNull();
    expect(sessionTodo(snap(), x, new Date(2026, 10, 10, 10, 20))).toBe('start-recording');
    expect(sessionTodo(snap([lec('2026-11-10', { recording: 'started' })]), x, new Date(2026, 10, 10, 11, 0))).toBe('recording');
    expect(sessionTodo(snap(), x, new Date(2026, 10, 10, 12, 0))).toBe('transcript');
    expect(sessionTodo(snap([lec('2026-11-10', { transcriptText: '전사' })]), x, new Date(2026, 10, 10, 12, 0))).toBeNull();
    expect(sessionTodo(snap([lec('2026-11-10', { recording: 'none' })]), x, new Date(2026, 10, 10, 12, 0))).toBeNull();
  });

  it('지금 수업 중 · 밀린 전사본 (과목 만들기 전 수업도, 휴강은 빼고, 일주일 안 것만)', () => {
    const s = snap([lec('2026-11-03', { transcriptText: '전사' })], [ev('2026-11-05', 'cancel')], subject({ createdAt: '2026-11-10T12:00:00+09:00' }));
    expect(liveSession(s, new Date(2026, 10, 10, 10, 20))?.date).toBe('2026-11-10');
    expect(liveSession(s, new Date(2026, 10, 10, 12, 0))).toBeNull();
    const now = new Date(2026, 10, 11, 9, 0);
    const pending = pendingTranscripts(s, now).map((x) => x.date);
    expect(pending).toEqual(['2026-11-10']); // 과목 만들기(11-10 12시) 전 수업도
    expect(pending).not.toContain('2026-11-03'); // 전사본 있음
    expect(pending).not.toContain('2026-11-05'); // 휴강
    // 일주일이 넘은 수업은 할 일로 알리지 않는다 — 그 날을 누르면 넣을 수는 있다
    const old = sessionsBetween(subject(), [], '2026-10-29', '2026-10-29')[0]!;
    expect(sessionTodo(s, old, now)).toBe('transcript');
    expect(sessionAlert(s, old, now)).toBeNull();
    expect(pending).not.toContain('2026-10-29');
  });

  it('달력 칸: 지난 수업 · 할 일 · 녹음본 · 휴강 · 보강을 따로', () => {
    const s = snap([lec('2026-11-03', { transcriptText: '전사' })], [ev('2026-11-05', 'cancel'), ev('2026-11-07', 'extra', ['09:00', '10:15'])]);
    const now = new Date(2026, 10, 11, 9, 0);
    const list = sessionsBetween(s.subject, s.classEvents, '2026-10-01', '2026-11-30');
    const day = (date: string) => calendarDay(s, list, date, now);
    expect(day('2026-10-27')).toMatchObject({ cls: true, past: true, todo: false, got: false }); // 지난 수업 (일주일 넘음)
    expect(day('2026-11-03')).toMatchObject({ cls: true, past: true, todo: false, got: true });
    expect(day('2026-11-05')).toMatchObject({ cls: false, off: true });
    expect(day('2026-11-07')).toMatchObject({ cls: true, extra: true, past: true, todo: true }); // 보강, 전사본 아직
    expect(day('2026-11-10')).toMatchObject({ cls: true, past: true, todo: true });
    expect(day('2026-11-12')).toMatchObject({ cls: true, past: false, todo: false }); // 예정
    expect(day('2026-11-11')).toMatchObject({ cls: false, off: false });
  });
});

describe('시험', () => {
  const exam = (name: string, date?: string, scope: string[] = []): Exam => ({ id: name, subjectId: 's', name, date, examType: 'closed-book', scopeNodeIds: scope });
  it('가장 가까운 시험 (지난 시험 빼고, 날짜 없는 건 뒤로)', () => {
    const now = new Date(2026, 10, 11);
    expect(nextExam([exam('중간', '2026-10-21T10:00:00+09:00'), exam('기말'), exam('퀴즈', '2026-11-18T10:00:00+09:00')], now)?.name).toBe('퀴즈');
  });

  it('범위: 직접 고른 것 아래 단원, 없으면 그 시험 전에 들어온 단원(기말은 중간 뒤)', () => {
    const n = (id: string, parentId: string | null, kind: TreeNodeRow['kind'], createdAt?: string): TreeNodeRow => ({ id, subjectId: 's', parentId, position: id, kind, label: id, createdAt });
    const nodes = [n('ch7', null, 'chapter'), n('u71', 'ch7', 'unit', '2026-10-01T00:00:00Z'), n('ch8', null, 'chapter'), n('u81', 'ch8', 'unit', '2026-11-01T00:00:00Z')];
    const mid = exam('중간', '2026-10-21T01:00:00Z');
    const fin = exam('기말', '2026-12-15T01:00:00Z');
    expect(examUnits(nodes, [mid, fin], mid)).toEqual(['u71']);
    expect(examUnits(nodes, [mid, fin], fin)).toEqual(['u81']);
    expect(examUnits(nodes, [mid, fin], { ...fin, scopeNodeIds: ['ch7'] })).toEqual(['u71']);
  });
});
