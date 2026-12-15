import { describe, expect, it } from 'vitest';
import type { ClassEvent, Exam, LectureSession, Subject, SubjectSnapshot, TreeNodeRow } from '../types/schema';
import { examEnd, examsDone, examUnits, firstWeekday, isoDate, liveSession, nextExam, pendingTranscripts, sessionTodo, sessionsBetween, termLabel, termOfDate, termShort, termRange, weekOf } from './term';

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

  it('지금 수업 중 · 밀린 전사본 (과목 만들기 전 수업도, 휴강은 빼고)', () => {
    const s = snap([lec('2026-11-03', { transcriptText: '전사' })], [ev('2026-11-05', 'cancel')], subject({ createdAt: '2026-11-01T00:00:00+09:00' }));
    expect(liveSession(s, new Date(2026, 10, 10, 10, 20))?.date).toBe('2026-11-10');
    expect(liveSession(s, new Date(2026, 10, 10, 12, 0))).toBeNull();
    const pending = pendingTranscripts(s, new Date(2026, 10, 11, 9, 0)).map((x) => x.date);
    expect(pending).toContain('2026-11-10');
    expect(pending).not.toContain('2026-11-03'); // 전사본 있음
    expect(pending).not.toContain('2026-11-05'); // 휴강
    expect(pending[0]! < '2026-11-01').toBe(true); // 과목 만들기 전 수업도
  });
});

describe('시험', () => {
  const exam = (name: string, date?: string, scope: string[] = []): Exam => ({ id: name, subjectId: 's', name, date, examType: 'closed-book', scopeNodeIds: scope });
  it('가장 가까운 시험 (지난 시험 빼고, 날짜 없는 건 뒤로)', () => {
    const now = new Date(2026, 10, 11);
    expect(nextExam([exam('중간', '2026-10-21T10:00:00+09:00'), exam('기말'), exam('퀴즈', '2026-11-18T10:00:00+09:00')], now)?.name).toBe('퀴즈');
  });

  it('끝 시각이 지나면 다음 시험으로, 남은 시험이 없으면 마지막 시험 (♥)', () => {
    const bio: Exam = { ...exam('기말', '2026-12-15T17:00:00+09:00'), endDate: '2026-12-15T18:00:00+09:00' };
    const mid = exam('중간', '2026-10-21T10:00:00+09:00');
    expect(nextExam([mid, bio], new Date('2026-12-15T17:59:00+09:00'))?.name).toBe('기말');
    expect(examsDone([mid, bio], new Date('2026-12-15T17:59:00+09:00'))).toBeUndefined();
    expect(nextExam([mid, bio], new Date('2026-12-15T18:00:01+09:00'))).toBeUndefined();
    expect(examsDone([mid, bio], new Date('2026-12-15T18:00:01+09:00'))?.name).toBe('기말');
    expect(examsDone([mid, exam('기말')], new Date('2026-12-15T18:00:00+09:00'))).toBeUndefined(); // 날짜 미정 기말이 남음
    expect(examsDone([], new Date())).toBeUndefined();
    // 끝 시각이 없으면 시작 + 2시간, 시간 미정이면 그날 밤 12시
    expect(examEnd(exam('퀴즈', '2026-12-18T13:30:00+09:00'))?.toISOString()).toBe('2026-12-18T06:30:00.000Z');
    expect(examEnd({ ...exam('퀴즈', new Date(2026, 11, 18).toISOString()), timeTbd: true })?.getTime()).toBe(new Date(2026, 11, 19).getTime()); // 내 시간대 그날 0시 → 다음 날 0시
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
