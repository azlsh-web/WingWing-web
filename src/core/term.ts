/**
 * 학기·달력 계산 (저장하지 않음).
 * - 학기: 1학기(3~6월) · 여름(7~8월) · 2학기(9~12월 중순) · 겨울(12월 하순~2월). 아주BB처럼 "2026학년 2학기".
 * - 정규학기는 3월·9월 첫 평일부터 16주. 계절학기는 과목에 적은 첫·마지막 수업일.
 * - 수업일 = 기본 시간표 + 휴강(cancel)·보강(extra)·그날만 시간 변경(change).
 * - 날짜별 할 일 = 수업 15분 전~끝: 녹음 시작 확인 / 끝난 뒤: 전사본 넣기 (넣었거나 "녹음 없음"이면 끝).
 */
import type { ClassEvent, Exam, Id, IsoDate, LectureSession, Subject, SubjectCalendar, TermSeason, TreeNodeRow } from '../types/schema';

export type Term = { year: number; season: TermSeason };

export const SEASON_LABEL: Record<TermSeason, string> = { spring: '1학기', summer: '여름학기', fall: '2학기', winter: '겨울학기' };
export const SEASONS: TermSeason[] = ['spring', 'summer', 'fall', 'winter'];
const SEASON_ORDER: Record<TermSeason, number> = { spring: 0, summer: 1, fall: 2, winter: 3 };

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date): IsoDate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (s: IsoDate) => { const [y = 0, m = 1, d = 1] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/** "2026-11-11" + "10:30" → 그 시각(내 시간대) */
export const at = (date: IsoDate, time: string) => { const d = parseDate(date); const [h = 0, m = 0] = time.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };

export const termKey = (t: Term) => `${t.year}-${t.season}`;
export const termLabel = (t: Term) => `${t.year}학년 ${SEASON_LABEL[t.season]}`;
/** 학기 고르기용 짧은 이름: 26-1 · 26-여름 · 26-2 · 26-겨울 (폰 머리줄에 🏠·학기·⚙️가 함께 들어가게) */
const SEASON_SHORT: Record<TermSeason, string> = { spring: '1', summer: '여름', fall: '2', winter: '겨울' };
export const termShort = (t: Term) => `${String(t.year % 100).padStart(2, '0')}-${SEASON_SHORT[t.season]}`;
/** 최근 학기가 앞 */
export const compareTermDesc = (a: Term, b: Term) => b.year - a.year || SEASON_ORDER[b.season] - SEASON_ORDER[a.season];

/** 날짜가 속한 학기 (1~2월·12월 하순은 앞 학년도의 겨울학기) */
export function termOfDate(d: Date): Term {
  const m = d.getMonth() + 1;
  const y = d.getFullYear();
  if (m <= 2) return { year: y - 1, season: 'winter' };
  if (m <= 6) return { year: y, season: 'spring' };
  if (m <= 8) return { year: y, season: 'summer' };
  if (m === 12 && d.getDate() >= 21) return { year: y, season: 'winter' };
  return { year: y, season: 'fall' };
}

/** 과목의 학기. 예전 과목(학기 없음)은 만든 날짜로 */
export const subjectTerm = (s: Pick<Subject, 'termYear' | 'termSeason' | 'createdAt'>): Term =>
  s.termYear && s.termSeason ? { year: s.termYear, season: s.termSeason } : termOfDate(new Date(s.createdAt));

/** 그 달의 첫 평일 */
export function firstWeekday(year: number, month: number): Date {
  const d = new Date(year, month - 1, 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}

/** 학기의 첫날·마지막 날 */
export function termRange(s: Subject): { start: IsoDate; end: IsoDate } {
  const t = subjectTerm(s);
  if (t.season === 'spring' || t.season === 'fall') {
    const start = firstWeekday(t.year, t.season === 'spring' ? 3 : 9);
    return { start: isoDate(start), end: isoDate(addDays(start, 16 * 7 - 1)) };
  }
  if (s.termStart && s.termEnd) return { start: s.termStart, end: s.termEnd };
  // 계절학기 날짜를 아직 안 적었으면 대략 4주로 본다
  const start = t.season === 'summer' ? new Date(t.year, 5, 22) : new Date(t.year, 11, 22);
  return { start: s.termStart ?? isoDate(start), end: s.termEnd ?? isoDate(addDays(start, 27)) };
}

/** 정규학기 몇 주차 (1~16), 학기 밖이면 null */
export function weekOf(s: Subject, date: IsoDate): number | null {
  const { start, end } = termRange(s);
  if (date < start || date > end) return null;
  const s0 = parseDate(start);
  const monday = addDays(s0, -((s0.getDay() + 6) % 7));
  return Math.floor((parseDate(date).getTime() - monday.getTime()) / (7 * 86400000)) + 1;
}

export type Session = {
  date: IsoDate;
  startTime: string;
  endTime: string;
  cancelled: boolean;
  extra: boolean; // 보강
  changed: boolean; // 그날만 시간 변경
  eventId?: Id; // 휴강·보강·변경 기록
};

/** from~to(포함) 사이 수업일. 학기 밖은 기본 시간표를 쓰지 않는다(보강은 언제든) */
export function sessionsBetween(s: Subject, events: ClassEvent[], from: IsoDate, to: IsoDate): Session[] {
  const { start, end } = termRange(s);
  const out: Session[] = [];
  const byDate = new Map<IsoDate, ClassEvent[]>();
  for (const e of events) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  for (let d = parseDate(from); isoDate(d) <= to; d = addDays(d, 1)) {
    const date = isoDate(d);
    const evs = byDate.get(date) ?? [];
    const cancel = evs.find((e) => e.kind === 'cancel');
    const change = evs.find((e) => e.kind === 'change');
    if (date >= start && date <= end) {
      for (const slot of s.schedule.filter((x) => x.dayOfWeek === d.getDay())) {
        out.push({
          date,
          startTime: change?.startTime ?? slot.startTime,
          endTime: change?.endTime ?? slot.endTime,
          cancelled: !!cancel,
          extra: false,
          changed: !!change,
          eventId: cancel?.id ?? change?.id,
        });
      }
    }
    for (const e of evs.filter((x) => x.kind === 'extra' && x.startTime && x.endTime)) {
      out.push({ date, startTime: e.startTime!, endTime: e.endTime!, cancelled: false, extra: true, changed: false, eventId: e.id });
    }
  }
  return out.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
}

export const lectureOn = (snap: SubjectCalendar, date: IsoDate): LectureSession | undefined => snap.lectures.find((l) => l.date === date);

/** 날짜별 할 일: 녹음 시작 확인(수업 15분 전~끝) · 녹음 중 · 전사본 넣기(끝난 뒤) */
export type SessionTodo = 'start-recording' | 'recording' | 'transcript' | null;
const LEAD_MS = 15 * 60 * 1000;

export function sessionTodo(snap: SubjectCalendar, x: Session, now: Date): SessionTodo {
  if (x.cancelled) return null;
  const lec = lectureOn(snap, x.date);
  if (lec?.transcriptText.trim() || lec?.recording === 'none') return null;
  const begin = at(x.date, x.startTime).getTime() - LEAD_MS;
  const end = at(x.date, x.endTime).getTime();
  const t = now.getTime();
  if (t < begin) return null;
  if (t <= end) return lec?.recording === 'started' ? 'recording' : 'start-recording';
  return 'transcript';
}

/** 지금 수업 중(15분 전~끝)인 수업 */
export function liveSession(snap: SubjectCalendar, now: Date): Session | null {
  const today = isoDate(now);
  const t = now.getTime();
  return sessionsBetween(snap.subject, snap.classEvents, today, today)
    .find((x) => !x.cancelled && t >= at(x.date, x.startTime).getTime() - LEAD_MS && t <= at(x.date, x.endTime).getTime()) ?? null;
}

/** 전사본을 아직 안 넣은 끝난 수업 (오래된 것부터) */
export function pendingTranscripts(snap: SubjectCalendar, now: Date): Session[] {
  // 과목을 학기 중간에 만들어도 이미 한 수업의 전사본을 넣을 수 있게, 학기 첫날부터 본다
  const { start: from } = termRange(snap.subject);
  const to = isoDate(now);
  if (from > to) return [];
  return sessionsBetween(snap.subject, snap.classEvents, from, to).filter((x) => sessionTodo(snap, x, now) === 'transcript');
}

/** 시험이 끝나는 시각: 적힌 끝 시각, 없으면 시작 + 2시간, 시간 미정이면 그날 밤 12시 */
export function examEnd(exam: Exam): Date | null {
  if (!exam.date) return null;
  if (exam.timeTbd) return addDays(parseDate(isoDate(new Date(exam.date))), 1);
  if (exam.endDate) return new Date(exam.endDate);
  return new Date(new Date(exam.date).getTime() + 2 * 3600_000);
}

/** 가장 가까운 시험 (끝난 시험은 빼고, 날짜 없는 시험은 뒤로).
 *  시험 날이어도 끝 시각이 지나면 뺀다 — 시험 보고 나와서도 D-DAY가 떠 있었다 (사용자 2026-12-15) */
export function nextExam(exams: Exam[], now: Date): Exam | undefined {
  const t = now.getTime();
  const upcoming = exams.filter((e) => { const end = examEnd(e); return !end || end.getTime() > t; });
  return upcoming.sort((a, b) => (a.date ? new Date(a.date).getTime() : Infinity) - (b.date ? new Date(b.date).getTime() : Infinity))[0];
}

/** 남은 시험이 하나도 없으면 마지막으로 끝난 시험 — D-day 자리에 ♥를 띄운다 (사용자 2026-12-15).
 *  날짜 없는 시험이 남아 있거나 시험이 하나도 없으면 undefined */
export function examsDone(exams: Exam[], now: Date): Exam | undefined {
  if (nextExam(exams, now)) return undefined;
  return exams.filter((e) => e.date).sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime()).at(-1);
}

/** D-day (오늘이면 0) */
export const dday = (exam: Exam, now: Date) =>
  exam.date ? Math.round((parseDate(isoDate(new Date(exam.date))).getTime() - parseDate(isoDate(now)).getTime()) / 86400000) : null;

/**
 * 시험 범위의 단원. 직접 고른 범위(scopeNodeIds)가 있으면 그 아래 단원,
 * 없으면 자동: 그 시험 전에 들어온 단원(기말은 중간 뒤에 들어온 것부터).
 */
export function examUnits(nodes: TreeNodeRow[], exams: Exam[], exam: Exam): Id[] {
  const units = nodes.filter((n) => n.kind === 'unit');
  if (exam.scopeNodeIds.length) {
    const picked = new Set(exam.scopeNodeIds);
    const parent = new Map(nodes.map((n) => [n.id, n.parentId]));
    const inScope = (id: Id | null): boolean => !!id && (picked.has(id) || inScope(parent.get(id) ?? null));
    return units.filter((u) => inScope(u.id)).map((u) => u.id);
  }
  const before = exam.date ? new Date(exam.date).getTime() : Infinity;
  const mid = exam.name === '기말' ? exams.find((e) => e.name === '중간' && e.date) : undefined;
  const after = mid?.date ? new Date(mid.date).getTime() : -Infinity;
  return units.filter((u) => { const t = u.createdAt ? new Date(u.createdAt).getTime() : 0; return t < before && t > after; }).map((u) => u.id);
}
