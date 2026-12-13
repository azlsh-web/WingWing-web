/**
 * 오늘의 학습 — 듀오링고처럼 그날 할 공부를 한 줄 길로 내놓는 순수 계산 (사용자 2026-12-14).
 * 저장하는 값은 없다. 풀이 기록(quiz_attempts)과 단원 · 문제 · 시험 날짜에서 그때그때 센다.
 *
 * 하루치 길: [복습] → 단원마다 [개념 읽기] → [문제 풀기] → [틀린 문제 다시]
 * - 길은 "오늘 0시까지의 기록"으로 정한다. 오늘 푼 것은 길을 바꾸지 않고 진행으로만 센다 —
 *   풀다가 목표가 움직이면 끝이 안 보인다. 다른 기기에서 열어도 같은 기록이면 같은 길이다.
 * - 복습(간격 복습): 마지막 풀이가 X · △면 다음 날, 연속으로 맞힌 횟수가 1 · 2 · 3 · 4 · 5번이면 1 · 3 · 7 · 14 · 30일 뒤.
 *   시험이 가까우면 간격을 남은 날의 절반 이하로 줄여 시험 전에 한 번은 더 본다. 하루 REVIEW_CAP문제까지, 틀린 것 먼저.
 * - 읽기 단계는 처음 나가는 단원에만 붙는다. 문제가 많아 며칠에 나눠 푸는 단원은 둘째 날부터 문제만.
 * - 새 단원: 아직 안 끝난 단원(안 푼 문제가 남은 단원, 문제가 없으면 읽었다고 누르지 않은 단원)을 읽는 순서대로.
 *   하루 몫 = 남은 단원 ÷ 시험까지 남은 날 (시험이 없으면 FREE_PACE). 수업 날짜(lectureDate)가 오늘 · 어제인 단원이 먼저 —
 *   수업한 날 바로 그 단원이 하루치가 된다. 수업 날짜가 아직 안 온 단원은 내놓지 않는다.
 */
import type { Id, IsoDate, Quiz, QuizAttempt } from '../types/schema';
import { localDate } from './insights';
import { solvesOf, type Solve } from './solve';

/** 하루에 내놓는 복습 문제 수 */
export const DAILY_REVIEW_CAP = 20;
/** 하루에 내놓는 새 단원 수 (더 하고 싶으면 extra로 늘린다) */
export const DAILY_LESSON_CAP = 5;
/** 한 단원에서 하루에 내놓는 문제 수 — 남은 문제는 다음 날 그 단원이 다시 나온다 */
export const DAILY_LESSON_QUIZ_CAP = 8;
/** 시험 날짜가 없을 때 하루에 나가는 단원 수 */
export const DAILY_FREE_PACE = 2;
/** 연속으로 맞힌 횟수 → 다음 복습까지 날 수 */
export const DAILY_INTERVALS = [1, 3, 7, 14, 30] as const;

/** 길에 올릴 단원 (읽는 순서대로 넘긴다) */
export type DailyUnit = {
  id: Id;
  /** 읽을 글이 있나 (없으면 읽기 단계를 만들지 않는다) */
  hasContent: boolean;
  /** 이 단원을 수업한 날 (수업 블록의 lectureDate 중 가장 이른 날). 없으면 날짜와 상관없이 순서대로 */
  lectureDate?: IsoDate;
};
export type DailyQuiz = Pick<Quiz, 'id' | 'contentHash'> & { nodeId?: Id };
/** 복습할 문제: wrong = 마지막에 틀렸거나 답을 보고 맞힘, due = 맞혔지만 다시 볼 때가 됨. overdue = 때가 지난 날 수 */
export type DailyReview = { quizId: Id; why: 'wrong' | 'due'; overdue: number };
/** 오늘의 새 단원: lecture = 오늘 · 어제 수업한 단원, pace = 시험까지 나눠 본 오늘 몫 */
export type DailyLesson = { unitId: Id; quizIds: Id[]; why: 'lecture' | 'pace'; lectureDate?: IsoDate };
export type DailyStepKind = 'review' | 'read' | 'solve' | 'retry';
export type DailyStep = {
  /** 길 안에서 이 단계의 이름표 (review · read:<단원> · solve:<단원> · retry) */
  key: string;
  kind: DailyStepKind;
  unitId?: Id;
  /** 이 단계의 문제 (읽기는 비어 있다) */
  quizIds: Id[];
  /** 아직 남은 문제 */
  left: Id[];
  done: boolean;
};
export type DailyPlan = {
  date: IsoDate;
  /** 시험까지 남은 날 (오늘이면 0). 시험 날짜가 없으면 null */
  daysLeft: number | null;
  review: DailyReview[];
  /** 하루 한도를 넘어 내일로 넘긴 복습 문제 수 */
  reviewLater: number;
  lessons: DailyLesson[];
  /** 아직 안 끝난 단원 수 (오늘 몫 포함) */
  unitsLeft: number;
  steps: DailyStep[];
  /** 다음에 할 단계 (다 했으면 없다) */
  next?: DailyStep;
  /** 오늘 길을 다 걸었다 */
  done: boolean;
  /** 오늘 할 것이 처음부터 없다 */
  empty: boolean;
  /** 오늘 푼 문제 · 그중 첫 답이 맞은 수 (길 밖에서 푼 것도 센다) */
  solvedToday: number;
  rightToday: number;
};
export type DailyInput = {
  /** 시험 범위 안 단원, 읽는 순서대로 */
  units: DailyUnit[];
  /** 지금 쓰는 문제 (내린 문제는 빼고 넘긴다) */
  quizzes: DailyQuiz[];
  attempts: QuizAttempt[];
  now: Date;
  daysLeft?: number | null;
  /** 읽었다고 누른 단원 → 누른 날 (문제가 없는 단원을 끝낸 것으로 보는 데 쓴다. 이 기기에만 있다) */
  readMarks?: ReadonlyMap<Id, IsoDate>;
  /** 오늘 더 하겠다고 한 단원 수 */
  extra?: number;
};

/** 날짜 → 날 번호 (하루 차이 = 1). 서머타임과 상관없이 달력 날짜로만 센다 */
const dayNo = (date: IsoDate) => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};
const dateOf = (at: string): IsoDate | null => {
  const t = Date.parse(at);
  return Number.isNaN(t) ? null : localDate(new Date(t));
};

/** 문제 하나의 풀이를 오늘 전 · 오늘로 나눈 것 */
type Days = { before: Solve[]; today: Solve[] };
function records(quizzes: DailyQuiz[], attempts: QuizAttempt[], today: IsoDate): Map<Id, Days> {
  const grouped = new Map<Id, QuizAttempt[]>();
  for (const a of attempts) {
    const list = grouped.get(a.quizId);
    if (list) list.push(a);
    else grouped.set(a.quizId, [a]);
  }
  const out = new Map<Id, Days>();
  for (const q of quizzes) {
    const rec: Days = { before: [], today: [] };
    for (const s of solvesOf(q, grouped.get(q.id) ?? [])) {
      const date = dateOf(s.at);
      if (!date || date > today) continue; // 시각이 깨졌거나 앞날로 찍힌 줄은 세지 않는다
      (date === today ? rec.today : rec.before).push(s);
    }
    out.set(q.id, rec);
  }
  return out;
}

/** 다음 복습까지 날 수: 연속으로 맞힌 횟수로 고르고, 시험이 가까우면 남은 날의 절반 이하로 */
export function reviewInterval(rightInRow: number, daysLeft?: number | null): number {
  const base = DAILY_INTERVALS[Math.min(Math.max(rightInRow, 1), DAILY_INTERVALS.length) - 1]!;
  return daysLeft == null ? base : Math.min(base, Math.max(1, Math.floor(daysLeft / 2)));
}

/** 오늘 전 기록만 보고 이 문제를 오늘 복습해야 하나 */
function reviewOf(quizId: Id, before: Solve[], todayNo: number, daysLeft?: number | null): DailyReview | null {
  const last = before.at(-1);
  const lastDate = last && dateOf(last.at);
  if (!last || !lastDate) return null;
  if (last.result !== 'o') {
    const overdue = todayNo - (dayNo(lastDate) + 1);
    return overdue >= 0 ? { quizId, why: 'wrong', overdue } : null;
  }
  let inRow = 0;
  for (let i = before.length - 1; i >= 0 && before[i]!.result === 'o'; i--) inRow++;
  const overdue = todayNo - (dayNo(lastDate) + reviewInterval(inRow, daysLeft));
  return overdue >= 0 ? { quizId, why: 'due', overdue } : null;
}

/** 오늘 복습할 문제: 틀린 것 먼저, 그다음 때가 많이 지난 순. 하루 한도까지 */
function pickReview(quizzes: DailyQuiz[], recs: Map<Id, Days>, todayNo: number, daysLeft?: number | null) {
  const due = quizzes.flatMap((q) => reviewOf(q.id, recs.get(q.id)!.before, todayNo, daysLeft) ?? []);
  due.sort((a, b) => Number(b.why === 'wrong') - Number(a.why === 'wrong') || b.overdue - a.overdue);
  return { review: due.slice(0, DAILY_REVIEW_CAP), reviewLater: Math.max(0, due.length - DAILY_REVIEW_CAP) };
}

/** 오늘의 학습 길 */
export function dailyPlan({ units, quizzes, attempts, now, daysLeft = null, readMarks, extra = 0 }: DailyInput): DailyPlan {
  const date = localDate(now);
  const todayNo = dayNo(date);
  const recs = records(quizzes, attempts, date);
  const { review, reviewLater } = pickReview(quizzes, recs, todayNo, daysLeft);
  const solvedTodayOf = (id: Id) => recs.get(id)!.today.length > 0;

  // 새 단원: 오늘 0시 기준으로 아직 안 끝난 단원
  const byUnit = new Map<Id, DailyQuiz[]>();
  for (const q of quizzes) {
    if (!q.nodeId) continue;
    const list = byUnit.get(q.nodeId);
    if (list) list.push(q);
    else byUnit.set(q.nodeId, [q]);
  }
  const readBefore = (id: Id) => { const at = readMarks?.get(id); return !!at && at < date; };
  const open = units.flatMap((unit) => {
    if (unit.lectureDate && unit.lectureDate > date) return []; // 아직 수업하지 않은 단원
    const mine = byUnit.get(unit.id) ?? [];
    const unsolved = mine.filter((q) => !recs.get(q.id)!.before.length).map((q) => q.id);
    const unfinished = mine.length ? unsolved.length > 0 : unit.hasContent && !readBefore(unit.id);
    if (!unfinished) return [];
    const fresh = !!unit.lectureDate && todayNo - dayNo(unit.lectureDate) <= 1;
    // 이미 문제를 풀기 시작한 단원(문제가 많아 며칠에 나눠 푸는 단원)은 다시 읽으라고 하지 않는다
    const started = unsolved.length < mine.length;
    return [{ unit, unsolved, fresh, started }];
  });
  // 오늘 · 어제 수업한 단원이 먼저 (수업한 순서대로), 나머지는 읽는 순서대로
  const fresh = open.filter((x) => x.fresh).sort((a, b) => a.unit.lectureDate!.localeCompare(b.unit.lectureDate!));
  const ordered = [...fresh, ...open.filter((x) => !x.fresh)];
  const pace = daysLeft == null ? DAILY_FREE_PACE : Math.ceil(open.length / Math.max(1, daysLeft));
  const count = Math.min(open.length, Math.min(DAILY_LESSON_CAP, Math.max(pace, fresh.length, 1)) + Math.max(0, extra));
  const picked = ordered.slice(0, count);
  const lessons: DailyLesson[] = picked.map(({ unit, unsolved, fresh: isFresh }) => ({
    unitId: unit.id, quizIds: unsolved.slice(0, DAILY_LESSON_QUIZ_CAP), why: isFresh ? 'lecture' : 'pace',
    ...(unit.lectureDate ? { lectureDate: unit.lectureDate } : {}),
  }));

  const steps: DailyStep[] = [];
  const quizStep = (key: string, kind: DailyStepKind, quizIds: Id[], unitId?: Id): DailyStep => {
    const left = quizIds.filter((id) => !solvedTodayOf(id));
    return { key, kind, quizIds, left, done: left.length === 0, ...(unitId ? { unitId } : {}) };
  };
  if (review.length) steps.push(quizStep('review', 'review', review.map((r) => r.quizId)));
  for (const [i, lesson] of lessons.entries()) {
    const { unit, started } = picked[i]!;
    if (unit.hasContent && !started) {
      // 읽었다고 눌렀거나, 그 단원 문제를 오늘 풀기 시작했으면 읽은 것으로 본다
      const read = readMarks?.get(unit.id) === date || lesson.quizIds.some(solvedTodayOf);
      steps.push({ key: `read:${unit.id}`, kind: 'read', unitId: unit.id, quizIds: [], left: [], done: read });
    }
    if (lesson.quizIds.length) steps.push(quizStep(`solve:${unit.id}`, 'solve', lesson.quizIds, unit.id));
  }
  // 틀린 문제 다시: 오늘 길에서 첫 답이 O가 아니었던 문제를 한 번씩 더 (다시 풀었으면 끝)
  const planned = [...new Set(steps.flatMap((s) => s.quizIds))];
  const missed = planned.filter((id) => { const first = recs.get(id)!.today[0]; return !!first && first.result !== 'o'; });
  if (missed.length) {
    const left = missed.filter((id) => recs.get(id)!.today.length < 2);
    steps.push({ key: 'retry', kind: 'retry', quizIds: missed, left, done: left.length === 0 });
  }

  let solvedToday = 0;
  let rightToday = 0;
  for (const rec of recs.values()) for (const s of rec.today) { solvedToday++; if (s.result === 'o') rightToday++; }
  const next = steps.find((s) => !s.done);
  return {
    date, daysLeft, review, reviewLater, lessons, unitsLeft: open.length, steps,
    ...(next ? { next } : {}),
    done: steps.length > 0 && !next, empty: steps.length === 0, solvedToday, rightToday,
  };
}

/** 홈 한 줄에 쓸 숫자 — 홈은 단원을 모른다(문제 id와 내 풀이만 받는다). 그래서 복습과 안 푼 문제 수만 센다 */
export type DailyGlance = {
  /** 오늘 복습할 문제 · 그중 아직 남은 것 */
  review: number;
  reviewLeft: number;
  /** 한 번도 안 푼 문제 */
  unsolved: number;
  /** 지금 쓰는 문제 수 */
  total: number;
  solvedToday: number;
};
export function dailyGlance(quizzes: DailyQuiz[], attempts: QuizAttempt[], now: Date, daysLeft?: number | null): DailyGlance {
  const date = localDate(now);
  const recs = records(quizzes, attempts, date);
  const { review } = pickReview(quizzes, recs, dayNo(date), daysLeft);
  let unsolved = 0;
  let solvedToday = 0;
  for (const rec of recs.values()) {
    if (!rec.before.length && !rec.today.length) unsolved++;
    solvedToday += rec.today.length;
  }
  return { review: review.length, reviewLeft: review.filter((r) => !recs.get(r.quizId)!.today.length).length, unsolved, total: quizzes.length, solvedToday };
}
