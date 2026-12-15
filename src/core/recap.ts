/**
 * 시험이 다 끝난 과목의 "주마등" (사용자 2026-12-15): ♥를 누르면 폭죽 뒤에 그 과목에서 내가 한 일을
 * 날짜순으로 한 장면씩 돌아본다. 저장하지 않고 내 기록(풀이 · 펜 · 포스트잇 · 연습장 · 내 화면 글)에서 계산한다.
 * 사람마다 기록이 달라 장면도 다르다. 기록이 하나도 없으면 null — 폭죽만 나온다.
 */
import type { Exam, Id, MarkColor, MarkStyle, Quiz, QuizAttempt, QuizMemo, SolveResult, TextEdit, TextMark, UserNote } from '../types/schema';
import { localDate } from './insights';
import { firstPicks, resultOf, timeOf } from './solve';

export type RecapScene =
  | { kind: 'start'; at: string; text?: string }
  | { kind: 'mark'; at: string; text: string; color: MarkColor; style: MarkStyle }
  | { kind: 'note'; at: string; text: string; color: MarkColor }
  | { kind: 'comeback'; at: string; text: string; misses: number }
  | { kind: 'busy'; at: string; count: number; results: SolveResult[] }
  | { kind: 'night'; at: string; text?: string }
  | { kind: 'memo'; at: string; text: string }
  | { kind: 'last'; at: string; text: string; result: SolveResult };

export type Recap = {
  scenes: RecapScene[];
  /** 무언가 한 날 수 */
  days: number;
  /** 푼 횟수(풀이 하나 = 1) · 그중 맞힌 것(o · △) */
  solves: number;
  right: number;
  marks: number;
  notes: number;
  memos: number;
  edits: number;
};

export type RecapInput = {
  exam?: Exam;
  quizzes: Pick<Quiz, 'id' | 'question'>[];
  attempts: QuizAttempt[];
  marks: TextMark[];
  notes: UserNote[];
  memos: QuizMemo[];
  edits: TextEdit[];
};

const MAX_SCENES = 10;

/** 마크다운을 한 줄 글로: 그림 · 수식 기호 · 꾸밈 글자를 걷고 길면 자른다 */
export function recapText(md: string, max = 90): string {
  // `코드` 안의 글자($ · * 등)는 그대로 둔다 — 꾸밈 기호를 걷을 때 같이 사라지지 않게 잠시 빼 둔다
  const code: string[] = [];
  const s = md
    .replace(/`([^`]*)`/g, (_, c: string) => `\uE000${code.push(c) - 1}\uE000`)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\{\/?[a-z]*\}/g, '')
    .replace(/==/g, '')
    .replace(/[*_`~#>|$\\]+/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/\uE000(\d+)\uE000/g, (_, i: string) => code[Number(i)] ?? '')
    .trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** 밤이 깊은 정도: 23시 → 0, 새벽 4시 → 5. 공부한 시각이 이 범위 밖이면 -1 */
const lateness = (d: Date) => { const h = d.getHours() + d.getMinutes() / 60; return h >= 23 ? h - 23 : h < 5 ? h + 1 : -1; };

export function buildRecap(input: RecapInput): Recap | null {
  const question = new Map<Id, string>(input.quizzes.map((q) => [q.id, recapText(q.question, 80)]));
  const solves = firstPicks(input.attempts).filter((a) => question.has(a.quizId));
  const marks = [...input.marks].sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt));
  const notes = input.notes.filter((n) => recapText(n.markdown)).sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt));
  const memos = input.memos.filter((m) => m.text.trim()).sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt));
  const edits = input.edits;

  // 모든 기록의 시각 (처음 시작한 날 · 공부한 날 수 · 밤늦게)
  type Ev = { at: string; text?: string };
  const events: Ev[] = [
    ...solves.map((a) => ({ at: a.at, text: question.get(a.quizId) })),
    ...marks.map((m) => ({ at: m.createdAt, text: recapText(m.quote) })),
    ...notes.map((n) => ({ at: n.createdAt, text: recapText(n.markdown) })),
    ...memos.map((m) => ({ at: m.createdAt })),
    ...edits.map((e) => ({ at: e.updatedAt })),
  ].filter((e) => Number.isFinite(timeOf(e.at)));
  if (!events.length) return null;
  events.sort((a, b) => timeOf(a.at) - timeOf(b.at));
  const days = new Set(events.map((e) => localDate(new Date(timeOf(e.at)))));

  // 장면 후보 — 앞에 둔 것일수록 꼭 넣는다
  const picks: RecapScene[] = [];
  const first = events[0]!;
  picks.push({ kind: 'start', at: first.at, text: first.text });

  // 틀렸다가 다시 맞힌 문제: 많이 틀렸던 것부터 둘
  const byQuiz = new Map<Id, QuizAttempt[]>();
  for (const a of solves) byQuiz.set(a.quizId, [...(byQuiz.get(a.quizId) ?? []), a]);
  const comebacks: { at: string; quizId: Id; misses: number }[] = [];
  for (const [quizId, list] of byQuiz) {
    let misses = 0;
    for (const a of list) {
      const r = resultOf(a);
      if (r === 'x') misses++;
      else if (misses) { comebacks.push({ at: a.at, quizId, misses }); break; }
    }
  }
  comebacks.sort((a, b) => b.misses - a.misses || timeOf(a.at) - timeOf(b.at));
  for (const c of comebacks.slice(0, 2)) picks.push({ kind: 'comeback', at: c.at, text: question.get(c.quizId)!, misses: c.misses });

  // 시험 전 마지막으로 푼 문제 (다시 맞힌 순간과 같으면 그 장면으로 충분하다)
  const before = input.exam?.date ? timeOf(input.exam.date) : Infinity;
  const last = solves.filter((a) => timeOf(a.at) < before).at(-1);
  if (last && last !== solves[0]) picks.push({ kind: 'last', at: last.at, text: question.get(last.quizId)!, result: resultOf(last) });

  // 형광펜 · 밑줄: 처음 · 가운데 · 마지막
  for (const i of spread(marks.length, 3)) { const m = marks[i]!; picks.push({ kind: 'mark', at: m.createdAt, text: recapText(m.quote), color: m.color, style: m.style }); }
  // 포스트잇: 처음 · 마지막
  for (const i of spread(notes.length, 2)) { const n = notes[i]!; picks.push({ kind: 'note', at: n.createdAt, text: recapText(n.markdown, 120), color: n.color ?? 'yellow' }); }

  // 가장 많이 푼 날 (3개 이상일 때만)
  const perDay = new Map<string, QuizAttempt[]>();
  for (const a of solves) { const d = localDate(new Date(timeOf(a.at))); perDay.set(d, [...(perDay.get(d) ?? []), a]); }
  const busiest = [...perDay.values()].sort((a, b) => b.length - a.length)[0];
  if (busiest && busiest.length >= 3) picks.push({ kind: 'busy', at: busiest.at(-1)!.at, count: busiest.length, results: busiest.map(resultOf) });

  // 가장 늦은 밤
  const night = events.map((e) => ({ e, late: lateness(new Date(timeOf(e.at))) })).filter((x) => x.late >= 0).sort((a, b) => b.late - a.late)[0];
  if (night) picks.push({ kind: 'night', at: night.e.at, text: night.e.text });

  // 연습장: 가장 길게 쓴 장
  const memo = [...memos].sort((a, b) => b.text.length - a.text.length)[0];
  if (memo) picks.push({ kind: 'memo', at: memo.createdAt, text: recapText(memo.text, 120) });

  // 같은 순간 두 번은 빼고, 넘치면 뒤 후보부터 버린 뒤 날짜순
  const seen = new Set<string>();
  const scenes = picks.filter((s) => { const key = `${s.kind === 'start' ? 'start' : 'x'}:${s.at}:${'text' in s ? s.text : ''}`; if (seen.has(key)) return false; seen.add(key); return true; })
    .slice(0, MAX_SCENES)
    .sort((a, b) => timeOf(a.at) - timeOf(b.at));

  return {
    scenes,
    days: days.size,
    solves: solves.length,
    right: solves.filter((a) => resultOf(a) !== 'x').length,
    marks: marks.length,
    notes: notes.length,
    memos: memos.length,
    edits: edits.length,
  };
}

/** n개 중 k개를 고르게 (처음 · 끝 포함) */
function spread(n: number, k: number): number[] {
  if (n <= k) return Array.from({ length: n }, (_, i) => i);
  return [...new Set(Array.from({ length: k }, (_, i) => Math.round((i * (n - 1)) / (k - 1))))];
}
