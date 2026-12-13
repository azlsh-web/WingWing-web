import { afterEach, describe, expect, it, vi } from 'vitest';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import { resolveReviewBattle, type ReviewConcept } from './adapter';
import {
  applyBattle,
  battleMemoryChanges,
  BOX_INTERVALS,
  calibrationOf,
  dueConcepts,
  dueLabel,
  isDue,
  MAX_BOX,
  memoryState,
  nextDueAt,
  outcomeOf,
  reviewInterval,
  summarizeMemory,
  weakestConcepts,
  type ConceptMemory,
  type ReviewCandidate,
} from './memory';
import { loadMemoryBook, resetMemoryBook, saveConceptMemory } from './memoryStorage';
import { resetQuestionHistory } from './questionPicker';
import { entriesInRange, pickReviewRound, REVIEW_ROUND_SIZE, reviewEntries } from './review';
import type { BattleSessionConfig } from './types';
import { advanceAfterFeedback, createInitialBattleState, submitOxAnswer, type BattleState } from './useBattleEngine';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const T0 = Date.UTC(2026, 11, 13, 12);

const memory = (patch: Partial<ConceptMemory> = {}): ConceptMemory => ({
  box: 1, dueAt: T0, lastAt: T0 - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, ...patch,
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

  it('착각 → 낮은 단계 → 오래 밀린 순서로 묻는다', () => {
    expect(dueConcepts(candidates, T0).map((candidate) => candidate.nodeId))
      .toEqual(['due-slip', 'due-box1', 'cleared-no-record', 'due-box3']);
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

  it('다음 복습까지 남은 시간을 짧은 말로 쓴다', () => {
    expect(dueLabel(T0, T0)).toBe('지금');
    expect(dueLabel(T0 + 10 * MINUTE, T0)).toBe('10분 뒤');
    expect(dueLabel(T0 + 5 * 60 * MINUTE, T0)).toBe('5시간 뒤');
    expect(dueLabel(T0 + DAY, T0)).toBe('내일');
    expect(dueLabel(T0 + 3 * DAY, T0)).toBe('3일 뒤');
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
