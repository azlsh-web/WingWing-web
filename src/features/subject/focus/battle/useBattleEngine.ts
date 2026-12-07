/**
 * 고속 OX 인출 전투 순수 상태 머신 + React 훅.
 * - 매 전투 시작 및 재도전 시 후보 풀에서 최근 미출제 문항을 우선 순환·셔플 추출한다.
 * - 정답(±2): 문항의 남은 체력만큼 피해 + 콤보 증가 + 해설 확인 후 수동 넘김(Space).
 * - 애매한 정답(±1): 최대 50 피해 + 콤보 유지 + 체력이 남은 문항은 뒤로 재삽입.
 * - 가운데(0): 보스 힌트를 확인하고 같은 문항으로 돌아감.
 * - 오답: 0 데미지 + 콤보 초기화 + 보스 반응 대사 · 해설(수동 넘김) + 뒤로 재삽입.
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
}

export type BattleStage = 'question' | 'feedback' | 'victory';

export interface BattleState {
  stage: BattleStage;
  queue: QueueItem[];
  roundQuestionIds: string[];
  bossHp: number;
  bossMaxHp: number;
  combo: number;
  maxCombo: number;
  totalAttempts: number;
  reviewNotes: Record<string, { prompt: string; explanation: string; tags: ('오답' | '모르겠음' | '애매함')[] }>;
  feedback: BattleFeedback | null;
}

const OX_HP = 100;

export function createInitialBattleState(
  config: BattleSessionConfig,
): BattleState {
  const defaultRoundSize = config.kind === 'chapter-boss' ? 10 : Math.min(config.questions.length, 6);
  const roundSize = config.roundSize ?? defaultRoundSize;
  const roundQuestions =
    config.questions.length > 1
      ? pickRotatedRound(config.questions, {
          battleKey: config.battleKey,
          roundSize,
          record: false,
        })
      : [...config.questions];

  const queue: QueueItem[] = roundQuestions.map((question) => ({
    question,
    remainingHp: OX_HP,
    maxHp: OX_HP,
  }));
  const totalHp = queue.length * OX_HP;

  return {
    stage: queue.length ? 'question' : 'victory',
    queue,
    roundQuestionIds: roundQuestions.map((question) => question.id),
    bossHp: totalHp,
    bossMaxHp: Math.max(1, totalHp),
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

export function getOxDamage(item: QueueItem, isStrong: boolean): number {
  return isStrong ? item.remainingHp : Math.min(OX_HP / 2, item.remainingHp);
}

export function submitOxAnswer(state: BattleState, zone: ConfidenceZone): BattleState {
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
      },
    };
  }

  const pickedTrue = zone > 0;
  const correct = pickedTrue === q.answer;
  const isStrong = Math.abs(zone) === 2;

  if (correct) {
    const rawDamage = getOxDamage(head, isStrong);
    const nextRemaining = Math.max(0, head.remainingHp - rawDamage);
    const willRequeue = nextRemaining > 0;
    const nextQueue = willRequeue ? [...rest, { ...head, remainingHp: nextRemaining }] : rest;
    const nextCombo = isStrong ? state.combo + 1 : state.combo;
    const nextNotes = isStrong ? state.reviewNotes : addReviewTag(state.reviewNotes, q, '애매함');
    const kind: FeedbackKind = !isStrong ? 'hit-half' : nextCombo >= 3 ? 'hit-fever' : 'hit-full';

    return {
      ...state,
      stage: 'feedback',
      bossHp: Math.max(0, state.bossHp - rawDamage),
      combo: nextCombo,
      maxCombo: Math.max(state.maxCombo, nextCombo),
      totalAttempts: state.totalAttempts + 1,
      queue: nextQueue,
      reviewNotes: nextNotes,
      feedback: {
        kind,
        damage: rawDamage,
        comboAfter: nextCombo,
        bossLine: q.bossTalk.panicOnHit,
        explanation: q.explanation,
        question: q,
        // 정답도 해설을 충분히 읽은 뒤 Space로 넘기도록 자동 전환을 끈다
        fastAdvance: false,
        willRequeue,
      },
    };
  }

  return {
    ...state,
    stage: 'feedback',
    combo: 0,
    totalAttempts: state.totalAttempts + 1,
    queue: [...rest, head],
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
