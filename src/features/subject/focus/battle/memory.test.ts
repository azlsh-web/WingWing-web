import { afterEach, describe, expect, it, vi } from 'vitest';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import { missedQuestions, resolveReviewBattle, withMissedFirst, type ReviewConcept } from './adapter';
import {
  applyBattle,
  battleMemoryChanges,
  BOX_INTERVALS,
  calibrationAdvice,
  calibrationOf,
  daysUntil,
  dueConcepts,
  dueLabel,
  examPace,
  isDue,
  MAX_BOX,
  memoryMarks,
  memoryState,
  nextDueAt,
  reviewForecast,
  missedRested,
  nextNote,
  outcomeOf,
  reviewInterval,
  settledChanges,
  tidyBook,
  summarizeMemory,
  weakestConcepts,
  type ConceptMemory,
  type ReviewCandidate,
} from './memory';
import { loadMemoryBook, resetMemoryBook, saveConceptMemory } from './memoryStorage';
import { resetQuestionHistory } from './questionPicker';
import { entriesInRange, missedCount, missedEntries, pickReviewRound, REVIEW_ROUND_SIZE, reviewEntries, ripeMissedCount } from './review';
import type { BattleSessionConfig } from './types';
import { advanceAfterFeedback, createInitialBattleState, submitOxAnswer, type BattleState } from './useBattleEngine';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 13, 12);

const memory = (patch: Partial<ConceptMemory> = {}): ConceptMemory => ({
  box: 1, dueAt: T0, lastAt: T0 - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});

describe('기억 단계 계산 (간격 복습)', () => {
  it('고른 칸과 정답 여부로 결과를 가른다. 힌트를 먼저 본 정답은 힌트로 남는다', () => {
    expect(outcomeOf(2, true, false)).toBe('sure-right');
    expect(outcomeOf(-1, true, false)).toBe('unsure-right');
    expect(outcomeOf(2, true, true)).toBe('hint');
    expect(outcomeOf(1, false, false)).toBe('unsure-wrong');
    expect(outcomeOf(-2, false, true)).toBe('sure-wrong');
  });

  it('처음 확신하고 맞히면 1단계에서 시작해 10분 뒤에 다시 온다', () => {
    const next = applyBattle(undefined, ['sure-right'], T0)!;
    expect(next.box).toBe(1);
    expect(next.dueAt).toBe(T0 + 10 * MINUTE);
    expect(next).toMatchObject({ seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, misconception: false });
  });

  it('기록 없이 전에 깬 개념은 첫 점검을 확신하고 맞히면 2단계에서 시작해 하루 뒤에 온다', () => {
    const known = applyBattle(undefined, ['sure-right'], T0, undefined, true)!;
    expect(known.box).toBe(2);
    expect(known.dueAt).toBe(T0 + BOX_INTERVALS[1]!);
    // 애매하게 맞히면 2단계에서 시작하되 절반 간격(12시간)으로 다시 묻는다
    expect(applyBattle(undefined, ['unsure-right'], T0, undefined, true)).toMatchObject({ box: 2, dueAt: T0 + BOX_INTERVALS[1]! / 2 });
    // 힌트를 보거나 틀리면 처음 배우는 개념과 같다
    expect(applyBattle(undefined, ['hint'], T0, undefined, true)).toMatchObject({ box: 1, dueAt: T0 + 10 * MINUTE });
    expect(applyBattle(undefined, ['sure-wrong'], T0, undefined, true)).toMatchObject({ box: 1, misconception: true });
    // 기록이 이미 있으면 달라지지 않는다
    const before = memory({ box: 3, dueAt: T0 - MINUTE });
    expect(applyBattle(before, ['sure-right'], T0, undefined, true)).toEqual(applyBattle(before, ['sure-right'], T0));
    // 전투 단위: 깬 개념 목록에 있는 것만
    const changes = battleMemoryChanges({}, [
      { slot: 0, nodeId: 'cleared-before', outcome: 'sure-right' },
      { slot: 1, nodeId: 'brand-new', outcome: 'sure-right' },
    ], T0, undefined, new Set(['cleared-before']));
    expect(changes.map((change) => [change.nodeId, change.after.box])).toEqual([['cleared-before', 2], ['brand-new', 1]]);
  });

  it('복습 때가 된 개념을 확신하고 맞히면 한 단계씩 오르고 간격이 길어진다', () => {
    let current = applyBattle(undefined, ['sure-right'], T0)!;
    const boxes = [current.box];
    for (let i = 0; i < 5; i++) {
      current = applyBattle(current, ['sure-right'], current.dueAt)!;
      boxes.push(current.box);
      expect(current.dueAt - current.lastAt).toBe(BOX_INTERVALS[current.box - 1]);
    }
    expect(boxes).toEqual([1, 2, 3, 4, 5, MAX_BOX]);
  });

  it('때가 되기 전에 몰아서 맞혀도 단계와 다음 복습 때는 그대로다', () => {
    const before = memory({ box: 3, dueAt: T0 + 2 * DAY });
    const after = applyBattle(before, ['sure-right'], T0)!;
    expect(after.box).toBe(3);
    expect(after.dueAt).toBe(before.dueAt);
    expect(after.seen).toBe(before.seen + 1);
  });

  it('때가 되기 전이어도 틀리면 바로 1단계로 돌아가 10분 뒤에 다시 묻는다', () => {
    const after = applyBattle(memory({ box: 4, dueAt: T0 + 5 * DAY }), ['unsure-wrong'], T0)!;
    expect(after.box).toBe(1);
    expect(after.dueAt).toBe(T0 + 10 * MINUTE);
    expect(after.misconception).toBe(false);
  });

  it('애매하게 맞히면 단계는 그대로, 간격은 절반', () => {
    const after = applyBattle(memory({ box: 3, dueAt: T0 }), ['unsure-right'], T0)!;
    expect(after.box).toBe(3);
    expect(after.dueAt).toBe(T0 + BOX_INTERVALS[2]! / 2);
  });

  it('힌트를 보면 한 단계 내려가고 10분 뒤에 다시 묻는다', () => {
    const after = applyBattle(memory({ box: 3, dueAt: T0 }), ['hint'], T0)!;
    expect(after.box).toBe(2);
    expect(after.dueAt).toBe(T0 + 10 * MINUTE);
    expect(after.hints).toBe(1);
  });

  it('확신하고 틀리면 착각으로 표시하고, 힌트 없이 맞혀야 지워진다', () => {
    const slipped = applyBattle(memory({ box: 3 }), ['sure-wrong'], T0)!;
    expect(slipped).toMatchObject({ box: 1, misconception: true });
    expect(memoryState(slipped)).toBe('weak');
    const hinted = applyBattle(slipped, ['hint'], slipped.dueAt)!;
    expect(hinted.misconception).toBe(true);
    const fixed = applyBattle(hinted, ['unsure-right'], hinted.dueAt)!;
    expect(fixed.misconception).toBe(false);
  });

  it('착각 표시는 해설을 읽고 바로 다시 맞혀서는 지워지지 않는다 (복습 때가 된 뒤 맞혀야 한다)', () => {
    const slipped = applyBattle(memory({ box: 3 }), ['sure-wrong'], T0)!;
    const retried = applyBattle(slipped, ['sure-right'], T0 + MINUTE)!;
    expect(retried).toMatchObject({ box: 1, dueAt: slipped.dueAt, misconception: true });
    const later = applyBattle(retried, ['sure-right'], slipped.dueAt)!;
    expect(later).toMatchObject({ box: 2, misconception: false });
  });

  it('1단계에서 애매하게 맞혀도 10분에 묶이지 않고 2단계 절반 간격으로 넘어간다', () => {
    const first = applyBattle(undefined, ['unsure-right'], T0)!;
    expect(first).toMatchObject({ box: 1, dueAt: T0 + 10 * MINUTE });
    const second = applyBattle(first, ['unsure-right'], first.dueAt)!;
    expect(second).toMatchObject({ box: 2, dueAt: first.dueAt + BOX_INTERVALS[1]! / 2 });
    // 그 위로는 확신하고 맞혀야 오른다
    const third = applyBattle(second, ['unsure-right'], second.dueAt)!;
    expect(third.box).toBe(2);
  });

  it('읽어 온 기록을 지금 시각과 시험 날짜에 맞게 다듬는다', () => {
    // 시험 날짜가 나중에 생겼다: 14일 뒤로 잡혀 있던 5단계 개념이 시험 전에 돌아온다
    const far = memory({ box: 5, lastAt: T0, dueAt: T0 + 14 * DAY });
    const exam = T0 + 6 * DAY;
    expect(tidyBook({ a: far }, T0 + HOUR, exam).a).toMatchObject({ dueAt: T0 + 2 * DAY, box: 5 });
    // 기기 시계가 앞서 있던 때의 기록: 마지막으로 푼 때를 지금으로 당기고, 그 단계 간격을 넘는 복습 때도 당긴다
    const skewed = memory({ box: 2, lastAt: T0 + 30 * DAY, dueAt: T0 + 31 * DAY });
    expect(tidyBook({ a: skewed }, T0).a).toMatchObject({ lastAt: T0, dueAt: T0 + DAY });
    // 손볼 게 없으면 받은 객체 그대로 (화면이 쓸데없이 다시 계산하지 않게)
    const fine = { a: memory({ box: 3, lastAt: T0 - DAY, dueAt: T0 + 2 * DAY }), b: memory({ box: 1, lastAt: T0 - DAY, dueAt: T0 - DAY + 10 * MINUTE }) };
    expect(tidyBook(fine, T0, T0 + 30 * DAY)).toBe(fine);
    // 시험이 지났으면 기본 간격만 본다
    expect(tidyBook(fine, T0, T0 - DAY)).toBe(fine);
  });

  it('한 전투에서 같은 개념을 여러 번 물으면 가장 나쁜 답이 기준이다', () => {
    const after = applyBattle(memory({ box: 3, dueAt: T0 }), ['sure-right', 'unsure-wrong', 'sure-right'], T0)!;
    expect(after.box).toBe(1);
    expect(after).toMatchObject({ seen: 4, right: 3, sure: 3, sureRight: 3 });
  });

  it('시험이 가까우면 간격을 남은 시간의 1/3로 줄이되 10분보다 짧게 하지 않는다', () => {
    expect(reviewInterval(5, T0)).toBe(14 * DAY);
    expect(reviewInterval(5, T0, T0 + 9 * DAY)).toBe(3 * DAY);
    expect(reviewInterval(2, T0, T0 + 9 * DAY)).toBe(DAY);
    expect(reviewInterval(4, T0, T0 + 12 * MINUTE)).toBe(10 * MINUTE);
    // 지난 시험은 무시한다
    expect(reviewInterval(4, T0, T0 - DAY)).toBe(7 * DAY);
    const after = applyBattle(memory({ box: 4, dueAt: T0 }), ['sure-right'], T0, T0 + 3 * DAY)!;
    expect(after.box).toBe(5);
    expect(after.dueAt).toBe(T0 + DAY);
  });

  it('전투 반영은 연 순간의 기억을 기준으로 다시 계산해, 여러 번 불러도 한 번만 반영된다', () => {
    const book = { a: memory({ box: 2, dueAt: T0 }) };
    const answers = [
      { slot: 0, nodeId: 'a', outcome: 'sure-right' as const },
      { slot: 1, nodeId: 'b', outcome: 'sure-wrong' as const },
    ];
    const once = battleMemoryChanges(book, answers, T0);
    expect(battleMemoryChanges(book, answers, T0)).toEqual(once);
    expect(once.map((change) => [change.nodeId, change.before?.box, change.after.box, change.outcome])).toEqual([
      ['a', 2, 3, 'sure-right'],
      ['b', undefined, 1, 'sure-wrong'],
    ]);
  });
});

describe('오답 노트', () => {
  it('틀린 문제는 붙이고, 쉰 뒤 같은 문제를 힌트 없이 맞히면 뗀다. 최근 세 개만 남긴다', () => {
    // 문제별 시각이 없는 기록: 그 개념에 마지막으로 답한 때(lastAt)부터 잰다
    const note = (missed: string[], answers: Parameters<typeof nextNote>[1], lastAt = T0 - DAY) => nextNote({ missed, lastAt }, answers, T0).missed;
    expect(nextNote(undefined, [{ questionId: 'a', outcome: 'sure-wrong' }, { questionId: 'b', outcome: 'sure-right' }], T0).missed).toEqual(['a']);
    expect(note(['a', 'b'], [{ questionId: 'a', outcome: 'unsure-right' }])).toEqual(['b']);
    expect(note(['a'], [{ questionId: 'a', outcome: 'hint' }, { questionId: 'c', outcome: 'hint' }])).toEqual(['a']);
    expect(note(['a', 'b', 'c'], [{ questionId: 'd', outcome: 'unsure-wrong' }, { questionId: 'a', outcome: 'sure-wrong' }])).toEqual(['c', 'd', 'a']);
    expect(note(['a'], [{ outcome: 'sure-wrong' }])).toEqual(['a']);
    // 방금 답한 개념(해설을 읽은 직후)에서 다시 맞힌 문제는 떼지 않고 자리도 그대로 둔다. 틀린 문제는 그때도 붙인다
    expect(note(['a', 'b'], [{ questionId: 'a', outcome: 'sure-right' }], T0 - MINUTE)).toEqual(['a', 'b']);
    expect(note(['a'], [{ questionId: 'b', outcome: 'sure-right' }, { questionId: 'c', outcome: 'unsure-wrong' }], T0 - MINUTE)).toEqual(['a', 'c']);
  });

  it('다음 복습 때는 그 개념에 마지막으로 답한 시각부터 잰다', () => {
    const [late] = battleMemoryChanges({}, [{ slot: 0, nodeId: 'n', outcome: 'sure-wrong', at: T0 + 25 * MINUTE }], T0);
    expect(late?.after.dueAt).toBe(T0 + 35 * MINUTE);
    expect(late?.after.lastAt).toBe(T0 + 25 * MINUTE);
    const [plain] = battleMemoryChanges({}, [{ slot: 0, nodeId: 'n', outcome: 'sure-wrong' }], T0);
    expect(plain?.after.dueAt).toBe(T0 + 10 * MINUTE);
  });

  it('맞힌 결과는 그 개념의 칸을 다 답한 뒤에, 틀린 결과는 바로 남긴다', () => {
    const round = ['a', 'a', 'a', 'b'];
    const one = [{ slot: 0, nodeId: 'a', outcome: 'sure-right' as const }];
    expect(settledChanges(battleMemoryChanges({}, one, T0), one, round)).toEqual([]);
    const wrong = [...one, { slot: 1, nodeId: 'a', outcome: 'unsure-wrong' as const }];
    expect(settledChanges(battleMemoryChanges({}, wrong, T0), wrong, round).map((change) => change.nodeId)).toEqual(['a']);
    const single = [{ slot: 3, nodeId: 'b', outcome: 'sure-right' as const }];
    expect(settledChanges(battleMemoryChanges({}, single, T0), single, round).map((change) => change.nodeId)).toEqual(['b']);
    const all = [...one, { slot: 1, nodeId: 'a', outcome: 'sure-right' as const }, { slot: 2, nodeId: 'a', outcome: 'unsure-right' as const }];
    expect(settledChanges(battleMemoryChanges({}, all, T0), all, round).map((change) => change.nodeId)).toEqual(['a']);
  });

  it('문제마다 마지막에 답한 때를 적고, 10분이 지나 맞혀야 뗀다 (개념의 복습 때와는 따로)', () => {
    const wrong = nextNote(undefined, [{ questionId: 'a', outcome: 'unsure-wrong', at: T0 }, { questionId: 'b', outcome: 'sure-wrong', at: T0 + MINUTE }], T0);
    expect(wrong).toEqual({ missed: ['a', 'b'], missedAt: { a: T0, b: T0 + MINUTE } });
    // 해설을 읽고 바로 다시 맞힘 → 자리 그대로 남기고, 시각을 새로 적는다
    const soon = nextNote(wrong, [{ questionId: 'a', outcome: 'sure-right', at: T0 + 5 * MINUTE }], T0);
    expect(soon).toEqual({ missed: ['a', 'b'], missedAt: { a: T0 + 5 * MINUTE, b: T0 + MINUTE } });
    // 10분이 지나 맞힘 → 뗀다
    expect(nextNote(wrong, [{ questionId: 'a', outcome: 'unsure-right', at: T0 + 10 * MINUTE }], T0)).toEqual({ missed: ['b'], missedAt: { b: T0 + MINUTE } });
    // 힌트를 보고 맞히면 10분이 지났어도 남기고 시각을 새로 적는다
    expect(nextNote(wrong, [{ questionId: 'a', outcome: 'hint', at: T0 + HOUR }], T0)).toEqual({ missed: ['a', 'b'], missedAt: { a: T0 + HOUR, b: T0 + MINUTE } });
    // 답한 때보다 뒤로 적힌 시각(기기 시계가 앞서 있던 경우): 그 시각에서 10분이 지날 때까지는 남긴다
    expect(nextNote({ missed: ['a'], missedAt: { a: T0 + DAY } }, [{ questionId: 'a', outcome: 'sure-right', at: T0 }], T0).missed).toEqual(['a']);
    // 노트에서 밀려난 문제의 시각은 함께 지운다
    const full = nextNote({ missed: ['a', 'b', 'c'], missedAt: { a: 1, b: 2, c: 3 } }, [{ questionId: 'd', outcome: 'unsure-wrong', at: T0 }], T0);
    expect(full).toEqual({ missed: ['b', 'c', 'd'], missedAt: { b: 2, c: 3, d: T0 } });
    // 남겨 둔 문제는 자리를 지켜서, 넘칠 때 밀려나는 건 늘 가장 먼저 틀린 문제다
    const kept = nextNote({ missed: ['a', 'b', 'c'], missedAt: { a: T0, b: T0, c: T0 } }, [{ questionId: 'a', outcome: 'sure-right', at: T0 + MINUTE }, { questionId: 'd', outcome: 'sure-wrong', at: T0 + MINUTE }], T0);
    expect(kept.missed).toEqual(['b', 'c', 'd']);
  });

  it('재출제로 다시 본 오답 노트 문제도 방금 본 것으로 적는다', () => {
    const before = memory({ box: 2, lastAt: T0 - HOUR, dueAt: T0 - MINUTE, missed: ['q1', 'q2'], missedAt: { q1: T0 - HOUR, q2: T0 - HOUR } });
    // q2를 처음 답으로 틀리고, 재출제로 나온 q1의 해설을 1분 뒤에 읽었다
    const answers = [{ slot: 0, nodeId: 'n', outcome: 'sure-wrong' as const, questionId: 'q2', at: T0 }];
    const seen = [{ nodeId: 'n', questionId: 'q2', at: T0 }, { nodeId: 'n', questionId: 'q1', at: T0 + MINUTE }, { nodeId: '다른-개념', questionId: 'q1', at: T0 + HOUR }];
    const after = battleMemoryChanges({ n: before }, answers, T0, undefined, undefined, seen)[0]!.after;
    expect(after.missed).toEqual(['q1', 'q2']);
    expect(after.missedAt).toEqual({ q1: T0 + MINUTE, q2: T0 });
    expect(missedRested(after, 'q1', T0 + 2 * MINUTE)).toBe(false);
    expect(missedRested(after, 'q1', T0 + 11 * MINUTE)).toBe(true);
  });

  it('몹 전투(한 개념에 칸 여럿)에서 칸이 남아 있어도 오답 노트는 바로 남긴다. 단계는 그대로다', () => {
    const round = ['n', 'n', 'n'];
    const before = memory({ box: 1, lastAt: T0 - HOUR, dueAt: T0 - MINUTE, missed: ['q1', 'q2'], missedAt: { q1: T0 - HOUR, q2: T0 - MINUTE } });
    // 쉰 문제 q1을 맞힘 → 노트에서 뗀 것만 먼저 저장
    const one = [{ slot: 0, nodeId: 'n', outcome: 'sure-right' as const, questionId: 'q1', at: T0 }];
    const [removed] = settledChanges(battleMemoryChanges({ n: before }, one, T0), one, round);
    expect(removed?.after).toMatchObject({ box: 1, dueAt: before.dueAt, lastAt: before.lastAt, seen: before.seen, missed: ['q2'] });
    // 방금 본 문제 q2를 맞힘 → 남기되 새 시각을 먼저 저장
    const two = [{ slot: 0, nodeId: 'n', outcome: 'sure-right' as const, questionId: 'q2', at: T0 }];
    const [stamped] = settledChanges(battleMemoryChanges({ n: before }, two, T0), two, round);
    expect(stamped?.after).toMatchObject({ box: 1, dueAt: before.dueAt, missed: ['q1', 'q2'], missedAt: { q1: T0 - HOUR, q2: T0 } });
    // 오답 노트와 상관없는 문제를 맞힌 것뿐이면 저장할 게 없다
    const other = [{ slot: 0, nodeId: 'n', outcome: 'sure-right' as const, questionId: 'q9', at: T0 }];
    expect(settledChanges(battleMemoryChanges({ n: before }, other, T0), other, round)).toEqual([]);
  });

  it('한 개념에 오답이 둘이면, 하나를 복습에서 떼어 개념 단계가 올라도 남은 하나는 바로 다시 풀어 뗄 수 있다', () => {
    const first = battleMemoryChanges({}, [
      { slot: 0, nodeId: 'n', outcome: 'unsure-wrong', questionId: 'q1', at: T0 },
      { slot: 1, nodeId: 'n', outcome: 'unsure-wrong', questionId: 'q2', at: T0 },
    ], T0)[0]!.after;
    expect(first.missed).toEqual(['q1', 'q2']);
    // 15분 뒤 복습: q2를 맞혀 떼고 개념은 2단계(하루 뒤)로
    const later = T0 + 15 * MINUTE;
    const second = battleMemoryChanges({ n: first }, [{ slot: 0, nodeId: 'n', outcome: 'sure-right', questionId: 'q2', at: later }], later)[0]!.after;
    expect(second).toMatchObject({ box: 2, missed: ['q1'] });
    // 곧바로 오답 노트 다시 풀기: 개념의 복습 때는 내일이지만 q1은 15분 전에 본 문제라 뗀다
    const third = battleMemoryChanges({ n: second }, [{ slot: 0, nodeId: 'n', outcome: 'sure-right', questionId: 'q1', at: later + MINUTE }], later + MINUTE)[0]!.after;
    expect(third).toMatchObject({ box: 2, missed: [], dueAt: second.dueAt });
    expect(third.missedAt).toBeUndefined();
  });

  it('전투 반영에 오답 노트가 함께 남는다', () => {
    const [first] = battleMemoryChanges({}, [
      { slot: 0, nodeId: 'n', outcome: 'sure-wrong', questionId: 'q1' },
      { slot: 1, nodeId: 'n', outcome: 'sure-right', questionId: 'q2' },
    ], T0);
    expect(first?.after.missed).toEqual(['q1']);
    // 해설을 읽고 1분 뒤에 바로 다시 맞혀도 노트와 착각 표시는 그대로다
    const [retry] = battleMemoryChanges({ n: first!.after }, [{ slot: 0, nodeId: 'n', outcome: 'sure-right', questionId: 'q1' }], T0 + MINUTE);
    expect(retry?.after).toMatchObject({ missed: ['q1'], misconception: true, box: 1 });
    const [second] = battleMemoryChanges({ n: first!.after }, [{ slot: 0, nodeId: 'n', outcome: 'sure-right', questionId: 'q1' }], T0 + DAY);
    expect(second?.after.missed).toEqual([]);
    expect(second?.after.misconception).toBe(false);
  });
});

describe('복습 대상 고르기', () => {
  const candidates: ReviewCandidate[] = [
    { nodeId: 'solid-later', memory: memory({ box: 5, dueAt: T0 + 9 * DAY }), cleared: true },
    { nodeId: 'due-box3', memory: memory({ box: 3, dueAt: T0 - DAY }), cleared: true },
    { nodeId: 'due-slip', memory: memory({ box: 2, dueAt: T0 - MINUTE, misconception: true }), cleared: true },
    { nodeId: 'due-box1', memory: memory({ box: 1, dueAt: T0 - 2 * DAY }), cleared: true },
    { nodeId: 'cleared-no-record', cleared: true },
    { nodeId: 'never-met', cleared: false },
  ];

  it('기록이 있으면 때가 됐는지로, 없으면 전에 이긴 개념인지로 가린다', () => {
    expect(candidates.filter((candidate) => isDue(candidate, T0)).map((candidate) => candidate.nodeId))
      .toEqual(['due-box3', 'due-slip', 'due-box1', 'cleared-no-record']);
  });

  it('지도와 도감 표시는 한 번이라도 만난 개념에만 붙는다', () => {
    const marks = memoryMarks(candidates, T0);
    expect(marks.has('never-met')).toBe(false);
    expect(marks.get('cleared-no-record')).toMatchObject({ box: 0, due: true, misconception: false });
    expect(marks.get('solid-later')).toMatchObject({ box: 5, due: false });
    expect(marks.get('due-slip')).toMatchObject({ box: 2, due: true, misconception: true });
  });

  it('착각 → 낮은 단계 → 오래 밀린 순서로 묻는다', () => {
    expect(dueConcepts(candidates, T0).map((candidate) => candidate.nodeId))
      .toEqual(['due-slip', 'due-box1', 'cleared-no-record', 'due-box3']);
  });

  it('복습 예정: 오늘 겨룬 개념과 오늘 · 내일 · 7일 안에 돌아올 개념을 달력 날짜로 센다', () => {
    const noon = new Date(2026, 11, 13, 12).getTime();
    const HOUR = 60 * MINUTE;
    const list: ReviewCandidate[] = [
      { nodeId: 'today-done-due-tonight', memory: memory({ lastAt: noon - HOUR, dueAt: noon + 3 * HOUR }), cleared: true },
      { nodeId: 'today-done-due-now', memory: memory({ lastAt: noon - 2 * HOUR, dueAt: noon - HOUR }), cleared: true },
      { nodeId: 'yesterday-due-tomorrow', memory: memory({ lastAt: noon - DAY, dueAt: noon + 20 * HOUR }), cleared: true },
      { nodeId: 'due-in-5-days', memory: memory({ lastAt: noon - 2 * DAY, dueAt: noon + 5 * DAY }), cleared: true },
      { nodeId: 'due-in-10-days', memory: memory({ lastAt: noon - 4 * DAY, dueAt: noon + 10 * DAY }), cleared: true },
      { nodeId: 'no-record', cleared: true },
    ];
    expect(reviewForecast(list, noon)).toEqual({ doneToday: 2, laterToday: 1, tomorrow: 1, week: 3 });
  });

  it('미리 풀기는 만난 적 있는 개념만, 약한 것부터', () => {
    const order = weakestConcepts(candidates).map((candidate) => candidate.nodeId);
    expect(order).not.toContain('never-met');
    expect(order[0]).toBe('due-slip');
    expect(order.at(-1)).toBe('solid-later');
  });

  it('상태별 수 · 다음 복습 때 · 확신도 점검을 낸다', () => {
    expect(summarizeMemory(candidates, T0)).toEqual({ none: 2, weak: 2, learning: 1, solid: 1, due: 4, misconceptions: 1 });
    expect(nextDueAt(candidates, T0)).toBe(T0 + 9 * DAY);
    expect(calibrationOf([memory({ seen: 6, right: 4, sure: 3, sureRight: 2, hints: 1 }), undefined]))
      .toEqual({ sure: 3, sureRight: 2, unsure: 2, unsureRight: 2 });
  });

  it('확신한 답이 자주 틀리면 과신, 애매한 답이 거의 맞으면 지나친 조심이라고 알려 준다. 기록이 적으면 말하지 않는다', () => {
    expect(calibrationAdvice({ sure: 4, sureRight: 1, unsure: 4, unsureRight: 4 })).toBeNull();
    expect(calibrationAdvice({ sure: 8, sureRight: 5, unsure: 6, unsureRight: 6 })?.tone).toBe('over');
    expect(calibrationAdvice({ sure: 8, sureRight: 5, unsure: 0, unsureRight: 0 })?.text).toContain('8개 중 3개');
    expect(calibrationAdvice({ sure: 6, sureRight: 5, unsure: 10, unsureRight: 9 })?.tone).toBe('under');
    expect(calibrationAdvice({ sure: 10, sureRight: 10, unsure: 6, unsureRight: 3 })?.tone).toBe('good');
    expect(calibrationAdvice({ sure: 10, sureRight: 8, unsure: 6, unsureRight: 3 })).toBeNull();
  });

  it('시험 전에 못 만난 개념을 한 번씩 보려면 하루 몇 개인지 낸다', () => {
    expect(examPace(candidates, T0, T0 + 3 * DAY)).toEqual({ untested: 1, perDay: 1, daysLeft: 3 });
    const fresh: ReviewCandidate[] = Array.from({ length: 25 }, (_, index) => ({ nodeId: `n${index}`, cleared: false }));
    expect(examPace(fresh, T0, T0 + 3 * DAY + MINUTE)).toEqual({ untested: 25, perDay: 9, daysLeft: 3 });
    expect(examPace(fresh, T0, T0 + MINUTE)).toEqual({ untested: 25, perDay: 25, daysLeft: 0 });
    expect(daysUntil(T0 + 20 * 60 * MINUTE, T0)).toBeLessThanOrEqual(1);
    // 시험 날은 시험 시각이 지나도 하루 내내 0, 다음 날부터 null (사이트 D-day와 같게)
    expect(daysUntil(T0 - MINUTE, T0)).toBe(0);
    expect(daysUntil(T0 - 2 * DAY, T0)).toBeNull();
    expect(examPace(fresh, T0, T0 - MINUTE)).toBeNull();
    expect(examPace(fresh, T0, T0 - DAY)).toBeNull();
    expect(examPace(fresh, T0)).toBeNull();
    expect(examPace(candidates.filter((candidate) => candidate.cleared), T0, T0 + DAY)).toBeNull();
  });

  it('다음 복습까지 남은 시간을 짧은 말로 쓴다', () => {
    expect(dueLabel(T0, T0)).toBe('지금');
    expect(dueLabel(T0 + 10 * MINUTE, T0)).toBe('10분 뒤');
    expect(dueLabel(T0 + 5 * 60 * MINUTE, T0)).toBe('5시간 뒤');
    expect(dueLabel(T0 + DAY, T0)).toBe('내일');
    expect(dueLabel(T0 + 3 * DAY, T0)).toBe('3일 뒤');
    expect(dueLabel(T0 + 59.8 * MINUTE, T0)).toBe('1시간 뒤');
    // 하루가 넘어가면 달력 날짜로 센다
    const lateNight = new Date(2026, 11, 13, 23).getTime();
    expect(dueLabel(lateNight + 8 * HOUR, lateNight)).toBe('8시간 뒤');
    expect(dueLabel(lateNight + 20 * HOUR, lateNight)).toBe('내일');
    expect(dueLabel(lateNight + 30 * HOUR, lateNight)).toBe('2일 뒤');
    const earlyMorning = new Date(2026, 11, 13, 1).getTime();
    expect(dueLabel(earlyMorning + 20 * HOUR, earlyMorning)).toBe('20시간 뒤');
  });
});

describe('기억 단계 저장', () => {
  const stubStorage = (initial: Record<string, string> = {}) => {
    const store = new Map(Object.entries(initial));
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => { store.set(key, value); },
        removeItem: (key: string) => { store.delete(key); },
      },
    });
    return store;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('개념별로 적고 다시 읽는다. 초기화하면 비운다', () => {
    stubStorage();
    const saved = memory({ box: 3, misconception: true });
    saveConceptMemory('a', saved);
    saveConceptMemory('b', memory());
    expect(loadMemoryBook()).toEqual({ a: saved, b: memory() });
    resetMemoryBook();
    expect(loadMemoryBook()).toEqual({});
  });

  it('깨진 값은 버리고 범위를 벗어난 값은 고쳐 읽는다', () => {
    stubStorage({
      'wingwing:focus-maple:memory:v1': JSON.stringify({
        ok: memory({ box: 9, seen: 2, right: 5, sure: 7, sureRight: 9, hints: 4 }),
        noTime: { box: 2 },
        text: 'x',
      }),
    });
    expect(loadMemoryBook()).toEqual({ ok: memory({ box: MAX_BOX, seen: 2, right: 2, sure: 2, sureRight: 2, hints: 2 }) });
  });

  it('저장소를 못 읽어도 빈 기록으로 논다', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('막힘'); } } });
    expect(loadMemoryBook()).toEqual({});
  });
});

describe('전투에서 처음 고른 답 기록', () => {
  const bio = bioNewSubject('bio-new');
  const snap = {
    subject: { id: 'bio-new', name: '생명과학 NEW' },
    nodes: bio.nodes,
    blocks: bio.blocks,
    revisions: Object.fromEntries(bio.revisions.map((r) => [r.blockId, r])),
    quizzes: bio.quizzes,
  } as unknown as SubjectSnapshot;
  const chapters = gameChapters(snap, 'ttak');
  const pool: ReviewConcept[] = chapters.flatMap((chapter) => chapter.units.flatMap((unit) => unit.nodes
    .filter((node) => !node.out)
    .map((node) => ({ node, quizzes: chapter.quizzes.get(node.id) ?? [], chapterNumber: chapter.number }))
    .filter((concept) => concept.quizzes.length > 0 || Boolean(concept.node.game?.ox.length))));

  const reviewConfig = (concepts: readonly ReviewConcept[]): BattleSessionConfig => {
    const config = resolveReviewBattle('test', '복습', concepts)!;
    resetQuestionHistory(config.battleKey);
    return config;
  };
  const answer = (state: BattleState, how: 'sure-right' | 'unsure-right' | 'sure-wrong' | 'hint') => {
    const truth = state.queue[0]!.question.answer;
    if (how === 'hint') return advanceAfterFeedback(submitOxAnswer(state, 0));
    const right = how !== 'sure-wrong';
    const side = truth === right ? 1 : -1;
    return advanceAfterFeedback(submitOxAnswer(state, (how === 'unsure-right' ? side : side * 2) as 2 | 1 | -1 | -2, () => 0));
  };

  it('시험 범위에 복습 후보가 충분히 있다', () => {
    expect(pool.length).toBeGreaterThan(REVIEW_ROUND_SIZE);
    expect(new Set(pool.map((concept) => concept.chapterNumber)).size).toBeGreaterThan(1);
  });

  it('틀린 문제는 문제 id와 함께 남고, 그 개념의 게시판 오답 노트에서 다시 찾을 수 있다', () => {
    const concept = pool[0]!;
    let state = createInitialBattleState(reviewConfig([concept]), { rng: () => 0 });
    const asked = state.queue[0]!.question;
    state = answer(state, 'sure-wrong');
    expect(state.firstAnswers).toEqual([{ slot: 0, nodeId: concept.node.id, outcome: 'sure-wrong', questionId: asked.id }]);
    const [change] = battleMemoryChanges({}, state.firstAnswers, T0);
    const notes = missedQuestions(concept.node, concept.quizzes, change!.after.missed);
    expect(notes.map((question) => question.id)).toEqual([asked.id]);
    expect(notes[0]?.prompt).toBe(asked.prompt);
    expect(missedQuestions(concept.node, concept.quizzes, ['없는-문제'])).toEqual([]);
  });

  it('오답 노트에 있는 문제는 그 개념 차례에 먼저 나온다. 칸 수는 그대로다', () => {
    const picks = pool.filter((concept) => resolveReviewBattle('probe', '복습', [concept])!.questions.length >= 3).slice(0, 4);
    expect(picks.length).toBe(4);
    const config = reviewConfig(picks);
    const target = picks[2]!.node.id;
    for (const missed of config.questions.filter((question) => question.nodeId === target)) {
      const book = { [target]: memory({ missed: [missed.id] }) };
      const preferred = withMissedFirst(config, book);
      expect(preferred.preferQuestionIds).toEqual([missed.id]);
      for (let seed = 0; seed < 5; seed += 1) {
        const state = createInitialBattleState(preferred, { rng: () => seed / 5 });
        expect(state.queue.length).toBe(4);
        expect(new Set(state.queue.map((item) => item.question.nodeId)).size).toBe(4);
        expect(state.queue.find((item) => item.question.nodeId === target)?.question.id).toBe(missed.id);
        expect(state.roundQuestionIds).toContain(missed.id);
      }
    }
    expect(withMissedFirst(config, {})).toBe(config);
  });

  it('오답 노트 다시 풀기는 틀린 문제가 남은 개념만, 착각부터 고른다', () => {
    const [a, b, c, d] = pool;
    const ids = (concept: ReviewConcept) => resolveReviewBattle('probe', '복습', [concept])!.questions.map((question) => question.id);
    const book = {
      [a!.node.id]: memory({ missed: ids(a!).slice(0, 1), lastAt: T0 - DAY }),
      [b!.node.id]: memory({ missed: [] }),
      [c!.node.id]: memory({ missed: [...ids(c!).slice(0, 2), '없어진-문제'], misconception: true, lastAt: T0 }),
      [d!.node.id]: memory({ missed: ['없어진-문제'] }),
    };
    const entries = reviewEntries(pool, book, new Set());
    expect(missedEntries(entries).map((entry) => entry.nodeId)).toEqual([c!.node.id, a!.node.id]);
    expect(missedEntries(entries).map(missedCount)).toEqual([Math.min(2, ids(c!).length), 1]);
    // 둘 다 뗄 수 있을 때(한 시간 뒤)는 착각부터, 착각 개념을 방금 답했을 때(T0)는 뗄 수 있는 개념부터
    expect(pickReviewRound(entries, 'missed', T0 + HOUR).map((entry) => entry.nodeId)).toEqual([c!.node.id, a!.node.id]);
    expect(pickReviewRound(entries, 'missed', T0).map((entry) => entry.nodeId)).toEqual([a!.node.id, c!.node.id]);
  });

  it('오답 노트 다시 풀기는 지금 뗄 수 있는 문제부터 묻는다 (방금 본 문제는 뒤로)', () => {
    const ids = (concept: ReviewConcept) => resolveReviewBattle('probe', '복습', [concept])!.questions.map((question) => question.id);
    const multi = pool.find((concept) => ids(concept).length >= 2)!;
    const other = pool.find((concept) => concept !== multi)!;
    const [older, newer] = ids(multi);
    // 한 개념에 오답 둘: 최근에 틀린 문제는 1분 전에 봤고, 먼저 틀린 문제는 한 시간 전에 봤다
    const book = {
      [multi.node.id]: memory({ dueAt: T0 + DAY, lastAt: T0 - MINUTE, missed: [older!, newer!], missedAt: { [older!]: T0 - HOUR, [newer!]: T0 - MINUTE } }),
      [other.node.id]: memory({ dueAt: T0 + DAY, lastAt: T0 - 2 * MINUTE, misconception: true, missed: ids(other).slice(0, 1), missedAt: { [ids(other)[0]!]: T0 - 2 * MINUTE } }),
    };
    const entries = reviewEntries(pool, book, new Set());
    expect(entries.filter((entry) => entry.memory).map((entry) => ripeMissedCount(entry, T0)).sort()).toEqual([0, 1]);
    // 뗄 수 있는 문제가 있는 개념이 착각 개념보다 먼저다
    expect(pickReviewRound(entries, 'missed', T0).map((entry) => entry.nodeId)).toEqual([multi.node.id, other.node.id]);
    const config = withMissedFirst(resolveReviewBattle('test', '복습', [multi])!, book, T0);
    expect(config.preferQuestionIds).toEqual([newer, older]);
    // 처음 뽑힌 문제가 무엇이든(노트에 없는 문제 · 방금 본 노트 문제 · 쉰 노트 문제) 쉰 문제가 나온다
    for (let seed = 0; seed < 20; seed += 1) {
      expect(createInitialBattleState(config, { rng: () => seed / 20 }).queue[0]?.question.id).toBe(older);
    }
    // 둘 다 쉬었으면 최근에 틀린 문제부터
    const rested = withMissedFirst(resolveReviewBattle('test', '복습', [multi])!, book, T0 + HOUR);
    expect(createInitialBattleState(rested, { rng: () => 0.3 }).queue[0]?.question.id).toBe(newer);
    expect(missedRested(book[multi.node.id]!, newer!, T0)).toBe(false);
    expect(missedRested(memory({ dueAt: T0 }), 'x', T0)).toBe(true);
  });

  it('복습 원정은 고른 개념마다 한 문제씩 묻는다', () => {
    const picks = pool.slice(0, 6);
    const config = reviewConfig(picks);
    expect(config.kind).toBe('review');
    expect(config.battleKey).toBe('review:test');
    expect(config.roundSize).toBe(6);
    const state = createInitialBattleState(config, { rng: () => 0.3 });
    expect(state.queue.map((item) => item.question.nodeId).sort()).toEqual(picks.map((concept) => concept.node.id).sort());
    expect(state.queue.every((item) => item.question.conceptTitle)).toBe(true);
    expect(resolveReviewBattle('test', '복습', [])).toBeNull();
  });

  it('칸마다 처음 고른 답만 남긴다. 해설을 본 뒤 다시 맞힌 답은 세지 않는다', () => {
    let state = createInitialBattleState(reviewConfig(pool.slice(0, 3)), { rng: () => 0.3 });
    const [first, second, third] = state.queue.map((item) => item.question.nodeId);
    state = answer(state, 'sure-wrong');
    state = answer(state, 'unsure-right');
    state = answer(state, 'hint');
    expect(state.peekedSlots).toHaveLength(1);
    state = answer(state, 'sure-right');
    expect(state.firstAnswers.map((entry) => [entry.nodeId, entry.outcome])).toEqual([
      [first, 'sure-wrong'],
      [second, 'unsure-right'],
      [third, 'hint'],
    ]);
    for (let guard = 0; state.stage !== 'victory' && guard < 40; guard++) state = answer(state, 'sure-right');
    expect(state.stage).toBe('victory');
    expect(state.firstAnswers).toHaveLength(3);
    expect(state.firstAnswers[0]!.outcome).toBe('sure-wrong');
  });

  it('이미 답한 칸에서 나중에 힌트를 봐도 기록은 그대로다', () => {
    let state = createInitialBattleState(reviewConfig(pool.slice(0, 2)), { rng: () => 0.3 });
    state = answer(state, 'unsure-right');
    state = answer(state, 'unsure-right');
    state = answer(state, 'hint');
    expect(state.peekedSlots).toHaveLength(0);
    expect(state.firstAnswers.map((entry) => entry.outcome)).toEqual(['unsure-right', 'unsure-right']);
  });

  it('때가 된 개념부터 한 판 분량만 고르고, 범위를 장으로 좁힐 수 있다', () => {
    const cleared = new Set(pool.map((concept) => `node:${concept.node.id}`));
    const slip = pool[20]!.node.id;
    const entries = reviewEntries(pool, { [slip]: memory({ box: 2, dueAt: T0 - MINUTE, misconception: true }) }, cleared);
    expect(entries).toHaveLength(pool.length);
    const round = pickReviewRound(entries, 'due', T0);
    expect(round).toHaveLength(REVIEW_ROUND_SIZE);
    expect(round[0]!.nodeId).toBe(slip);
    const chapterNumber = pool[0]!.chapterNumber;
    const scoped = entriesInRange(entries, 'chapter', chapterNumber);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((entry) => entry.chapterNumber === chapterNumber)).toBe(true);
    expect(pickReviewRound(reviewEntries(pool, {}, new Set()), 'due', T0)).toEqual([]);
    expect(pickReviewRound(reviewEntries(pool, {}, new Set()), 'practice', T0)).toEqual([]);
  });
});
