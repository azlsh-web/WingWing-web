/**
 * 화면이 "지금 할 일"을 보여 주려고 스냅샷에서 계산하는 값들. 저장하지 않는다.
 */
import type { Exam, Id, LectureSession, MasteryStat, Quiz, QuizAttempt, QuizFormat, SubjectSnapshot } from '../types/schema';
import { clockNow } from './clock';
import { latestResults } from './mastery';
import { firstPicks } from './solve';

const pad = (n: number) => String(n).padStart(2, '0');
/** 로컬 날짜 "YYYY-MM-DD" */
export const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const activeQuizzes = (quizzes: Quiz[]) => quizzes.filter((q) => !q.retired);

export type QuizBuckets = { unsolved: Quiz[]; wrong: Quiz[]; correct: Quiz[]; bookmarked: Quiz[] };

/** 문제집: 'official' = WingWing 공식(만든 사람 없음), 사람 id = 그 친구가 만든 문제, 없으면 전부 */
export type QuizSet = 'official' | Id | null | undefined;
export const inQuizSet = (q: { authorId?: Id }, set: QuizSet) => !set || (set === 'official' ? !q.authorId : q.authorId === set);

/** 범위 안 문제를 마지막 풀이 결과로 나눈다(x만 틀림, o·△는 맞음, 지금 버전 기록이 없으면 안 푼). 범위는 단원 id 집합(없으면 전체).
 *  format을 주면 그 유형(⚔️에서 고른 OX·3지·5지)만, set을 주면 그 문제집만 */
export function quizBuckets(snap: SubjectSnapshot, unitIds?: Set<Id>, format?: QuizFormat | null, set?: QuizSet): QuizBuckets {
  const results = latestResults(snap.attempts, snap.quizzes);
  const marked = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  const out: QuizBuckets = { unsolved: [], wrong: [], correct: [], bookmarked: [] };
  for (const q of activeQuizzes(snap.quizzes)) {
    if (unitIds && ![q.nodeId, ...q.coveredNodeIds].some((id) => unitIds.has(id))) continue;
    if (format && q.format !== format) continue;
    if (!inQuizSet(q, set)) continue;
    const r = results.get(q.id);
    (r === undefined ? out.unsolved : r ? out.correct : out.wrong).push(q);
    if (marked.has(q.id)) out.bookmarked.push(q);
  }
  return out;
}

export const unappliedLectures = (lectures: LectureSession[]) =>
  lectures.filter((l) => !l.appliedAt && (l.transcriptText.trim() || l.liveScratchpad.trim()));

/** 다가오는 시험(없으면 날짜 미정, 그다음 가장 최근 시험). 풀이 레이아웃 기본값에 쓴다. */
export function currentExam(exams: Exam[], now: number = clockNow().getTime()): Exam | undefined {
  const at = (e: Exam) => (e.date ? Date.parse(e.date) : NaN);
  const upcoming = exams.filter((e) => at(e) >= now).sort((a, b) => at(a) - at(b));
  if (upcoming[0]) return upcoming[0];
  const undated = exams.find((e) => Number.isNaN(at(e)));
  if (undated) return undated;
  return [...exams].sort((a, b) => at(b) - at(a))[0];
}

/** 숙련도 링: ● 모두 정답 · ◐ 일부만 · ○ 아직 안 풂(또는 문제 없음) */
export type Ring = 'full' | 'half' | 'none' | 'empty';
export function ringOf(stat: MasteryStat | undefined): Ring {
  if (!stat || stat.status === 'empty') return 'empty';
  if (stat.status === 'done') return 'full';
  return stat.correct + stat.wrong > 0 ? 'half' : 'none';
}

export type DayActivity = { date: string; solved: number; correct: number };
/** 최근 days일 동안 날짜별 풀이 수 (오래된 날이 먼저). 고를 때마다 한 줄이라 풀이(solveId)의 첫 고름으로 센다 */
export function activityByDay(attempts: QuizAttempt[], days: number, now: Date): DayActivity[] {
  const rows: DayActivity[] = [];
  const index = new Map<string, DayActivity>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const row = { date: localDate(d), solved: 0, correct: 0 };
    rows.push(row);
    index.set(row.date, row);
  }
  for (const a of firstPicks(attempts)) {
    const t = Date.parse(a.at);
    if (Number.isNaN(t)) continue;
    const row = index.get(localDate(new Date(t)));
    if (row) { row.solved++; if (a.isCorrect) row.correct++; }
  }
  return rows;
}
