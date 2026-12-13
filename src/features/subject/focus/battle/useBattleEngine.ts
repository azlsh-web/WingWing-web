/**
 * 고속 OX 인출 전투 순수 상태 머신 + React 훅.
 * - 매 전투 시작 및 재도전 시 모든 개념이 복습되도록 개념 단위로 문항을 추출한다.
 * - 체력바 한 칸 = 개념 하나. 한 칸은 SEGMENT_HP(3)만큼의 체력을 가진다.
 * - 크리티컬 정답(±2): 그 칸에 남은 체력을 한 번에 전부 깎고 통과 + 콤보 증가.
 * - 그냥 정답(±1): 1/3칸 깎음. 3번 쌓이면 통과, 덜 쌓였으면 같은 개념의 다른 질문으로 뒤로 재출제.
 * - 가운데(0): 보스 힌트를 확인하고 같은 문항으로 돌아감.
 * - 오답: 피해 없음(쌓인 진행은 유지) + 콤보 초기화 + 같은 개념의 다른 질문으로 뒤로 재출제.
 * - 칸(개념)마다 처음 고른 답을 firstAnswers에 남긴다. 기억 단계(memory.ts)는 이 답만 본다.
 */
import { useCallback, useEffect, useState } from 'react';
import { outcomeOf, type FirstAnswer, type SeenAnswer } from './memory';
import { pickRotatedRound, recordAskedQuestionIds } from './questionPicker';
import type { BattleQuestion, BattleSessionConfig, ConfidenceZone } from './types';

export interface QueueItem {
  question: BattleQuestion;
  remainingHp: number;
  maxHp: number;
  /** 체력바에서 이 개념이 차지하는 고정 칸 번호 (재출제돼도 같은 칸) */
  slot: number;
}

export type FeedbackKind = 'hit-full' | 'hit-fever' | 'hit-half' | 'dodge' | 'wrong-strong' | 'wrong-mild';

export interface BattleFeedback {
  kind: FeedbackKind;
  damage: number;
  comboAfter: number;
  bossLine: string;
  explanation: string;
  question: BattleQuestion;
  /** true면 짧은 타격 연출 후 자동으로 다음 OX로 바로 넘어감 */
  fastAdvance: boolean;
  willRequeue: boolean;
  /** 재출제 시 같은 개념의 다른 문항으로 바뀌어 들어갔는지 여부 */
  requeuedDifferent: boolean;
  /** 이번 답으로 체력바 한 칸이 완전히 깨졌는지 (칸 파괴 연출용) */
  segmentCleared: boolean;
  /** 사용자가 고른 판정 구간 (고른 답 연출용) */
  zone: ConfidenceZone;
  /** 이번 답이 깎은 체력바 칸 번호 */
  slot: number;
}

export type BattleStage = 'question' | 'feedback' | 'victory';

export interface BattleState {
  stage: BattleStage;
  queue: QueueItem[];
  roundQuestionIds: string[];
  /** 이번 전투의 전체 문제(보스 체력바 세로 칸) 수 */
  totalSegments: number;
  /** 같은 개념 재출제 시 문항을 바꿔 묻기 위한 전체 후보 풀 */
  pool: readonly BattleQuestion[];
  /** 이번 전투에서 문항 ID별 출제(큐 투입) 횟수 */
  askedCounts: Record<string, number>;
  bossHp: number;
  bossMaxHp: number;
  combo: number;
  maxCombo: number;
  totalAttempts: number;
  reviewNotes: Record<string, { prompt: string; explanation: string; tags: ('오답' | '모르겠음' | '애매함')[] }>;
  /** 답을 고르기 전에 힌트를 본 칸 */
  peekedSlots: number[];
  /** 칸마다 처음 고른 답 (재출제된 문제의 답은 넣지 않는다) */
  firstAnswers: FirstAnswer[];
  /** 답한 모든 문제와 그 시각 (재출제 포함). 오답 노트 문제를 방금 봤는지 가리는 데 쓴다 */
  seenAnswers: SeenAnswer[];
  feedback: BattleFeedback | null;
}

/** 체력바 한 칸의 체력. 그냥 정답은 1씩 깎여 3번에 한 칸이 깨진다. */
export const SEGMENT_HP = 3;
export const SOFT_HIT_DAMAGE = 1;

function sumQueueHp(queue: readonly QueueItem[]): number {
  return queue.reduce((acc, item) => acc + item.remainingHp, 0);
}

function countDistinctConcepts(questions: readonly BattleQuestion[]): number {
  const keys = new Set<string>();
  for (const q of questions) {
    keys.add(q.conceptKey ? `${q.nodeId}:${q.conceptKey}` : q.id);
  }
  return keys.size;
}

/**
 * 크리티컬에 실패한 개념을 다시 물어볼 때, 같은 개념(nodeId + conceptKey)에 준비된
 * 여러 질문 중 직전 문항과 다르고 아직 적게 나온 질문을 우선 고른다.
 */
function pickFollowUpQuestion(
  current: BattleQuestion,
  pool: readonly BattleQuestion[],
  restQueue: readonly QueueItem[],
  askedCounts: Readonly<Record<string, number>>,
  rng: () => number,
): BattleQuestion {
  if (!current.conceptKey) return current;
  const sameConcept = pool.filter(
    (q) => q.nodeId === current.nodeId && q.conceptKey === current.conceptKey && q.id !== current.id,
  );
  if (sameConcept.length === 0) return current;

  const queuedIds = new Set(restQueue.map((item) => item.question.id));
  const notInQueue = sameConcept.filter((q) => !queuedIds.has(q.id));
  const candidates = notInQueue.length > 0 ? notInQueue : sameConcept;

  let minAsked = Infinity;
  for (const q of candidates) {
    const count = askedCounts[q.id] ?? 0;
    if (count < minAsked) minAsked = count;
  }
  const freshest = candidates.filter((q) => (askedCounts[q.id] ?? 0) === minAsked);
  const picked = freshest[Math.floor(rng() * freshest.length)];
  return picked ?? current;
}

/** 오답 노트에 있는 문제가 풀에 있으면, 같은 개념으로 뽑힌 문제 자리에 그 문제를 넣는다 (칸 수와 순서는 그대로). 지금 맞히면 뗄 수 있는 문제부터, 그 안에서는 가장 최근에 틀린 문제부터 */
function preferMissed(round: readonly BattleQuestion[], config: BattleSessionConfig): BattleQuestion[] {
  const order = config.preferQuestionIds ?? [];
  const prefer = new Set(order);
  if (!prefer.size) return [...round];
  const used = new Set(round.map((question) => question.id));
  return round.map((question) => {
    // preferQuestionIds는 개념별로 뒤에 적힌 문제가 먼저다. 뽑힌 문제가 이미 오답 노트 문제여도, 더 먼저 물을 문제가 남아 있으면 바꾼다
    const best = config.questions.filter((candidate) => prefer.has(candidate.id) && (candidate.id === question.id || !used.has(candidate.id))
      && candidate.nodeId === question.nodeId && candidate.conceptKey === question.conceptKey)
      .sort((a, b) => order.lastIndexOf(b.id) - order.lastIndexOf(a.id))[0];
    if (!best || best.id === question.id) return question;
    used.delete(question.id);
    used.add(best.id);
    return best;
  });
}

export function createInitialBattleState(
  config: BattleSessionConfig,
  options?: { rng?: () => number },
): BattleState {
  const defaultRoundSize =
    config.kind === 'chapter-boss'
      ? config.questions.length
      : Math.min(config.questions.length, Math.max(Math.min(2, config.questions.length), countDistinctConcepts(config.questions)));
  const roundSize = config.roundSize ?? defaultRoundSize;
  const roundQuestions =
    config.questions.length > 1
      ? pickRotatedRound(config.questions, {
          battleKey: config.battleKey,
          roundSize,
          record: false,
          rng: options?.rng,
        })
      : [...config.questions];

  const queue: QueueItem[] = preferMissed(roundQuestions, config).map((question, slot) => ({
    question,
    remainingHp: SEGMENT_HP,
    maxHp: SEGMENT_HP,
    slot,
  }));
  const askedCounts: Record<string, number> = {};
  for (const { question } of queue) {
    askedCounts[question.id] = (askedCounts[question.id] ?? 0) + 1;
  }
  const totalSegments = queue.length;
  const totalHp = totalSegments * SEGMENT_HP;

  return {
    stage: queue.length ? 'question' : 'victory',
    queue,
    roundQuestionIds: queue.map((item) => item.question.id),
    totalSegments,
    pool: config.questions,
    askedCounts,
    bossHp: totalHp,
    bossMaxHp: Math.max(SEGMENT_HP, totalHp),
    combo: 0,
    maxCombo: 0,
    totalAttempts: 0,
    reviewNotes: {},
    peekedSlots: [],
    firstAnswers: [],
    seenAnswers: [],
    feedback: null,
  };
}

function addReviewTag(
  notes: BattleState['reviewNotes'],
  q: BattleQuestion,
  tag: '오답' | '모르겠음' | '애매함',
): BattleState['reviewNotes'] {
  const prev = notes[q.id];
  const tags = prev ? (prev.tags.includes(tag) ? prev.tags : [...prev.tags, tag]) : [tag];
  return { ...notes, [q.id]: { prompt: q.prompt, explanation: q.explanation, tags } };
}

/** 크리티컬은 그 칸에 남은 체력 전부, 그냥 정답은 1/3칸을 깎는다 */
export function getOxDamage(item: QueueItem, isStrong: boolean): number {
  return isStrong ? item.remainingHp : Math.min(SOFT_HIT_DAMAGE, item.remainingHp);
}

export function submitOxAnswer(
  state: BattleState,
  zone: ConfidenceZone,
  rng: () => number = Math.random,
  /** 답을 고른 시각 (ms). 다음 복습 때를 이 시각부터 잰다 */
  at?: number,
): BattleState {
  if (state.stage !== 'question' || !state.queue.length) return state;
  const [head, ...rest] = state.queue;
  if (!head) return state;
  const q = head.question;
  const answered = state.firstAnswers.some((entry) => entry.slot === head.slot);

  if (zone === 0) {
    return {
      ...state,
      stage: 'feedback',
      totalAttempts: state.totalAttempts + 1,
      reviewNotes: addReviewTag(state.reviewNotes, q, '모르겠음'),
      peekedSlots: answered || state.peekedSlots.includes(head.slot) ? state.peekedSlots : [...state.peekedSlots, head.slot],
      feedback: {
        kind: 'dodge',
        damage: 0,
        comboAfter: state.combo,
        bossLine: q.bossTalk.hintOnCenter,
        explanation: q.explanation,
        question: q,
        fastAdvance: false,
        willRequeue: false,
        requeuedDifferent: false,
        segmentCleared: false,
        zone,
        slot: head.slot,
      },
    };
  }

  // 재출제할 때도 그 칸에 쌓인 진행(남은 체력)은 그대로 들고 간다
  const requeueSameConcept = (
    remainingHp: number,
  ): { nextQueue: QueueItem[]; nextAsked: Record<string, number>; swapped: boolean } => {
    const nextQuestion = pickFollowUpQuestion(q, state.pool, rest, state.askedCounts, rng);
    const nextAsked: Record<string, number> = {
      ...state.askedCounts,
      [nextQuestion.id]: (state.askedCounts[nextQuestion.id] ?? 0) + 1,
    };
    return {
      nextQueue: [...rest, { question: nextQuestion, remainingHp, maxHp: head.maxHp, slot: head.slot }],
      nextAsked,
      swapped: nextQuestion.id !== q.id,
    };
  };

  const pickedTrue = zone > 0;
  const correct = pickedTrue === q.answer;
  const isStrong = Math.abs(zone) === 2;
  const firstAnswers = answered ? state.firstAnswers : [
    ...state.firstAnswers,
    { slot: head.slot, nodeId: q.nodeId, outcome: outcomeOf(zone, correct, state.peekedSlots.includes(head.slot)), questionId: q.id, ...(at === undefined ? {} : { at }) },
  ];
  const seenAnswers = at === undefined ? state.seenAnswers : [...state.seenAnswers, { nodeId: q.nodeId, questionId: q.id, at }];

  if (correct && isStrong) {
    const rawDamage = getOxDamage(head, true);
    const nextQueue = rest;
    const nextCombo = state.combo + 1;
    const kind: FeedbackKind = nextCombo >= 3 ? 'hit-fever' : 'hit-full';

    return {
      ...state,
      stage: 'feedback',
      bossHp: sumQueueHp(nextQueue),
      combo: nextCombo,
      maxCombo: Math.max(state.maxCombo, nextCombo),
      totalAttempts: state.totalAttempts + 1,
      queue: nextQueue,
      firstAnswers,
      seenAnswers,
      feedback: {
        kind,
        damage: rawDamage,
        comboAfter: nextCombo,
        bossLine: q.bossTalk.panicOnHit,
        explanation: q.explanation,
        question: q,
        // 정답도 해설을 충분히 읽은 뒤 Space로 넘기도록 자동 전환을 끈다
        fastAdvance: false,
        willRequeue: false,
        requeuedDifferent: false,
        segmentCleared: true,
        zone,
        slot: head.slot,
      },
    };
  }

  if (correct) {
    // 그냥 정답: 1/3칸만 깎는다. 다 깎이면 통과, 남으면 같은 개념의 다른 질문으로 다시 물어본다
    const damage = getOxDamage(head, false);
    const remainingHp = head.remainingHp - damage;
    const cleared = remainingHp <= 0;
    const requeued = cleared ? null : requeueSameConcept(remainingHp);
    const nextQueue = requeued ? requeued.nextQueue : rest;
    return {
      ...state,
      stage: 'feedback',
      bossHp: sumQueueHp(nextQueue),
      totalAttempts: state.totalAttempts + 1,
      queue: nextQueue,
      askedCounts: requeued ? requeued.nextAsked : state.askedCounts,
      reviewNotes: addReviewTag(state.reviewNotes, q, '애매함'),
      firstAnswers,
      seenAnswers,
      feedback: {
        kind: 'hit-half',
        damage,
        comboAfter: state.combo,
        bossLine: q.bossTalk.panicOnHit,
        explanation: q.explanation,
        question: q,
        fastAdvance: false,
        willRequeue: !cleared,
        requeuedDifferent: requeued?.swapped ?? false,
        segmentCleared: cleared,
        zone,
        slot: head.slot,
      },
    };
  }

  const { nextQueue, nextAsked, swapped } = requeueSameConcept(head.remainingHp);
  return {
    ...state,
    stage: 'feedback',
    combo: 0,
    totalAttempts: state.totalAttempts + 1,
    queue: nextQueue,
    askedCounts: nextAsked,
    reviewNotes: addReviewTag(state.reviewNotes, q, '오답'),
    firstAnswers,
    seenAnswers,
    feedback: {
      kind: isStrong ? 'wrong-strong' : 'wrong-mild',
      damage: 0,
      comboAfter: 0,
      bossLine: q.bossTalk.tauntOnWrong,
      explanation: q.explanation,
      question: q,
      fastAdvance: false,
      willRequeue: true,
      requeuedDifferent: swapped,
      segmentCleared: false,
      zone,
      slot: head.slot,
    },
  };
}

/** 개념별 남은 체력. 통과한 개념의 칸은 0이다. */
export function segmentHps(state: Pick<BattleState, 'queue' | 'totalSegments'>): number[] {
  const hps = new Array<number>(state.totalSegments).fill(0);
  for (const item of state.queue) hps[item.slot] = item.remainingHp;
  return hps;
}

/**
 * 보스 체력바에 그릴 칸 차례. 지금 묻는(또는 방금 맞힌) 개념을 살아 있는 칸 중 맨 오른쪽에 둔다.
 * 합계를 왼쪽부터 채우면 다른 개념이 덜 깎였을 때 칸 경계가 밀려, 한 개념의 크리티컬이
 * 다음 개념 칸까지 깎는 것처럼 보였다. 칸마다 자기 개념 체력만 그려서 깎임이 그 칸을 넘지 않게 한다.
 */
export function healthBarCells(
  state: Pick<BattleState, 'queue' | 'totalSegments' | 'feedback'>,
): { hps: number[]; focusIndex: number } {
  const bySlot = segmentHps(state);
  const focusSlot = state.feedback ? state.feedback.slot : state.queue[0]?.slot;
  const others: number[] = [];
  bySlot.forEach((hp, slot) => {
    if (slot !== focusSlot && hp > 0) others.push(hp);
  });
  const hps = new Array<number>(state.totalSegments).fill(0);
  others.forEach((hp, i) => {
    hps[i] = hp;
  });
  if (focusSlot === undefined) return { hps, focusIndex: -1 };
  hps[others.length] = bySlot[focusSlot] ?? 0;
  return { hps, focusIndex: others.length };
}

/** 합계를 왼쪽부터 채운 칸 (예전 체력바 방식, 테스트에서만 쓴다). */
export function healthBarSegments(hp: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => Math.max(0, Math.min(SEGMENT_HP, hp - index * SEGMENT_HP)));
}

export type VictoryReviewTone = 'wrong' | 'hint' | 'mild';

export interface VictoryReviewItem {
  id: string;
  explanation: string;
  tone: VictoryReviewTone;
  label: '오답' | '힌트' | '애매';
}

/** 결과 화면용 문항 요약 정리: 문항당 대표 상태 하나만 남기고 오답 → 힌트 → 애매 순으로 정렬한다 */
export function buildVictoryReviewItems(reviewNotes: BattleState['reviewNotes']): VictoryReviewItem[] {
  const priority: Record<VictoryReviewTone, number> = { wrong: 0, hint: 1, mild: 2 };
  return Object.entries(reviewNotes)
    .map(([id, note]): VictoryReviewItem => {
      if (note.tags.includes('오답')) {
        return { id, explanation: note.explanation, tone: 'wrong', label: '오답' };
      }
      if (note.tags.includes('모르겠음')) {
        return { id, explanation: note.explanation, tone: 'hint', label: '힌트' };
      }
      return { id, explanation: note.explanation, tone: 'mild', label: '애매' };
    })
    .sort((a, b) => priority[a.tone] - priority[b.tone]);
}

export function advanceAfterFeedback(state: BattleState): BattleState {
  if (state.stage !== 'feedback') return state;
  if (state.queue.length > 0) {
    return { ...state, stage: 'question', feedback: null };
  }
  return { ...state, stage: 'victory', bossHp: 0, feedback: null };
}

export function useBattleEngine(config: BattleSessionConfig) {
  const [state, setState] = useState<BattleState>(() => createInitialBattleState(config));
  const { battleKey, questions, usesGameText } = config;
  const { roundQuestionIds } = state;
  useEffect(() => {
    // 실제 화면에 열린 라운드만 기록한다.
    if (questions.length > 1) recordAskedQuestionIds(battleKey, roundQuestionIds, questions.length, !usesGameText);
  }, [battleKey, roundQuestionIds, questions.length, usesGameText]);
  const answerOx = useCallback((zone: ConfidenceZone) => {
    const at = Date.now();
    setState((s) => submitOxAnswer(s, zone, Math.random, at));
  }, []);
  const next = useCallback(() => setState((s) => advanceAfterFeedback(s)), []);
  // 다시 도전: 방금 판에서 이미 다시 물은 오답 노트 문제를 또 앞세우지 않는다
  const restart = useCallback(() => setState(createInitialBattleState({ ...config, preferQuestionIds: undefined })), [config]);
  return { state, answerOx, next, restart };
}
