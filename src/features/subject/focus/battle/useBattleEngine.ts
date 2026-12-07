/**
 * 고속 OX 인출 전투 순수 상태 머신 + React 훅.
 * - 매 전투 시작 및 재도전 시 모든 개념이 복습되도록 개념 단위로 문항을 추출한다.
 * - 크리티컬 정답(±2): 보스 체력 1칸(-100) 감소 + 해당 개념 통과 + 콤보 증가.
 * - 애매한 정답(±1): 보스 체력 유지(0 피해) + 콤보 유지 + 같은 개념의 다른 질문으로 뒤로 재출제.
 * - 가운데(0): 보스 힌트를 확인하고 같은 문항으로 돌아감.
 * - 오답: 0 피해 + 콤보 초기화 + 같은 개념의 다른 질문으로 뒤로 재출제.
 */
import { useCallback, useEffect, useState } from 'react';
import { pickRotatedRound, recordAskedQuestionIds } from './questionPicker';
import type { BattleQuestion, BattleSessionConfig, ConfidenceZone } from './types';

export interface QueueItem {
  question: BattleQuestion;
  remainingHp: number;
  maxHp: number;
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
  feedback: BattleFeedback | null;
}

const OX_HP = 100;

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

  const queue: QueueItem[] = roundQuestions.map((question) => ({
    question,
    remainingHp: OX_HP,
    maxHp: OX_HP,
  }));
  const askedCounts: Record<string, number> = {};
  for (const q of roundQuestions) {
    askedCounts[q.id] = (askedCounts[q.id] ?? 0) + 1;
  }
  const totalSegments = queue.length;
  const totalHp = totalSegments * OX_HP;

  return {
    stage: queue.length ? 'question' : 'victory',
    queue,
    roundQuestionIds: roundQuestions.map((question) => question.id),
    totalSegments,
    pool: config.questions,
    askedCounts,
    bossHp: totalHp,
    bossMaxHp: Math.max(OX_HP, totalHp),
    combo: 0,
    maxCombo: 0,
    totalAttempts: 0,
    reviewNotes: {},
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

/** 보스 체력은 양끝 크리티컬(±2)로 맞힐 때만 정확히 1칸 깎인다 */
export function getOxDamage(item: QueueItem, isStrong: boolean): number {
  return isStrong ? item.remainingHp : 0;
}

export function submitOxAnswer(
  state: BattleState,
  zone: ConfidenceZone,
  rng: () => number = Math.random,
): BattleState {
  if (state.stage !== 'question' || !state.queue.length) return state;
  const [head, ...rest] = state.queue;
  if (!head) return state;
  const q = head.question;

  if (zone === 0) {
    return {
      ...state,
      stage: 'feedback',
      totalAttempts: state.totalAttempts + 1,
      reviewNotes: addReviewTag(state.reviewNotes, q, '모르겠음'),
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
      },
    };
  }

  const requeueSameConcept = (): { nextQueue: QueueItem[]; nextAsked: Record<string, number>; swapped: boolean } => {
    const nextQuestion = pickFollowUpQuestion(q, state.pool, rest, state.askedCounts, rng);
    const nextAsked: Record<string, number> = {
      ...state.askedCounts,
      [nextQuestion.id]: (state.askedCounts[nextQuestion.id] ?? 0) + 1,
    };
    return {
      nextQueue: [...rest, { question: nextQuestion, remainingHp: OX_HP, maxHp: OX_HP }],
      nextAsked,
      swapped: nextQuestion.id !== q.id,
    };
  };

  const pickedTrue = zone > 0;
  const correct = pickedTrue === q.answer;
  const isStrong = Math.abs(zone) === 2;

  if (correct && isStrong) {
    const rawDamage = getOxDamage(head, true);
    const nextQueue = rest;
    const nextCombo = state.combo + 1;
    const kind: FeedbackKind = nextCombo >= 3 ? 'hit-fever' : 'hit-full';

    return {
      ...state,
      stage: 'feedback',
      bossHp: nextQueue.length * OX_HP,
      combo: nextCombo,
      maxCombo: Math.max(state.maxCombo, nextCombo),
      totalAttempts: state.totalAttempts + 1,
      queue: nextQueue,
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
      },
    };
  }

  if (correct) {
    // 크리티컬이 아닌 일반 정답: 보스 체력은 깎이지 않고 같은 개념을 다른 질문으로 다시 물어본다
    const { nextQueue, nextAsked, swapped } = requeueSameConcept();
    return {
      ...state,
      stage: 'feedback',
      totalAttempts: state.totalAttempts + 1,
      queue: nextQueue,
      askedCounts: nextAsked,
      reviewNotes: addReviewTag(state.reviewNotes, q, '애매함'),
      feedback: {
        kind: 'hit-half',
        damage: 0,
        comboAfter: state.combo,
        bossLine: '맞았어! 하지만 양끝 크리티컬 구역에서 쳐야 체력이 깎여.',
        explanation: q.explanation,
        question: q,
        fastAdvance: false,
        willRequeue: true,
        requeuedDifferent: swapped,
      },
    };
  }

  const { nextQueue, nextAsked, swapped } = requeueSameConcept();
  return {
    ...state,
    stage: 'feedback',
    combo: 0,
    totalAttempts: state.totalAttempts + 1,
    queue: nextQueue,
    askedCounts: nextAsked,
    reviewNotes: addReviewTag(state.reviewNotes, q, '오답'),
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
    },
  };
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
  const { battleKey, questions } = config;
  const { roundQuestionIds } = state;
  useEffect(() => {
    // 실제 화면에 열린 라운드만 기록한다.
    if (questions.length > 1) recordAskedQuestionIds(battleKey, roundQuestionIds, questions.length);
  }, [battleKey, roundQuestionIds, questions.length]);
  const answerOx = useCallback((zone: ConfidenceZone) => setState((s) => submitOxAnswer(s, zone)), []);
  const next = useCallback(() => setState((s) => advanceAfterFeedback(s)), []);
  const restart = useCallback(() => setState(createInitialBattleState(config)), [config]);
  return { state, answerOx, next, restart };
}
