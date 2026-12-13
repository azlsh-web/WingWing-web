/**
 * 화면 그려 보기 — 브라우저 없이 서버 렌더로 탐험 맵의 복습 관련 화면이 오류 없이 그려지고,
 * 기억 상태에 맞는 글이 나오는지만 본다 (누르는 동작과 배치는 e2e 몫).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import { missedQuestions, resolveReviewBattle, withMissedFirst, type ReviewConcept } from './adapter';
import { chapterLoot } from './loot';
import { buildTopDownWorld } from './mapLayout';
import { memoryMarks, type ConceptMemory, type MemoryBook } from './memory';
import { reviewEntries } from './review';
import type { BattleSessionConfig, ConfidenceZone } from './types';

/** 전투를 어디까지 진행한 화면을 그릴지 */
const played = vi.hoisted(() => ({ until: 'victory' as 'victory' | 'wrong' | 'hint' | 'right' }));

// 전투 엔진 훅만 바꿔 끼운다: 진짜 엔진 함수로 정해진 답을 넣어 진행한 상태를 돌려준다
vi.mock('./useBattleEngine', async (original) => {
  const engine = await original<typeof import('./useBattleEngine')>();
  return {
    ...engine,
    useBattleEngine: (config: BattleSessionConfig) => {
      let state = engine.createInitialBattleState(config);
      const startedAt = Date.now();
      for (let turn = 0; state.stage !== 'victory' && turn < 60; turn += 1) {
        const { answer } = state.queue[0]!.question;
        // 첫 문제는 확신하고 틀림, 둘째는 힌트, 셋째는 애매하게 맞힘, 나머지는 확신하고 맞힘
        const zone: ConfidenceZone = turn === 0 ? (answer ? -2 : 2) : turn === 1 ? 0 : turn === 2 ? (answer ? 1 : -1) : (answer ? 2 : -2);
        state = engine.submitOxAnswer(state, zone, () => 0.5, startedAt + turn * 1000);
        if ((played.until === 'wrong' && turn === 0) || (played.until === 'hint' && turn === 1) || (played.until === 'right' && turn === 3)) break;
        state = engine.advanceAfterFeedback(state);
      }
      return { state, answerOx: () => {}, next: () => {}, restart: () => {} };
    },
  };
});
// 풀이 기록 저장은 DataProvider가 있어야 해서 뺀다
vi.mock('./useBattleAttempts', () => ({ useBattleAttempts: () => () => {} }));

const DAY = 86_400_000;
const NOW = Date.now();
const memory = (patch: Partial<ConceptMemory>): ConceptMemory => ({
  box: 1, dueAt: NOW, lastAt: NOW - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};

describe('탐험 맵 복습 화면 그려 보기', () => {
  const bio = bioNewSubject('bio-new');
  const snapshot = {
    subject: { id: 'bio-new', name: '생명과학 NEW' },
    nodes: bio.nodes,
    blocks: bio.blocks,
    revisions: Object.fromEntries(bio.revisions.map((r) => [r.blockId, r])),
    quizzes: bio.quizzes,
  } as unknown as SubjectSnapshot;
  const chapters = gameChapters(snapshot, 'ttak');
  const chapter = chapters[0]!;
  const pool: ReviewConcept[] = chapters.flatMap((entry) => entry.units.flatMap((unit) => unit.nodes
    .filter((node) => !node.out)
    .map((node) => ({ node, quizzes: entry.quizzes.get(node.id) ?? [], chapterNumber: entry.number }))
    .filter((concept) => concept.quizzes.length > 0 || Boolean(concept.node.game?.ox.length))));
  const ids = pool.map((concept) => concept.node.id);
  // 30개를 깼고, 그중 셋만 기억 기록이 있다: 복습할 때 · 단단함 · 착각
  const cleared = new Set(ids.slice(0, 30).map((id) => `node:${id}`));
  const book: MemoryBook = {
    [ids[0]!]: memory({ box: 2, dueAt: NOW - 1000 }),
    [ids[1]!]: memory({ box: 4, dueAt: NOW + 3 * DAY }),
    [ids[2]!]: memory({ box: 1, dueAt: NOW - 5, misconception: true }),
  };
  const entries = reviewEntries(pool, book, cleared);
  const marks = memoryMarks(entries, NOW);

  const store = new Map<string, string>();
  beforeAll(() => {
    vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
    vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
    vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); } },
      matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
      innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop,
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('복습 창: 한 판보다 많으면 이번 판 개념만 먼저 보인다', async () => {
    const { ReviewHub } = await import('./ReviewHub');
    const html = renderToString(createElement(ReviewHub, { entries, chapterNumber: chapter.number, now: NOW, examAt: NOW + 8 * DAY, initialTab: 'memory', onStart: noop, onStartRecall: noop, onOpenBoard: noop, onClose: noop }));
    const text = textOf(html);
    expect(text).toContain('지금 복습할 개념 29 개');
    // 백지 복습은 한 판에 세 개념
    expect(text).toContain('백지 복습 · 3 개');
    expect(text).toContain('착각 1 개부터');
    expect(html.match(/mm-review-row/g)).toHaveLength(8);
    expect(text).toContain('이번 판 뒤에 올 개념 22개 더 보기');
    expect(text).toContain('첫 점검');
    expect(text).toContain('10분 → 1일 → 3일 → 7일 → 14일 뒤에 다시 물어요');
    expect(html).not.toContain('<details open');
  });

  it('복습 창: 복습할 게 없으면 다음 복습 때와 미리 풀기, 오답 노트, 복습 예정을 보여 준다', async () => {
    const { ReviewHub } = await import('./ReviewHub');
    const first = pool[0]!;
    const questionIds = resolveReviewBattle('probe', '복습', [first])!.questions.map((question) => question.id);
    const calm: MemoryBook = {
      [ids[0]!]: memory({ box: 2, dueAt: NOW + 2 * 3_600_000, lastAt: NOW - 60_000, missed: questionIds.slice(0, 1), sure: 6, sureRight: 3, seen: 6, right: 3 }),
      [ids[1]!]: memory({ box: 4, dueAt: NOW + 3 * DAY }),
    };
    const html = renderToString(createElement(ReviewHub, {
      entries: reviewEntries(pool, calm, new Set(ids.slice(0, 2).map((id) => `node:${id}`))), chapterNumber: chapter.number, now: NOW, examAt: NOW + 8 * DAY, initialTab: 'memory', onStart: noop, onOpenBoard: noop, onClose: noop,
    }));
    const text = textOf(html);
    expect(text).toContain('지금 복습할 개념이 없어요');
    expect(text).toContain('다음 복습 2시간 뒤');
    expect(text).toContain('약한 개념 미리 풀기');
    expect(text).toContain('오답 노트 1 문제');
    expect(text).toContain('틀린 문제 다시 풀기 · 1 문제');
    expect(text).toContain('오늘 겨룬 개념 1 개');
    expect(text).toContain('7일 안에 올 개념 2 개');
    // 확신한 답 6개 중 3개만 맞음 → 확신을 낮추라는 조언
    expect(html).toContain('mm-review-advice is-over');
  });

  it('복습 창: 처음에는 오늘 탭이 열리고, 시험 날짜에서 거꾸로 센 오늘 몫과 오늘 한 만큼을 보여 준다', async () => {
    const { ReviewHub } = await import('./ReviewHub');
    const { dayKey } = await import('./dailyLog');
    const dailyLog = {
      [dayKey(NOW - DAY)]: { met: [ids[3]!], reviewed: [], recalled: [], notesCleared: 0 },
      [dayKey(NOW)]: { met: [ids[0]!, ids[1]!], reviewed: [ids[2]!], recalled: [], notesCleared: 1 },
    };
    const html = renderToString(createElement(ReviewHub, { entries, chapterNumber: chapter.number, now: NOW, examAt: NOW + 8 * DAY, dailyLog, onStart: noop, onStartRecall: noop, onStartNew: noop, onOpenBoard: noop, onClose: noop }));
    const text = textOf(html);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>오늘</);
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(text).toContain('오늘 몫');
    expect(text).toContain('2일째 이어 가는 중');
    // 오늘 할 일 아래에 최근 2주 기록이 붙는다
    expect(html.match(/class="mm-act-day /g)).toHaveLength(14);
    expect(text).toContain('최근 7일: 2일 공부 · 새 개념 3개 · 복습 1개 · 오답 노트 1문제');
    // 못 만난 개념 (전체 - 30) + 오늘 만난 2개를 시험 전날을 뺀 날 수로 나눈 것이 오늘 몫
    const daysLeft = /시험까지 (\d+)일/.exec(text);
    expect(daysLeft).not.toBeNull();
    const target = Math.ceil((pool.length - 30 + 2) / (Number(daysLeft![1]) - 1));
    expect(text).toContain(`2/${target}개`);
    expect(text).toContain('지금 29개 · 오늘 1개 했어요');
    expect(text).toContain('오늘 1문제 뗐어요');
    expect(text).toContain('지도로 가기');
    expect(text).toContain('백지 복습');
    // 기억 상태 탭의 내용은 아직 그리지 않는다
    expect(text).not.toContain('지금 복습할 개념');
  });

  it('복습 창: 시험 준비도 탭은 장마다 막대를 그리고 어림이라고 밝힌다', async () => {
    const { ReviewHub } = await import('./ReviewHub');
    const titles = new Map(chapters.map((entry) => [entry.number, entry.title]));
    const html = renderToString(createElement(ReviewHub, { entries, chapterNumber: chapter.number, now: NOW, examAt: NOW + 8 * DAY, initialTab: 'ready', chapterTitles: titles, onStart: noop, onOpenBoard: noop, onClose: noop }));
    const text = textOf(html);
    expect(text).toContain('지금 시험을 보면 OX 문제의 약');
    expect(text).toContain('어림');
    expect(html.match(/role="meter"/g)).toHaveLength(chapters.length);
    expect(text).toContain(`${chapter.number}장 · ${chapter.title}`);
    expect(text).toContain('점수를 가장 깎는 개념');
    // 착각으로 표시된 개념이 가장 위에 온다
    expect(text).toContain(pool[2]!.node.title);
  });

  it('복습 창: 시험 준비도 탭에서 모의고사와 약점 요약지를 열 수 있고 지난 모의고사 점수를 보여 준다', async () => {
    const { ReviewHub } = await import('./ReviewHub');
    const base = { entries, chapterNumber: chapter.number, now: NOW, initialTab: 'ready' as const, onStart: noop, onOpenBoard: noop, onClose: noop };
    const plain = textOf(renderToString(createElement(ReviewHub, base)));
    expect(plain).not.toContain('모의고사 보기');
    expect(plain).not.toContain('약점 요약지 보기');
    const mockHistory = [{ at: NOW - DAY, total: 20, right: 14, scope: 'met' as const, byChapter: [] }];
    const text = textOf(renderToString(createElement(ReviewHub, { ...base, mockHistory, onStartMock: noop, onOpenWeakSheet: noop })));
    expect(text).toContain('모의고사 보기');
    expect(text).toContain('지난번 14/20 (70%)');
    expect(text).toContain('약점 요약지 보기');
  });

  it('모의고사: 실제 자료에서 20문제를 뽑으면 개념이 겹치지 않고 여러 장에서 나온다', async () => {
    const { conceptQuestions } = await import('./adapter');
    const { pickMockExam, gradeMockExam } = await import('./mockExam');
    const concepts = entries.map((entry) => ({
      nodeId: entry.nodeId, title: entry.title, chapterNumber: entry.chapterNumber, met: Boolean(entry.memory) || entry.cleared,
      questions: conceptQuestions(entry.concept.node, entry.concept.quizzes),
    }));
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const picked = pickMockExam(concepts, 20, 'all', random);
    expect(picked).toHaveLength(20);
    expect(new Set(picked.map((question) => question.nodeId)).size).toBe(20);
    expect(new Set(picked.map((question) => question.chapterNumber)).size).toBe(chapters.length);
    expect(picked.every((question) => question.prompt.length > 0 && question.explanation.length > 0)).toBe(true);
    // 모두 맞게 답하면 만점
    const answers = new Map(picked.map((question) => [question.id, { choice: question.answer, unsure: false }]));
    expect(gradeMockExam(picked, answers)).toMatchObject({ total: 20, right: 20, score: 1 });
  });

  it('게시판: 전에 틀린 문제가 오답 노트로 붙고 답은 접혀 있다', async () => {
    const { BoardReading } = await import('./BoardReading');
    const battleIds = new Set(pool.filter((concept) => concept.chapterNumber === chapter.number).map((concept) => concept.node.id));
    const world = buildTopDownWorld(chapter.number, chapter.title, chapter.units, battleIds, chapter.game);
    const board = world.boards.find((entry) => battleIds.has(entry.nodeId))!;
    const concept = pool.find((entry) => entry.node.id === board.nodeId)!;
    const questionIds = resolveReviewBattle('probe', '복습', [concept])!.questions.map((question) => question.id);
    const missed = missedQuestions(concept.node, concept.quizzes, questionIds.slice(0, 2));
    const html = renderToString(createElement(BoardReading, { board, urls: new Map<string, string>(), related: [], onOpenRelated: noop, missed }));
    expect(missed.length).toBeGreaterThan(0);
    expect(html.match(/<details/g)).toHaveLength(missed.length);
    expect(html).not.toContain('<details open');
    expect(textOf(html)).toContain('전에 틀린 문제');
    expect(textOf(html)).toContain('정답과 해설 보기');
  });

  it('전리품 도감: 기억 기록이 있고 복습 때가 된 것만 빛이 바랜다', async () => {
    const { LootCollection } = await import('./LootCollection');
    const html = renderToString(createElement(LootCollection, { chapters: chapters.map(chapterLoot), current: chapter.number, cleared, urls: new Map<string, string>(), marks, now: NOW, onClose: noop, onReset: () => true }));
    expect(textOf(html)).toContain('빛바랜 것 2');
    expect(html.match(/is-faded/g)).toHaveLength(2);
  });

  it('전체 지도: 기억 기록이 있는 개념에만 고리가 붙는다', async () => {
    const { MapOverview } = await import('./MapOverview');
    const battleIds = new Set(pool.filter((concept) => concept.chapterNumber === chapter.number).map((concept) => concept.node.id));
    const world = buildTopDownWorld(chapter.number, chapter.title, chapter.units, battleIds, chapter.game);
    const html = renderToString(createElement(MapOverview, { world, marks, onClose: noop, onTravel: noop, onOpenBoard: noop, onReturnToPlaza: noop }));
    expect(html.match(/mm-overview-ring /g)).toHaveLength(3);
    expect(textOf(html)).toContain('복습할 때');
  });

  it('탐험 맵 첫 화면: 복습 버튼에 지금 복습할 개념 수가 붙는다', async () => {
    const { MapleFocusMap } = await import('./MapleFocusMap');
    const html = renderToString(createElement(MapleFocusMap, {
      chapterNumber: chapter.number, chapterTitle: chapter.title, units: chapter.units, chapterGame: chapter.game, urls: new Map<string, string>(), quizMap: chapter.quizzes,
      recordStudy: true,
      progress: { guidedUnitIds: [], studiedNodeIds: ids.slice(0, 5), clearedKeys: ids.slice(0, 5).map((id) => `node:${id}`), bestComboByKey: {} },
      lootChapters: chapters.map(chapterLoot), memory: book, reviewPool: pool, examAt: NOW + 8 * DAY,
      onMemoryChange: noop, onStudyNode: noop, onGuideCompleted: noop, onVictory: noop, onResetProgress: () => true, onClose: noop,
    }));
    // 깬 개념 5개 중 기록 있는 둘(복습할 때 · 착각)과 기록 없는 둘이 복습 대상, 단단한 하나는 아니다
    expect(html).toContain('aria-label="복습 (지금 4개)"');
  });

  it('복습 전투: 해설 · 힌트 · 결과 화면에 기억 안내가 나온다', async () => {
    const { BossBattleView } = await import('./BossBattleView');
    const concepts = pool.slice(0, 6);
    const config = resolveReviewBattle(String(chapter.number), `${chapter.number}장 복습`, concepts)!;
    const render = (until: typeof played.until) => {
      played.until = until;
      return textOf(renderToString(createElement(BossBattleView, {
        config, chapterNumber: chapter.number, examAt: NOW + 8 * DAY, readableNodeIds: new Set(concepts.map((concept) => concept.node.id)),
        onReadConcept: noop, onContinue: until === 'victory' ? noop : undefined, continueLabel: '이어서 복습 · 3문제', onVictory: noop, onClose: noop,
      })));
    };
    expect(render('wrong')).toContain('확신하고 틀린 개념이에요');
    expect(render('hint')).toMatch(/‘ .+ ’ 개념 문제예요/);
    const victory = render('victory');
    expect(victory).toContain('기억 단계');
    expect(victory).toContain('확신하고 틀림');
    expect(victory).toContain('개념 읽기');
    expect(victory).toContain('이어서 복습 · 3문제');
  });

  it('복습 전투: 오답 노트에 있던 문제를 맞히면 뗐는지 남겼는지 알려 준다', async () => {
    const { BossBattleView } = await import('./BossBattleView');
    const concepts = pool.slice(0, 6);
    const base = resolveReviewBattle(String(chapter.number), `${chapter.number}장 복습`, concepts)!;
    const render = (lastAt: number, notedAt?: number) => {
      // 여섯 개념 모두 문제 하나씩이 오답 노트에 있다
      const noted: MemoryBook = Object.fromEntries(concepts.map((concept) => {
        const missed = base.questions.filter((question) => question.nodeId === concept.node.id).slice(0, 1).map((question) => question.id);
        const missedAt = notedAt === undefined ? undefined : Object.fromEntries(missed.map((id) => [id, notedAt]));
        return [concept.node.id, memory({ box: 3, lastAt, dueAt: NOW + DAY, missed, ...(missedAt ? { missedAt } : {}) })];
      }));
      store.set('wingwing:focus-maple:memory:v1', JSON.stringify(noted));
      played.until = 'right';
      try {
        return textOf(renderToString(createElement(BossBattleView, {
          config: withMissedFirst(base, noted), chapterNumber: chapter.number, examAt: NOW + 8 * DAY, readableNodeIds: new Set<string>(), onReadConcept: noop, onVictory: noop, onClose: noop,
        })));
      } finally {
        store.delete('wingwing:focus-maple:memory:v1');
      }
    };
    // 문제별 시각이 없는 옛 기록: 그 개념에 답한 지 오래됐으면 떼고, 방금 답한 개념이면 남긴다
    expect(render(NOW - 3_600_000)).toContain('오답 노트에 있던 문제를 맞혔어요');
    expect(render(NOW - 1000)).toContain('방금 본 문제라 오답 노트에는 남겨 둘게요');
    // 문제별 시각이 있으면 그것으로 가린다: 1분 전에 본 문제는 남기고, 한 시간 전에 본 문제는 뗀다
    expect(render(NOW - 3_600_000, NOW - 60_000)).toContain('방금 본 문제라 오답 노트에는 남겨 둘게요');
    expect(render(NOW - 1000, NOW - 3_600_000)).toContain('오답 노트에 있던 문제를 맞혔어요');
  });
});
