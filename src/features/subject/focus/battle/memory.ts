/**
 * 탐험 맵 기억 관리 — 개념마다 "얼마나 단단히 기억하는지"를 단계로 남기고 다음 복습 때를 정한다.
 * 한 번 깨면 끝이던 전투를, 잊을 때쯤 다시 꺼내 푸는 간격 복습으로 바꾼다.
 * - 전투마다 개념별 '처음 고른 답'만 본다. 해설을 읽은 뒤 다시 맞힌 답은 기억의 증거가 아니다.
 * - 복습 때가 된 개념을 확신하고 맞히면 단계가 오른다. 애매하게 맞히면 제자리, 틀리면 1단계로 돌아간다.
 * - 때가 되기 전에 몰아서 풀면 단계가 오르지 않는다 (틀린 것만 반영한다).
 * - 확신하고 틀린 개념은 '착각'으로 표시해 맨 먼저 다시 묻는다.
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
}

export type MemoryBook = Readonly<Record<string, ConceptMemory>>;

export const MAX_BOX = 5;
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

/** 전투 한 번에서 이 개념에 처음 고른 답들(몹은 여러 문제)을 기억에 반영한다. 가장 나쁜 답이 기준이다 */
export function applyBattle(prev: ConceptMemory | undefined, outcomes: readonly AnswerOutcome[], now: number, examAt?: number): ConceptMemory | undefined {
  if (!outcomes.length) return prev;
  const worst = worstOutcome(outcomes);
  const due = !prev || now >= prev.dueAt;
  let box = prev?.box ?? 0;
  let dueAt = prev?.dueAt ?? now;
  if (worst === 'sure-right') {
    if (due) {
      box = Math.min(MAX_BOX, box + 1);
      dueAt = now + reviewInterval(box, now, examAt);
    }
  } else if (worst === 'unsure-right') {
    if (due) {
      box = Math.max(1, box);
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
    misconception: worst === 'sure-wrong' ? true : isRight(worst) ? false : prev?.misconception ?? false,
    seen: (prev?.seen ?? 0) + outcomes.length,
    right: (prev?.right ?? 0) + count(isRight),
    sure: (prev?.sure ?? 0) + count(isSure),
    sureRight: (prev?.sureRight ?? 0) + count((outcome) => outcome === 'sure-right'),
    hints: (prev?.hints ?? 0) + count((outcome) => outcome === 'hint'),
  };
}

/** 전투에서 칸(개념) 하나에 처음 고른 답 */
export interface FirstAnswer {
  slot: number;
  nodeId: string;
  outcome: AnswerOutcome;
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

/** 전투를 열 때의 기억(book)에 지금까지 처음 고른 답을 반영한 결과. 같은 답 목록이면 늘 같은 결과다 */
export function battleMemoryChanges(book: MemoryBook, answers: readonly FirstAnswer[], now: number, examAt?: number): MemoryChange[] {
  const byNode = new Map<string, AnswerOutcome[]>();
  for (const answer of answers) {
    const list = byNode.get(answer.nodeId);
    if (list) list.push(answer.outcome); else byNode.set(answer.nodeId, [answer.outcome]);
  }
  return [...byNode].flatMap(([nodeId, outcomes]) => {
    const before = book[nodeId];
    const after = applyBattle(before, outcomes, now, examAt);
    return after ? [{ nodeId, before, after, outcome: worstOutcome(outcomes) }] : [];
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

/** 다음 복습까지 남은 시간을 짧은 말로 */
export function dueLabel(dueAt: number, now: number): string {
  const left = dueAt - now;
  if (left <= 0) return '지금';
  if (left < HOUR) return `${Math.max(1, Math.round(left / MINUTE))}분 뒤`;
  if (left < 20 * HOUR) return `${Math.round(left / HOUR)}시간 뒤`;
  if (left < 36 * HOUR) return '내일';
  return `${Math.round(left / DAY)}일 뒤`;
}
