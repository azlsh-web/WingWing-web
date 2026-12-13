/**
 * 탐험 맵 기억 관리 — 개념마다 "얼마나 단단히 기억하는지"를 단계로 남기고 다음 복습 때를 정한다.
 * 한 번 깨면 끝이던 전투를, 잊을 때쯤 다시 꺼내 푸는 간격 복습으로 바꾼다.
 * - 전투마다 개념별 '처음 고른 답'만 본다. 해설을 읽은 뒤 다시 맞힌 답은 기억의 증거가 아니다.
 * - 복습 때가 된 개념을 확신하고 맞히면 단계가 오른다. 애매하게 맞히면 2단계까지만 오르고 더 빨리 다시 묻는다. 틀리면 1단계로 돌아간다.
 * - 때가 되기 전에 몰아서 풀면 단계가 오르지 않는다 (틀린 것만 반영한다).
 * - 확신하고 틀린 개념은 '착각'으로 표시해 맨 먼저 다시 묻는다. 표시는 복습 때가 된 뒤 힌트 없이 맞혀야 지워진다.
 * - 시험이 가까우면 간격을 줄여 시험 전에 모든 개념이 다시 돌아오게 한다.
 */
import type { ConfidenceZone } from './types';

/** 개념 하나에 처음 고른 답의 결과. 아래로 갈수록 나쁘다 */
export type AnswerOutcome = 'sure-right' | 'unsure-right' | 'hint' | 'unsure-wrong' | 'sure-wrong';

export interface ConceptMemory {
  /** 기억 단계 1(방금 배움·흔들림) ~ MAX_BOX(오래 기억) */
  box: number;
  /** 다음 복습 시각 (ms) */
  dueAt: number;
  /** 마지막으로 푼 시각 (ms) */
  lastAt: number;
  /** 확신하고 틀린 뒤 아직 힌트 없이 맞히지 못했다 */
  misconception: boolean;
  /** 처음 고른 답 수 */
  seen: number;
  /** 그중 힌트 없이 맞힌 수 */
  right: number;
  /** 그중 확신하고 고른 수 */
  sure: number;
  /** 확신하고 골라 맞힌 수 */
  sureRight: number;
  /** 힌트를 먼저 본 수 */
  hints: number;
  /** 오답 노트: 처음 고른 답이 틀렸던 문제 id (최근에 틀린 것이 뒤, 많아야 MISSED_LIMIT개). 마지막으로 본 지 10분이 지나 힌트 없이 맞히면 빠진다 */
  missed: readonly string[];
  /** 오답 노트 문제별로 마지막에 답한 시각 (ms). 해설을 읽은 직후 다시 맞힌 건지 가리는 데 쓴다. 옛 기록에는 없다 */
  missedAt?: Readonly<Record<string, number>>;
}

export type MemoryBook = Readonly<Record<string, ConceptMemory>>;

export const MAX_BOX = 5;
/** 개념 하나의 오답 노트에 남기는 문제 수 */
export const MISSED_LIMIT = 3;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 단계별 복습 간격: 10분 → 1일 → 3일 → 7일 → 14일 */
export const BOX_INTERVALS: readonly number[] = [10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 14 * DAY];
const SHORTEST = BOX_INTERVALS[0]!;

const SEVERITY: Record<AnswerOutcome, number> = { 'sure-right': 0, 'unsure-right': 1, hint: 2, 'unsure-wrong': 3, 'sure-wrong': 4 };
const isRight = (outcome: AnswerOutcome) => outcome === 'sure-right' || outcome === 'unsure-right';
const isSure = (outcome: AnswerOutcome) => outcome === 'sure-right' || outcome === 'sure-wrong';

/** 고른 칸 → 결과. 힌트를 먼저 봤으면 맞혀도 '힌트'로 남긴다 */
export function outcomeOf(zone: Exclude<ConfidenceZone, 0>, correct: boolean, peeked: boolean): AnswerOutcome {
  const sure = Math.abs(zone) === 2;
  if (!correct) return sure ? 'sure-wrong' : 'unsure-wrong';
  if (peeked) return 'hint';
  return sure ? 'sure-right' : 'unsure-right';
}

/**
 * 단계에 맞는 복습 간격. 시험이 남아 있으면 남은 시간의 1/3을 넘지 않게 줄인다
 * (시험 8일 전이면 길어도 2.7일, 하루 전이면 8시간 — 시험 전에 두세 번은 더 돌아온다).
 */
export function reviewInterval(box: number, now: number, examAt?: number): number {
  const base = BOX_INTERVALS[Math.max(1, Math.min(MAX_BOX, box)) - 1]!;
  if (examAt === undefined || !Number.isFinite(examAt) || examAt <= now) return base;
  return Math.min(base, Math.max(SHORTEST, (examAt - now) / 3));
}

/**
 * 전투 한 번에서 이 개념에 처음 고른 답들(몹은 여러 문제)을 기억에 반영한다. 가장 나쁜 답이 기준이다.
 * knownBefore = 기억 기록은 없지만 전에 이미 깬 개념 (기억 단계가 생기기 전에 배운 것).
 * 그런 개념의 첫 점검을 확신하고 맞히면 1단계를 이미 지난 것으로 보고 2단계에서 시작한다 — 10분 뒤에 한꺼번에 또 몰려오지 않게.
 */
export function applyBattle(prev: ConceptMemory | undefined, outcomes: readonly AnswerOutcome[], now: number, examAt?: number, knownBefore = false): ConceptMemory | undefined {
  if (!outcomes.length) return prev;
  const worst = worstOutcome(outcomes);
  const due = !prev || now >= prev.dueAt;
  let box = prev?.box ?? (knownBefore ? 1 : 0);
  let dueAt = prev?.dueAt ?? now;
  if (worst === 'sure-right') {
    if (due) {
      box = Math.min(MAX_BOX, box + 1);
      dueAt = now + reviewInterval(box, now, examAt);
    }
  } else if (worst === 'unsure-right') {
    if (due) {
      // 애매하게라도 때가 된 뒤 맞혔으면 1단계(10분)에 묶어 두지 않는다 — 2단계까지는 올리고, 그 위로는 확신해야 오른다
      box = box === 0 ? 1 : Math.max(2, box);
      dueAt = now + Math.max(SHORTEST, reviewInterval(box, now, examAt) / 2);
    }
  } else if (worst === 'hint') {
    box = Math.max(1, box - 1);
    dueAt = now + SHORTEST;
  } else {
    box = 1;
    dueAt = now + SHORTEST;
  }
  const count = (test: (outcome: AnswerOutcome) => boolean) => outcomes.filter(test).length;
  return {
    box,
    dueAt,
    lastAt: now,
    // 착각 표시는 복습 때가 된 뒤 맞혀야 지운다 (해설을 읽고 바로 다시 맞힌 건 바로잡은 증거가 아니다)
    misconception: worst === 'sure-wrong' ? true : isRight(worst) && due ? false : prev?.misconception ?? false,
    seen: (prev?.seen ?? 0) + outcomes.length,
    right: (prev?.right ?? 0) + count(isRight),
    sure: (prev?.sure ?? 0) + count(isSure),
    sureRight: (prev?.sureRight ?? 0) + count((outcome) => outcome === 'sure-right'),
    hints: (prev?.hints ?? 0) + count((outcome) => outcome === 'hint'),
    missed: prev?.missed ?? [],
    ...(prev?.missedAt ? { missedAt: prev.missedAt } : {}),
  };
}

/** 전투에서 답한 문제 하나 (재출제된 문제 포함). 오답 노트 문제를 '방금 봤는지' 가리는 데만 쓴다 */
export interface SeenAnswer {
  nodeId: string;
  questionId: string;
  at: number;
}

type NoteRecord = Pick<ConceptMemory, 'missed' | 'missedAt'> & { lastAt?: number };

/** 오답 노트 문제에 마지막으로 답한 시각. 문제별 시각이 없는 옛 기록은 그 개념에 마지막으로 답한 시각으로 친다 */
const seenAtOf = (record: NoteRecord, questionId: string) => record.missedAt?.[questionId] ?? record.lastAt ?? Number.NEGATIVE_INFINITY;

/** 오답 노트의 이 문제를 지금(at) 힌트 없이 맞히면 뗄 수 있는지 — 마지막으로 답한 지 10분이 지났는지 */
export function missedRested(memory: NoteRecord, questionId: string, at: number): boolean {
  return at - seenAtOf(memory, questionId) >= SHORTEST;
}

/** 오답 노트와 문제별로 마지막에 답한 시각 */
export interface MissedNote {
  missed: string[];
  missedAt: Record<string, number>;
}

/**
 * 오답 노트 갱신: 틀린 문제는 맨 뒤에 붙이고, 힌트 없이 맞힌 문제는 뗀다.
 * 그 문제에 마지막으로 답한 지 10분이 안 됐으면(해설을 읽은 직후) 맞혀도 떼지 않는다 — 기억해 낸 게 아니라 방금 본 답이다.
 * 남겨 두는 문제는 자리를 그대로 두고 시각만 새로 적는다 (맨 뒤는 늘 가장 최근에 틀린 문제다).
 * seen = 이 전투에서 답한 모든 문제 (재출제 포함). 노트에 남은 문제를 재출제로 다시 봤으면 그 시각도 '방금 본' 것으로 적는다.
 */
export function nextNote(
  prev: NoteRecord | undefined,
  answers: readonly Pick<FirstAnswer, 'questionId' | 'outcome' | 'at'>[],
  now: number,
  seen: readonly Pick<SeenAnswer, 'questionId' | 'at'>[] = [],
): MissedNote {
  let missed = [...(prev?.missed ?? [])];
  const seenAt: Record<string, number> = {};
  if (prev) for (const id of missed) seenAt[id] = seenAtOf(prev, id);
  for (const { questionId, outcome, at } of answers) {
    if (!questionId) continue;
    const answeredAt = at ?? now;
    const onNote = missed.includes(questionId);
    if (outcome === 'sure-wrong' || outcome === 'unsure-wrong') {
      missed = [...missed.filter((id) => id !== questionId), questionId];
      seenAt[questionId] = answeredAt;
    } else if (onNote) {
      const rested = answeredAt - (seenAt[questionId] ?? Number.NEGATIVE_INFINITY) >= SHORTEST;
      if (outcome === 'hint' || !rested) seenAt[questionId] = answeredAt;
      else missed = missed.filter((id) => id !== questionId);
    }
  }
  missed = missed.slice(-MISSED_LIMIT);
  for (const { questionId, at } of seen) {
    if (missed.includes(questionId)) seenAt[questionId] = Math.max(seenAt[questionId] ?? at, at);
  }
  const missedAt: Record<string, number> = {};
  for (const id of missed) {
    const at = seenAt[id];
    if (at !== undefined && Number.isFinite(at)) missedAt[id] = at;
  }
  return { missed, missedAt };
}

/**
 * 저장소에서 읽은 기록을 지금 시각과 시험 날짜에 맞게 다듬는다 (저장된 값은 건드리지 않는다).
 * - 마지막으로 푼 시각이 미래면 지금으로 당긴다 (기기 시계가 앞서 있었던 경우).
 * - 다음 복습 때는 마지막으로 푼 때부터 그 단계의 간격을 넘지 않게 한다. 시험 날짜가 나중에 생기거나 당겨져도
 *   '시험 전에 다시 돌아오게'가 지켜지고, 잘못된 먼 미래 값도 스스로 풀린다.
 * 바뀐 게 없으면 받은 객체를 그대로 돌려준다.
 */
export function tidyBook(book: MemoryBook, now: number, examAt?: number): MemoryBook {
  let changed = false;
  const next: Record<string, ConceptMemory> = {};
  for (const [nodeId, memory] of Object.entries(book)) {
    const lastAt = Math.min(memory.lastAt, now);
    const dueAt = Math.min(memory.dueAt, lastAt + reviewInterval(memory.box, lastAt, examAt));
    if (lastAt === memory.lastAt && dueAt === memory.dueAt) { next[nodeId] = memory; continue; }
    next[nodeId] = { ...memory, lastAt, dueAt };
    changed = true;
  }
  return changed ? next : book;
}

/** 전투에서 칸(개념) 하나에 처음 고른 답 */
export interface FirstAnswer {
  slot: number;
  nodeId: string;
  outcome: AnswerOutcome;
  /** 그때 나온 문제 (오답 노트용) */
  questionId?: string;
  /** 답을 고른 시각 (ms). 없으면 전투를 연 시각으로 친다 */
  at?: number;
}

/** 전투 한 번이 개념 하나의 기억을 어떻게 바꿨는지 */
export interface MemoryChange {
  nodeId: string;
  before?: ConceptMemory;
  after: ConceptMemory;
  /** 이 전투에서 그 개념에 고른 답 중 가장 나쁜 것 */
  outcome: AnswerOutcome;
}

export const worstOutcome = (outcomes: readonly AnswerOutcome[]) => outcomes.reduce((a, b) => (SEVERITY[b] > SEVERITY[a] ? b : a));

/**
 * 전투를 열 때의 기억(book)에 지금까지 처음 고른 답을 반영한 결과. 같은 답 목록이면 늘 같은 결과다.
 * 다음 복습 때는 그 개념에 마지막으로 답한 시각부터 잰다 (긴 전투 끝에 '10분 뒤'가 이미 지나 있지 않게).
 */
export function battleMemoryChanges(book: MemoryBook, answers: readonly FirstAnswer[], now: number, examAt?: number, known?: ReadonlySet<string>, seen: readonly SeenAnswer[] = []): MemoryChange[] {
  const byNode = new Map<string, FirstAnswer[]>();
  for (const answer of answers) {
    const list = byNode.get(answer.nodeId);
    if (list) list.push(answer); else byNode.set(answer.nodeId, [answer]);
  }
  return [...byNode].flatMap(([nodeId, nodeAnswers]) => {
    const before = book[nodeId];
    const outcomes = nodeAnswers.map((answer) => answer.outcome);
    const answeredAt = Math.max(now, ...nodeAnswers.map((answer) => answer.at ?? now));
    const applied = applyBattle(before, outcomes, answeredAt, examAt, !before && Boolean(known?.has(nodeId)));
    if (!applied) return [];
    const note = nextNote(before, nodeAnswers, now, seen.filter((answer) => answer.nodeId === nodeId));
    const after: ConceptMemory = { ...applied, missed: note.missed, missedAt: Object.keys(note.missedAt).length ? note.missedAt : undefined };
    return [{ nodeId, before, after, outcome: worstOutcome(outcomes) }];
  });
}

const sameNote = (a: Pick<ConceptMemory, 'missed' | 'missedAt'>, b: Pick<ConceptMemory, 'missed' | 'missedAt'>) =>
  a.missed.length === b.missed.length && a.missed.every((id, index) => id === b.missed[index] && a.missedAt?.[id] === b.missedAt?.[id]);

/**
 * 지금 저장해도 되는 변화만 고른다. 틀리거나 힌트를 본 개념은 바로, 맞힌 개념은 이번 판에서 그 개념의 칸을 모두 답한 뒤에.
 * 아직 칸이 남은 개념도 오답 노트(뗀 문제 · 방금 본 시각)는 바로 남긴다 — 단계와 다음 복습 때만 미룬다.
 * roundNodeIds = 이번 판의 칸별 개념 id.
 */
export function settledChanges(changes: readonly MemoryChange[], answers: readonly FirstAnswer[], roundNodeIds: readonly string[]): MemoryChange[] {
  const count = (list: readonly string[], nodeId: string) => list.filter((id) => id === nodeId).length;
  const answered = answers.map((answer) => answer.nodeId);
  return changes.flatMap((change) => {
    if (!isRight(change.outcome) || count(answered, change.nodeId) >= count(roundNodeIds, change.nodeId)) return [change];
    const { before, after } = change;
    if (!before || sameNote(before, after)) return [];
    return [{ ...change, after: { ...before, missed: after.missed, missedAt: after.missedAt } }];
  });
}

/** 맵 · 복습 패널에서 쓰는 네 가지 상태 */
export type MemoryState = 'none' | 'weak' | 'learning' | 'solid';

export function memoryState(memory: ConceptMemory | undefined): MemoryState {
  if (!memory) return 'none';
  if (memory.misconception || memory.box <= 1) return 'weak';
  return memory.box >= 4 ? 'solid' : 'learning';
}

/** 복습 후보 — 기록이 없어도 전에 깬 개념이면 '첫 점검' 대상이다 */
export interface ReviewCandidate {
  nodeId: string;
  memory?: ConceptMemory;
  /** 몹을 이겨서 한 번은 배운 개념 */
  cleared: boolean;
}

export function isDue(candidate: ReviewCandidate, now: number): boolean {
  return candidate.memory ? now >= candidate.memory.dueAt : candidate.cleared;
}

/** 기록 없는 개념은 1단계와 2단계 사이로 친다 */
const boxRank = (candidate: ReviewCandidate) => candidate.memory?.box ?? 1.5;

/** 지금 복습할 개념. 착각 → 낮은 단계 → 오래 밀린 순서 */
export function dueConcepts<T extends ReviewCandidate>(candidates: readonly T[], now: number): T[] {
  return candidates.filter((candidate) => isDue(candidate, now)).sort((a, b) =>
    Number(b.memory?.misconception ?? false) - Number(a.memory?.misconception ?? false)
    || boxRank(a) - boxRank(b)
    || (a.memory?.dueAt ?? 0) - (b.memory?.dueAt ?? 0));
}

/** 때가 안 됐어도 미리 풀어 볼 약한 개념. 착각 → 낮은 단계 → 낮은 정답률 → 오래 안 본 순서 */
export function weakestConcepts<T extends ReviewCandidate>(candidates: readonly T[]): T[] {
  const rate = (candidate: ReviewCandidate) => candidate.memory?.seen ? candidate.memory.right / candidate.memory.seen : 0.5;
  return candidates.filter((candidate) => candidate.memory || candidate.cleared).sort((a, b) =>
    Number(b.memory?.misconception ?? false) - Number(a.memory?.misconception ?? false)
    || boxRank(a) - boxRank(b)
    || rate(a) - rate(b)
    || (a.memory?.lastAt ?? 0) - (b.memory?.lastAt ?? 0));
}

/** 아직 때가 안 된 개념 중 가장 먼저 돌아오는 시각 */
export function nextDueAt(candidates: readonly ReviewCandidate[], now: number): number | undefined {
  const times = candidates.flatMap((candidate) => candidate.memory && candidate.memory.dueAt > now ? [candidate.memory.dueAt] : []);
  return times.length ? Math.min(...times) : undefined;
}

export interface MemorySummary {
  none: number;
  weak: number;
  learning: number;
  solid: number;
  due: number;
  misconceptions: number;
}

export function summarizeMemory(candidates: readonly ReviewCandidate[], now: number): MemorySummary {
  const summary: MemorySummary = { none: 0, weak: 0, learning: 0, solid: 0, due: 0, misconceptions: 0 };
  for (const candidate of candidates) {
    summary[memoryState(candidate.memory)] += 1;
    if (isDue(candidate, now)) summary.due += 1;
    if (candidate.memory?.misconception) summary.misconceptions += 1;
  }
  return summary;
}

/** 지도 · 도감에 얹는 개념별 기억 표시. 한 번도 겨뤄 보지 않은 개념에는 만들지 않는다 */
export interface MemoryMark {
  state: MemoryState;
  /** 기억 단계 (기록이 없으면 0) */
  box: number;
  /** 지금 복습할 때가 된 개념 */
  due: boolean;
  /** 다음 복습 시각 (기록이 없으면 undefined) */
  dueAt?: number;
  /** 확신하고 틀린 뒤 아직 바로잡지 못한 개념 */
  misconception: boolean;
}

export function memoryMarks(candidates: readonly ReviewCandidate[], now: number): Map<string, MemoryMark> {
  const marks = new Map<string, MemoryMark>();
  for (const candidate of candidates) {
    const { memory } = candidate;
    if (!memory && !candidate.cleared) continue;
    marks.set(candidate.nodeId, { state: memoryState(memory), box: memory?.box ?? 0, due: isDue(candidate, now), dueAt: memory?.dueAt, misconception: memory?.misconception ?? false });
  }
  return marks;
}

/** 확신도 점검: 확신한 답과 애매한 답이 각각 얼마나 맞았는지 */
export interface Calibration {
  sure: number;
  sureRight: number;
  unsure: number;
  unsureRight: number;
}

export function calibrationOf(memories: readonly (ConceptMemory | undefined)[]): Calibration {
  const total: Calibration = { sure: 0, sureRight: 0, unsure: 0, unsureRight: 0 };
  for (const memory of memories) {
    if (!memory) continue;
    total.sure += memory.sure;
    total.sureRight += memory.sureRight;
    total.unsure += Math.max(0, memory.seen - memory.sure - memory.hints);
    total.unsureRight += Math.max(0, memory.right - memory.sureRight);
  }
  return total;
}

/** 확신도 기록이 이만큼 쌓여야 조언을 한다 (몇 문제로 단정하지 않는다) */
const ADVICE_MIN_ANSWERS = 5;

/**
 * 확신도 기록에서 읽히는 버릇 한 줄. 확신한 답이 자주 틀리면 과신, 애매하다고 고른 답이 거의 맞으면 지나친 조심.
 * 기록이 적거나 뚜렷한 버릇이 없으면 null.
 */
export function calibrationAdvice(calibration: Calibration): { tone: 'over' | 'under' | 'good'; text: string } | null {
  const { sure, sureRight, unsure, unsureRight } = calibration;
  if (sure >= ADVICE_MIN_ANSWERS) {
    const wrongRate = 1 - sureRight / sure;
    if (wrongRate >= 0.25) return { tone: 'over', text: `확신한 답 ${sure}개 중 ${sure - sureRight}개가 틀렸어요. 확신이 들어도 주어와 범위를 한 번 더 따져 보세요.` };
  }
  if (unsure >= ADVICE_MIN_ANSWERS && unsureRight / unsure >= 0.85) {
    return { tone: 'under', text: `애매하다고 고른 답 ${unsure}개 중 ${unsureRight}개가 맞았어요. 아는 건 확신 칸으로 골라도 돼요.` };
  }
  if (sure >= ADVICE_MIN_ANSWERS && sureRight / sure >= 0.9) return { tone: 'good', text: '확신한 답은 거의 다 맞았어요. 확신하는 감이 정확해요.' };
  return null;
}

/** 그날 0시 (쓰는 사람 시간대) */
const dayStart = (ms: number) => { const date = new Date(ms); return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(); };

/** 시험까지 남은 날 — 사이트의 D-day와 같게 달력 날짜로 센다 (시험 날은 하루 내내 0). 시험 날이 지났으면 null */
export function daysUntil(examAt: number | undefined, now: number): number | null {
  if (examAt === undefined || !Number.isFinite(examAt)) return null;
  const days = Math.round((dayStart(examAt) - dayStart(now)) / DAY);
  return days < 0 ? null : days;
}

/** 오늘 겨뤄 본 개념 수와 곧 돌아올 개념 수 — 하루 공부량을 가늠하는 용도 (달력 날짜 기준) */
export interface ReviewForecast {
  /** 오늘 한 번이라도 겨뤄 본 개념 */
  doneToday: number;
  /** 지금은 아니지만 오늘 안에 다시 올 개념 */
  laterToday: number;
  tomorrow: number;
  /** 지금부터 7일 안에 돌아올 개념 (오늘 · 내일 것 포함) */
  week: number;
}

export function reviewForecast(candidates: readonly ReviewCandidate[], now: number): ReviewForecast {
  const today = dayStart(now);
  const forecast: ReviewForecast = { doneToday: 0, laterToday: 0, tomorrow: 0, week: 0 };
  for (const { memory } of candidates) {
    if (!memory) continue;
    if (memory.lastAt >= today && memory.lastAt <= now) forecast.doneToday += 1;
    if (memory.dueAt <= now) continue;
    if (memory.dueAt < today + DAY) forecast.laterToday += 1;
    else if (memory.dueAt < today + 2 * DAY) forecast.tomorrow += 1;
    if (memory.dueAt < now + 7 * DAY) forecast.week += 1;
  }
  return forecast;
}

/** 시험 전까지 아직 겨뤄 보지 않은 개념을 한 번씩 만나려면 하루에 몇 개씩인지 (시험 날은 빼고 센다). 남은 날이 없거나 다 만났으면 null */
export function examPace(candidates: readonly ReviewCandidate[], now: number, examAt?: number): { untested: number; perDay: number; daysLeft: number } | null {
  const daysLeft = daysUntil(examAt, now);
  if (daysLeft === null || examAt === undefined || examAt <= now) return null;
  const untested = candidates.filter((candidate) => !candidate.memory && !candidate.cleared).length;
  if (!untested) return null;
  return { untested, perDay: Math.ceil(untested / Math.max(1, daysLeft)), daysLeft };
}

/** 다음 복습까지 남은 시간을 짧은 말로 */
export function dueLabel(dueAt: number, now: number): string {
  const left = dueAt - now;
  if (left <= 0) return '지금';
  if (left < 59.5 * MINUTE) return `${Math.max(1, Math.round(left / MINUTE))}분 뒤`;
  // 하루가 넘어가면 달력 날짜로 센다 (밤 11시의 '내일'이 모레가 되지 않게)
  const days = Math.round((dayStart(dueAt) - dayStart(now)) / DAY);
  if (days <= 0 || left < 12 * HOUR) return `${Math.max(1, Math.round(left / HOUR))}시간 뒤`;
  return days === 1 ? '내일' : `${days}일 뒤`;
}
