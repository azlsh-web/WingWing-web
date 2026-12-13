import { describe, expect, it, vi } from 'vitest';
import { bioNewSubject, BIO_NEW_CHAPTERS } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { withBiologyExamContent } from '../../biologyExam';
import { gameChapters } from '../game';
import { IRIS_CLOSE_MS, IRIS_HOLD_MS, IRIS_OPEN_MS, IRIS_READY_TIMEOUT_MS } from '../useIrisTransition';
import { quizToOxQuestion, resolveChapterBossBattle, resolveMobBattle, resolveUnitBossBattle } from './adapter';
import { chapterRoutes } from './chapterRoutes';
import { getLearningTarget } from './learning';
import { chapterLoot } from './loot';
import {
  clampMapZoom,
  computeMapZoomBounds,
  MAP_ZOOM_DESKTOP,
  MAP_ZOOM_MOBILE,
  relativeZoomPercent,
  wheelDeltaToZoomFactor,
  zoomCameraAroundPoint,
} from './mapCamera';
import { bubbleMarkdown, buildTopDownWorld, FINAL_NODE_ID, findWalkPath, isWalkable, plainText } from './mapLayout';
import { getRecentQuestionIds, pickRotatedRound, recordAskedQuestionIds, resetQuestionHistory } from './questionPicker';
import { loadLastPlayedChapter, loadPlayerPosition, saveLastPlayedChapter, savePlayerPosition } from './storage';
import { LANE_ZONES, MAX_POS_X, MIN_POS_X, laneCenter, posToZone } from './oxLanes';
import { SEGMENT_HP, SOFT_HIT_DAMAGE, advanceAfterFeedback, buildVictoryReviewItems, createInitialBattleState, healthBarCells, healthBarSegments, segmentHps, submitOxAnswer } from './useBattleEngine';
import type { BattleQuestion, BattleSessionConfig } from './types';

/** 생명과학 NEW 원고(과목/생명과학 NEW/Work)를 사이트 반영과 같은 길로 만든 과목 */
const bio = bioNewSubject('bio-new');
const snap = {
  subject: { id: 'bio-new', name: '생명과학 NEW' },
  nodes: bio.nodes,
  blocks: bio.blocks,
  revisions: Object.fromEntries(bio.revisions.map((r) => [r.blockId, r])),
  quizzes: bio.quizzes,
} as unknown as SubjectSnapshot;
const CHAPTERS = gameChapters(snap, 'ttak');
const EXAM = withBiologyExamContent(snap);
const WORLDS = CHAPTERS.map((chapter) => ({
  chapter,
  world: buildTopDownWorld(chapter.number, chapter.title, chapter.units, new Set(chapter.quizzes.keys()), chapter.game),
}));

describe('생명과학 NEW 글 → 탐험 맵 자동 생성', () => {
  it('7 · 8 · 9 · 12 · 13 · 14장이 모두 맵이 된다', () => {
    expect(CHAPTERS.map((c) => c.number)).toEqual([...BIO_NEW_CHAPTERS]);
  });

  it('10·11장과 제외된 단원의 하위 항목, 항목 전체 제외 표시는 목차와 전투에 들어가지 않는다', () => {
    const chapter = snap.nodes.find((node) => node.kind === 'chapter')!;
    const unit = snap.nodes.find((node) => node.kind === 'unit')!;
    const block = snap.blocks.find((row) => row.kind === 'concept' && row.nodeId === unit.id)!;
    const nodes = [10, 11].flatMap((number) => [
      { ...chapter, id: `chapter-${number}`, label: `${number}장 예전 장` },
      { ...unit, id: `unit-${number}`, parentId: `chapter-${number}` },
    ]);
    const extraBlocks = [10, 11].map((number) => ({ ...block, id: `concept-${number}`, nodeId: `unit-${number}` }));
    const extra = { ...snap, nodes: [...snap.nodes, ...nodes], blocks: [...snap.blocks, ...extraBlocks] };
    const visible = withBiologyExamContent(extra);
    expect(visible.nodes.some((node) => /^1[01]장|^7\.2\.4|^12\.4/.test(node.label))).toBe(false);
    expect(visible.blocks.some((row) => extraBlocks.some((item) => item.id === row.id))).toBe(false);
    expect(gameChapters(extra, 'ttak').map((part) => part.number)).toEqual([...BIO_NEW_CHAPTERS]);

    const excluded = new Map([[7, ['h01', 'h02']], [9, ['f09', 'f10']], [12, ['k01', 'k02', 'k03', 'l01', 'l02']], [13, ['b01', 'b02']]]);
    for (const { chapter: part, world } of WORLDS) {
      const absent = excluded.get(part.number) ?? [];
      const boardKeys = world.boards.map((board) => board.node.readings[0]?.block.itemKey);
      for (const key of absent) expect(boardKeys, `${part.number}장 ${key}`).not.toContain(key);
      expect(world.boards.every((board) => !board.node.out)).toBe(true);
      expect(chapterLoot(part).items.every((item) => !absent.some((key) => item.figureKey === `game${part.number}-${key}`))).toBe(true);
    }
    expect(WORLDS.find((entry) => entry.chapter.number === 12)?.world.branches.map((branch) => branch.title)).not.toContain('운동과 골격');
    expect(WORLDS.find((entry) => entry.chapter.number === 13)?.world.boards.some((board) => board.node.readings[0]?.block.itemKey === 'b03')).toBe(true);
  });

  it('체강 개념의 개인 필기를 쓰면서, 제외된 편형동물은 보정된 글과 OX에서 뺀다', () => {
    const chapter = CHAPTERS.find((part) => part.number === 9)!;
    const unit = chapter.units.find((part) => part.firstItemKey === 'f01')!;
    const board = unit.nodes.find((node) => node.readings[0]?.block.itemKey === 'f04')!;
    expect(board.readings[0]?.rev.markdown).not.toContain('편형동물');
    expect(board.game?.ox.some((ox) => /편형동물|플라나리아/.test(ox.text))).toBe(false);
    expect(unit.game?.summary.join(' ')).not.toContain('편형동물');
    const revisions = { ...EXAM.revisions, [board.id]: { ...EXAM.revisions[board.id]!, markdown: '**내 체강 정리** — 체벽과 장 사이의 공간' } };
    const [personal] = gameChapters(snap, 'ttak', [chapter.id], { nodes: EXAM.nodes, revisions });
    const personalUnit = personal?.units.find((part) => part.unitId === unit.unitId);
    expect(personalUnit?.nodes.find((node) => node.id === board.id)?.title).toBe('내 체강 정리');
  });

  it.each(WORLDS.map((w) => [w.chapter.number, w] as const))('%i장: 수업에서 뺀 단원 말고는 모든 개념이 게시판 하나씩, 단원마다 구역 · 안내원 하나', (_, { chapter, world }) => {
    const concepts = EXAM.blocks.filter((b) => b.kind === 'concept' && chapter.units.some((u) => u.unitId === b.nodeId));
    expect(world.boards.map((b) => b.nodeId).sort()).toEqual(concepts.map((b) => b.id).sort());
    expect(world.regions).toHaveLength(chapter.units.length);
    expect(world.guides).toHaveLength(chapter.units.length);
    for (const board of world.boards) {
      expect(board.node.title.trim(), board.nodeId).not.toBe('');
      expect(board.node.readings[0]?.block.id).toBe(board.nodeId);
    }
  });

  it.each(WORLDS.map((w) => [w.chapter.number, w] as const))('%i장: 장 광장에서 모든 갈림길과 개념까지 이어지고, 구역을 가로지르는 개념 관계가 있다', (number, { chapter, world }) => {
    const config = chapterRoutes[number]!;
    expect(world.branches.map((branch) => branch.title)).toEqual(config.branches.map((branch) => branch.title));
    expect(world.branches.flatMap((branch) => branch.unitIds).sort()).toEqual(chapter.units.map((unit) => unit.unitId).sort());
    const plaza = world.pads.find((pad) => pad.kind === 'hub' && Math.hypot(pad.x - world.spawnX, pad.y - world.spawnY) < pad.r)!;
    const root = plaza.id.replace(/^pad-/, '');
    const visited = new Set([root]);
    const pending = [root];
    for (const id of pending) {
      for (const { fromId, toId } of world.edges) {
        const next = fromId === id ? toId : toId === id ? fromId : undefined;
        if (next && !visited.has(next)) {
          visited.add(next);
          pending.push(next);
        }
      }
    }
    for (const branch of world.branches) {
      expect(world.edges.some((edge) => edge.fromId === root && edge.toId === branch.id), branch.title).toBe(true);
      expect(isWalkable(world, branch.x, branch.y + 46), branch.title).toBe(true);
      expect(findWalkPath(world, world.spawnX, world.spawnY, branch.x, branch.y + 46).at(-1)).toEqual([branch.x, branch.y + 46]);
    }
    for (const board of world.boards) expect(visited.has(board.nodeId), board.node.title).toBe(true);
    expect(visited.has(FINAL_NODE_ID)).toBe(true);
    const byItemKey = new Map(world.boards.map((board) => [board.node.readings[0]?.block.itemKey, board]));
    for (const [from, to, relation] of config.links) {
      const fromId = byItemKey.get(from)?.nodeId;
      const toId = byItemKey.get(to)?.nodeId;
      const edge = world.edges.find((entry) => (entry.fromId === fromId && entry.toId === toId) || (entry.fromId === toId && entry.toId === fromId));
      expect(edge?.relation, `${from} ↔ ${to}`).toBe(relation);
    }
    const linkedNodes = new Set(world.edges.filter((edge) => edge.relation).flatMap((edge) => [edge.fromId, edge.toId]));
    for (const board of world.boards) expect(linkedNodes.has(board.nodeId), board.node.title).toBe(true);
    const groupByNode = new Map(world.boards.map((board) => [board.nodeId, world.branches.find((branch) => branch.unitIds.includes(board.unitId))?.id]));
    expect(world.edges.some((edge) => edge.relation && groupByNode.get(edge.fromId) !== groupByNode.get(edge.toId))).toBe(true);
  });

  it.each(WORLDS.map((w) => [w.chapter.number, w] as const))('%i장: 안내원은 단원 질문을 건네고 단원 끝에 1쪽 정리와 소보스가 있다', (_, { chapter, world }) => {
    for (const guide of world.guides) {
      const unit = chapter.units[Number(guide.regionId.slice(4))]!;
      expect(unit.game, unit.unitLabel).toBeTruthy();
      expect(guide.greeting).toBe(unit.game?.guideQuestion);
      expect(guide.pathHint).toBe(unit.game?.link);
      const end = world.boards.find((b) => b.nodeId === unit.nodes.at(-1)?.id);
      expect(end?.unitSummary).toEqual(unit.game?.summary);
      const boss = world.unitBosses.find((b) => b.unitId === unit.unitId);
      expect(boss?.game.name).toBe(unit.game?.name);
      expect(boss?.anchorNodeId).toBe(end?.nodeId);
    }
  });

  it.each(WORLDS.map((w) => [w.chapter.number, w] as const))('%i장: OX가 있는 개념마다 몹 하나, 몹은 그 개념의 OX만 낸다', (_, { chapter, world }) => {
    const expected = world.boards.filter((b) => chapter.quizzes.has(b.nodeId) || b.node.game?.ox.length);
    expect(world.mobs.map((m) => m.nodeId).sort()).toEqual(expected.map((b) => b.nodeId).sort());
    for (const mob of world.mobs) {
      const board = world.boards.find((b) => b.nodeId === mob.nodeId)!;
      const quizzes = chapter.quizzes.get(board.nodeId) ?? [];
      expect(quizzes.every((q) => q.format === 'ox' && q.blockIds?.includes(board.nodeId))).toBe(true);
      const cfg = resolveMobBattle(mob, board, quizzes, true)!;
      expect(cfg.questions).toHaveLength(quizzes.length + (board.node.game?.ox.length ?? 0));
      expect(cfg.questions.every((q) => q.nodeId === board.nodeId)).toBe(true);
      expect(cfg.questions.filter((q) => q.studyQuiz).map((q) => q.studyQuiz?.id)).toEqual(quizzes.map((q) => q.id));
      expect(cfg.nodeBattleKey).toBe(`node:${board.nodeId}`);
    }
  });

  it.each(WORLDS.map((w) => [w.chapter.number, w] as const))('%i장: 게시판 · 몹 · 안내원 · 보스가 모두 길 위에 있고, 출발점에서 보스까지 걸어갈 수 있다', (_, { world }) => {
    expect(isWalkable(world, world.spawnX, world.spawnY)).toBe(true);
    for (const b of world.boards) expect(isWalkable(world, b.x + 8, b.y + 62), b.nodeId).toBe(true);
    for (const m of world.mobs) {
      expect(isWalkable(world, m.homeX, m.homeY), m.id).toBe(true);
      expect(m.edgeId.startsWith('edge-'), m.id).toBe(true);
    }
    for (const g of world.guides) expect(isWalkable(world, g.x, g.y), g.id).toBe(true);
    for (const boss of world.unitBosses) expect(isWalkable(world, boss.x, boss.y + 10), boss.unitId).toBe(true);
    expect(isWalkable(world, world.finalPortal.x, world.finalPortal.y + 68)).toBe(true);
    const path = findWalkPath(world, world.spawnX, world.spawnY, world.finalPortal.x, world.finalPortal.y + 68);
    expect(path.at(-1)).toEqual([world.finalPortal.x, world.finalPortal.y + 68]);
  });

  it.each(WORLDS.map((w) => [w.chapter.number, w] as const))('%i장: 장 보스는 온 장의 문제를 모아 개념별로 한 문제씩 낸다', (_, { chapter, world }) => {
    const cfg = resolveChapterBossBattle(chapter.number, chapter.title, world.boards, chapter.quizzes, chapter.game, true)!;
    expect(cfg.battleKey).toBe(`chapter:${chapter.number}`);
    expect(cfg.loot).toEqual(chapter.game?.loot);
    expect(cfg.nextChapter).toEqual(chapter.game?.next);
    expect(cfg.questions.filter((q) => q.studyQuiz).map((q) => q.id).sort()).toEqual([...new Set([...chapter.quizzes.values()].flat().map((q) => q.id))].sort());
    expect(cfg.questions.filter((q) => !q.studyQuiz)).toHaveLength(world.boards.reduce((sum, b) => sum + (b.node.game?.ox.length ?? 0), 0));
    const asked = createInitialBattleState(cfg, { rng: () => 0.25 }).queue.map((item) => item.question.nodeId);
    expect(asked.sort()).toEqual([...new Set(cfg.questions.map((q) => q.nodeId))].sort());
  });

  it('7장 첫 몹은 문제집 1개와 게임 4개를 섞고 재도전 첫 문제가 달라진다', () => {
    const { chapter, world } = WORLDS[0]!;
    const board = world.boards.find((b) => b.node.readings[0]?.block.itemKey === 'a01')!;
    const mob = world.mobs.find((m) => m.nodeId === board.nodeId)!;
    const config = resolveMobBattle(mob, board, chapter.quizzes.get(board.nodeId) ?? [], true)!;
    expect(config.bossName).toBe('계단서열 석상');
    const reward = chapterLoot(chapter).items.find((item) => item.key === config.nodeBattleKey);
    expect(reward?.loot).toEqual(config.loot);
    expect(reward?.figureKey).toBe('game7-a01');
    expect(config.figureKey).toBe('game7-a01');
    expect(config.questions).toHaveLength(5);
    expect(config.questions.filter((q) => q.studyQuiz)).toHaveLength(1);
    expect(config.questions[0]?.bossTalk.hintOnCenter).toBe(board.node.game?.talk.hint);
    expect(config.questions[0]?.bossTalk.tauntOnWrong).toBe(board.node.game?.talk.wrong);
    expect(config.questions[0]?.bossTalk.panicOnHit).toBe(board.node.game?.talk.hit);
    expect(config.introLine).toBe(board.node.game?.talk.intro);
    expect(config.defeatLine).toBe(board.node.game?.talk.defeat);

    resetQuestionHistory(config.battleKey);
    const first = createInitialBattleState(config, { rng: () => 0.4 });
    recordAskedQuestionIds(config.battleKey, first.roundQuestionIds, config.questions.length, false);
    const replay = createInitialBattleState(config, { rng: () => 0.4 });
    expect(first.roundQuestionIds).toHaveLength(3);
    expect(replay.roundQuestionIds[0]).not.toBe(first.roundQuestionIds[0]);
    expect(replay.roundQuestionIds.some((id) => !first.roundQuestionIds.includes(id))).toBe(true);
    resetQuestionHistory(config.battleKey);
  });

  it('소보스는 자기 단원 개념의 OX만 쓰고 전리품을 준다', () => {
    const { chapter, world } = WORLDS[0]!;
    const boss = world.unitBosses[0]!;
    const config = resolveUnitBossBattle(boss, world.boards, chapter.quizzes, true)!;
    const ids = world.boards.filter((board) => board.unitId === boss.unitId).map((board) => board.nodeId);
    expect(boss.figureKey).toBe('game7-u-a01');
    expect(config.loot?.name).toBe('지층의 열쇠');
    expect(config.unitSummary).toEqual(boss.game.summary);
    expect([...new Set(config.questions.map((q) => q.nodeId))]).toEqual(ids);
    expect(config.questions.some((q) => q.studyQuiz)).toBe(true);
    expect(config.questions.some((q) => !q.studyQuiz)).toBe(true);
    expect(config.roundSize).toBe(ids.length);
  });

  it('게임 글이 없으면 펫쌤 브릿지와 문제집 OX 전투가 그대로 동작한다', () => {
    const [chapter] = gameChapters({ ...snap, blocks: snap.blocks.filter((b) => b.kind !== 'game') }, 'ttak');
    const world = buildTopDownWorld(chapter!.number, chapter!.title, chapter!.units, new Set(chapter!.quizzes.keys()));
    expect(world.unitBosses).toHaveLength(0);
    expect(world.guides[0]?.greeting).toBe(plainText(chapter!.units[0]!.bridge!));
    const board = world.boards[0]!;
    const mob = world.mobs.find((m) => m.nodeId === board.nodeId)!;
    const config = resolveMobBattle(mob, board, chapter!.quizzes.get(board.nodeId) ?? [])!;
    expect(config.questions.every((q) => !q.studyQuiz && !q.id.startsWith('game:'))).toBe(true);
    expect(config.roundSize).toBe(config.questions.length);
  });

  it('OX 문제는 선지 0 = O, 해설은 정답 선지의 풀이', () => {
    const q = bio.quizzes.find((x) => x.format === 'ox')!;
    const battle = quizToOxQuestion(q, 'n')!;
    expect(battle.answer).toBe(q.answerIndex === 0);
    expect(battle.explanation).toBe(bubbleMarkdown(q.choices[q.answerIndex!]!.explanation));
    expect(quizToOxQuestion(bio.quizzes.find((x) => x.format !== 'ox')!, 'n')).toBeNull();
  });

  it('단원 안내원 → 게시판 → 몹 → 소보스 → 다음 단원 안내원 순서로 진행한다', () => {
    const { world } = WORLDS[0]!;
    const practice = (id: string) => world.mobs.some((mob) => mob.nodeId === id);
    const [first, second] = world.boards.filter((board) => !board.node.out);
    const studied = new Set<string>();
    const cleared = new Set<string>();
    const guided = new Set<string>();
    const main = () => getLearningTarget(world, studied, cleared, practice, guided);
    expect(main()).toEqual({ nodeId: first!.nodeId, mode: 'guide' });
    guided.add(first!.unitId);
    expect(main()).toEqual({ nodeId: first!.nodeId, mode: 'read' });
    studied.add(first!.nodeId);
    expect(main()).toEqual({ nodeId: first!.nodeId, mode: practice(first!.nodeId) ? 'practice' : 'read' });
    cleared.add(`node:${first!.nodeId}`);
    expect(main()).toEqual({ nodeId: second!.nodeId, mode: 'read' });
    const ids = world.boards.filter((board) => !board.node.out).map((board) => board.nodeId);
    const allStudied = new Set(ids);
    const allCleared = new Set(ids.map((id) => `node:${id}`));
    const firstBoss = world.unitBosses[0]!;
    expect(getLearningTarget(world, allStudied, allCleared, practice, guided)).toEqual({ nodeId: firstBoss.anchorNodeId, mode: 'unit-boss' });
    allCleared.add(`unit:${firstBoss.unitId}`);
    expect(getLearningTarget(world, allStudied, allCleared, practice, guided)).toEqual({ nodeId: world.guides[1]!.anchorNodeId, mode: 'guide' });
    for (const boss of world.unitBosses) allCleared.add(`unit:${boss.unitId}`);
    expect(getLearningTarget(world, allStudied, allCleared, practice, guided)).toEqual({ nodeId: FINAL_NODE_ID, mode: 'boss' });
  });
});

describe('questionPicker 순환·셔플 출제 & useBattleEngine 상태 머신', () => {
  it('체력바는 개념의 출제 순서와 무관하게 오른쪽부터 부분 피해와 크리티컬을 표시한다', () => {
    expect(healthBarSegments(3 * SEGMENT_HP - SOFT_HIT_DAMAGE, 3)).toEqual([SEGMENT_HP, SEGMENT_HP, SEGMENT_HP - SOFT_HIT_DAMAGE]);
    expect(healthBarSegments(2 * SEGMENT_HP - SOFT_HIT_DAMAGE, 3)).toEqual([SEGMENT_HP, SEGMENT_HP - SOFT_HIT_DAMAGE, 0]);
    expect(healthBarSegments(0, 3)).toEqual([0, 0, 0]);
  });
  const pool: BattleQuestion[] = Array.from({ length: 8 }, (_, i) => ({
    id: `rot-q-${i}`,
    nodeId: 'test',
    conceptKey: i < 4 ? 'a01' : 'a02',
    attackType: 'normal',
    prompt: `명제 ${i}이다.`,
    answer: i % 2 === 0,
    explanation: `명제 ${i}에 대한 설명이다.`,
    bossTalk: { tauntOnWrong: '틀렸어!', hintOnCenter: '다시 생각해 봐.', panicOnHit: '정확해!' },
  }));

  it('매 라운드마다 미출제 문항을 우선 순환하고 O/X를 골고루 섞는다', () => {
    resetQuestionHistory('test:rot');
    const r1 = pickRotatedRound(pool, { battleKey: 'test:rot', roundSize: 4 });
    const r2 = pickRotatedRound(pool, { battleKey: 'test:rot', roundSize: 4 });

    expect(r1.length).toBe(4);
    expect(r2.length).toBe(4);
    // 1라운드와 2라운드가 겹치지 않고 전체 8문항을 한 바퀴 순환해야 한다
    const ids1 = new Set(r1.map((q) => q.id));
    const ids2 = new Set(r2.map((q) => q.id));
    expect([...ids1].filter((id) => ids2.has(id)).length).toBe(0);
    expect(new Set([...ids1, ...ids2]).size).toBe(8);

    // 각 라운드가 O와 X를 모두 포함해 정답 예측을 막는다
    expect(r1.some((q) => q.answer === true) && r1.some((q) => q.answer === false)).toBe(true);
    expect(r2.some((q) => q.answer === true) && r2.some((q) => q.answer === false)).toBe(true);
  });

  it('게임 OX 출제 이력은 전투를 여는 동안만 기억한다', () => {
    const key = 'test:game-history';
    const setItem = vi.fn();
    vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem } });
    try {
      recordAskedQuestionIds(key, ['game:node:0'], 5, false);
      expect(getRecentQuestionIds(key)).toEqual(['game:node:0']);
      expect(setItem).not.toHaveBeenCalled();
    } finally {
      resetQuestionHistory(key);
      vi.unstubAllGlobals();
    }
  });

  const sampleConfig: BattleSessionConfig = {
    battleKey: 'node:test',
    kind: 'sub-boss',
    title: '테스트 개념',
    bossName: '테스트 몹',
    bossSubtitle: '검증용',
    avatarEmoji: '👾',
    themeColor: '#60a5fa',
    introLine: '시작해 보자!',
    defeatLine: '제대로 알고 있네!',
    questions: [pool[0]!],
  };

  it('렌더링 중 라운드가 다시 만들어져도 출제 기록을 앞당기지 않는다', () => {
    const battleKey = 'test:unopened-round';
    const config = { ...sampleConfig, battleKey, questions: pool, roundSize: 4 };
    resetQuestionHistory(battleKey);

    const round = createInitialBattleState(config);
    createInitialBattleState(config);

    expect(round.roundQuestionIds).toEqual(round.queue.map(({ question }) => question.id));
    expect(getRecentQuestionIds(battleKey)).toEqual([]);
  });

  it('힌트를 반복해서 봐도 같은 문제로 돌아가고 대기열·체력·콤보를 유지한다', () => {
    const initial = createInitialBattleState({ ...sampleConfig, questions: pool, roundSize: 3 });
    const [first, second] = initial.queue;
    const hint = submitOxAnswer(initial, 0);

    expect(hint.feedback?.question).toBe(first!.question);
    expect(hint.feedback?.willRequeue).toBe(false);
    const retry = advanceAfterFeedback(hint);
    const secondRetry = advanceAfterFeedback(submitOxAnswer(retry, 0));

    expect(secondRetry.stage).toBe('question');
    expect(secondRetry.queue).toBe(initial.queue);
    expect(secondRetry.bossHp).toBe(initial.bossHp);
    expect(secondRetry.combo).toBe(initial.combo);
    expect(secondRetry.reviewNotes[first!.question.id]?.tags).toEqual(['모르겠음']);

    const hit = submitOxAnswer(secondRetry, first!.question.answer ? 2 : -2);
    expect(hit.feedback?.question).toBe(first!.question);
    expect(advanceAfterFeedback(hit).queue[0]).toBe(second);
  });

  it('크리티컬은 남은 칸을 한 번에, 그냥 정답은 1/3칸씩 깎고, 오답은 진행을 유지한 채 같은 개념의 다른 질문으로 재출제한다', () => {
    const multiConceptConfig: BattleSessionConfig = {
      ...sampleConfig,
      questions: pool,
      roundSize: 2, // a01, a02 각 1칸씩 (총 2칸)
    };
    const full = SEGMENT_HP * 2;
    let s = createInitialBattleState(multiConceptConfig, { rng: () => 0.25 });
    expect(s.totalSegments).toBe(2);
    expect(s.bossHp).toBe(full);
    expect(s.bossMaxHp).toBe(full);
    expect(new Set(s.queue.map((it) => it.question.conceptKey))).toEqual(new Set(['a01', 'a02']));

    // 1) 그냥 정답(±1): 1/3칸 깎고 같은 개념의 다른 질문으로 뒤로 재출제
    const q1 = s.queue[0]!.question;
    s = submitOxAnswer(s, q1.answer ? 1 : -1, () => 0);
    expect(s.feedback?.kind).toBe('hit-half');
    expect(s.feedback?.damage).toBe(SOFT_HIT_DAMAGE);
    expect(s.feedback?.segmentCleared).toBe(false);
    expect(s.feedback?.willRequeue).toBe(true);
    expect(s.feedback?.requeuedDifferent).toBe(true);
    expect(s.feedback?.zone).toBe(q1.answer ? 1 : -1);
    expect(s.bossHp).toBe(full - 1);
    expect(s.queue.length).toBe(2);
    expect(s.queue[1]!.question.conceptKey).toBe(q1.conceptKey);
    expect(s.queue[1]!.question.id).not.toBe(q1.id);
    expect(s.queue[1]!.remainingHp).toBe(SEGMENT_HP - 1);
    s = advanceAfterFeedback(s);

    // 2) 다른 칸에서 오답: 피해 없음 + 콤보 초기화 + 재출제
    const q2 = s.queue[0]!.question;
    s = submitOxAnswer(s, q2.answer ? -2 : 2, () => 0);
    expect(s.feedback?.kind).toBe('wrong-strong');
    expect(s.feedback?.damage).toBe(0);
    expect(s.combo).toBe(0);
    expect(s.bossHp).toBe(full - 1);
    s = advanceAfterFeedback(s);

    // 3) 1/3 깎인 칸으로 돌아와 오답: 쌓인 진행은 유지된다
    expect(s.queue[0]!.remainingHp).toBe(SEGMENT_HP - 1);
    const q3 = s.queue[0]!.question;
    s = submitOxAnswer(s, q3.answer ? -1 : 1, () => 0);
    expect(s.feedback?.kind).toBe('wrong-mild');
    expect(s.queue[1]!.remainingHp).toBe(SEGMENT_HP - 1);
    expect(s.bossHp).toBe(full - 1);
    s = advanceAfterFeedback(s);

    // 4) 다른 칸(q2 개념)을 그냥 정답 3번으로 통과 — 앞에 다른 칸이 오면 오답으로 뒤로 보낸다
    const bringToFront = (key: string | undefined) => {
      while (s.queue[0]!.question.conceptKey !== key) {
        const q = s.queue[0]!.question;
        s = advanceAfterFeedback(submitOxAnswer(s, q.answer ? -1 : 1, () => 0));
      }
    };
    for (let i = 0; i < SEGMENT_HP; i++) {
      bringToFront(q2.conceptKey);
      const q = s.queue[0]!.question;
      s = submitOxAnswer(s, q.answer ? 1 : -1, () => 0);
      expect(s.feedback?.segmentCleared).toBe(i === SEGMENT_HP - 1);
      s = advanceAfterFeedback(s);
    }
    expect(s.queue.length).toBe(1);
    expect(s.bossHp).toBe(SEGMENT_HP - 1);

    // 5) 1/3 깎인 칸을 크리티컬로 맞히면 남은 2/3을 한 번에 깎고 통과 → 승리
    const last = s.queue[0]!.question;
    s = submitOxAnswer(s, last.answer ? 2 : -2, () => 0);
    expect(s.feedback?.kind).toBe('hit-full');
    expect(s.feedback?.damage).toBe(SEGMENT_HP - 1);
    expect(s.feedback?.segmentCleared).toBe(true);
    expect(s.bossHp).toBe(0);
    s = advanceAfterFeedback(s);
    expect(s.stage).toBe('victory');
  });

  it('체력바는 칸(개념)마다 따로 깎이고, 다시 출제돼도 같은 칸을 쓴다', () => {
    let s = createInitialBattleState({ ...sampleConfig, questions: pool, roundSize: 2 }, { rng: () => 0.25 });
    expect(segmentHps(s)).toEqual([SEGMENT_HP, SEGMENT_HP]);

    // 0번 칸을 그냥 정답 → 0번 칸만 1 깎이고 뒤로 재출제돼도 칸 번호 유지
    const first = s.queue[0]!;
    s = submitOxAnswer(s, first.question.answer ? 1 : -1, () => 0);
    expect(s.feedback?.slot).toBe(first.slot);
    expect(segmentHps(s)[first.slot]).toBe(SEGMENT_HP - 1);
    expect(segmentHps(s)[1 - first.slot]).toBe(SEGMENT_HP);
    expect(s.queue[1]!.slot).toBe(first.slot);
    s = advanceAfterFeedback(s);

    // 다른 칸을 크리티컬 → 그 칸만 0, 1/3 깎인 칸은 그대로
    const second = s.queue[0]!;
    s = submitOxAnswer(s, second.question.answer ? 2 : -2, () => 0);
    expect(s.feedback?.slot).toBe(second.slot);
    expect(segmentHps(s)[second.slot]).toBe(0);
    expect(segmentHps(s)[first.slot]).toBe(SEGMENT_HP - 1);
  });

  it('체력바는 지금 개념을 살아 있는 칸 맨 오른쪽에 두어, 크리티컬이 다른 개념 칸까지 깎아 보이지 않는다', () => {
    let s = createInitialBattleState({ ...sampleConfig, questions: pool, roundSize: 2 }, { rng: () => 0.25 });
    expect(healthBarCells(s)).toEqual({ hps: [SEGMENT_HP, SEGMENT_HP], focusIndex: 1 });

    // 첫 개념을 그냥 정답 → 맞힌 칸이 오른쪽 끝에서 1/3 깎여 보인다
    const first = s.queue[0]!;
    s = submitOxAnswer(s, first.question.answer ? 1 : -1, () => 0);
    expect(healthBarCells(s)).toEqual({ hps: [SEGMENT_HP, SEGMENT_HP - 1], focusIndex: 1 });
    s = advanceAfterFeedback(s);

    // 다음 개념이 오른쪽 끝 칸(가득 참), 1/3 깎인 개념은 왼쪽 칸으로. 합계로 그리면 [3, 2]가 돼 칸이 섞였다
    expect(healthBarCells(s)).toEqual({ hps: [SEGMENT_HP - 1, SEGMENT_HP], focusIndex: 1 });

    // 크리티컬 → 오른쪽 끝 칸만 비고, 1/3 깎인 칸은 그대로
    const second = s.queue[0]!;
    s = submitOxAnswer(s, second.question.answer ? 2 : -2, () => 0);
    expect(s.feedback?.damage).toBe(SEGMENT_HP);
    expect(healthBarCells(s)).toEqual({ hps: [SEGMENT_HP - 1, 0], focusIndex: 1 });
    s = advanceAfterFeedback(s);
    expect(healthBarCells(s)).toEqual({ hps: [SEGMENT_HP - 1, 0], focusIndex: 0 });
  });

  it('바닥 5레인은 왼쪽부터 O⚡·O·힌트·X·X⚡이다', () => {
    expect(LANE_ZONES).toEqual([2, 1, 0, -1, -2]);
    expect(posToZone(MIN_POS_X)).toBe(2);
    expect(posToZone(30)).toBe(1);
    expect(posToZone(50)).toBe(0);
    expect(posToZone(70)).toBe(-1);
    expect(posToZone(MAX_POS_X)).toBe(-2);
    expect(posToZone(laneCenter(1))).toBe(1);
  });

  it('결과 화면 리뷰 목록은 문항당 대표 상태 하나만 남기고 오답 → 힌트 → 애매 순으로 정렬한다', () => {
    const items = buildVictoryReviewItems({
      q1: { prompt: '문항1', explanation: '애매 해설이다.', tags: ['애매함'] },
      q2: { prompt: '문항2', explanation: '힌트 후 오답 해설이다.', tags: ['모르겠음', '오답'] },
      q3: { prompt: '문항3', explanation: '힌트 해설이다.', tags: ['모르겠음', '애매함'] },
      q4: { prompt: '문항4', explanation: '오답 해설이다.', tags: ['오답'] },
    });

    expect(items).toEqual([
      { id: 'q2', explanation: '힌트 후 오답 해설이다.', tone: 'wrong', label: '오답' },
      { id: 'q4', explanation: '오답 해설이다.', tone: 'wrong', label: '오답' },
      { id: 'q3', explanation: '힌트 해설이다.', tone: 'hint', label: '힌트' },
      { id: 'q1', explanation: '애매 해설이다.', tone: 'mild', label: '애매' },
    ]);
  });

  it('마지막 캐릭터 위치와 챕터를 챕터별로 저장·복원한다', () => {
    const store = new Map<string, string>();
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); },
          removeItem: (k: string) => { store.delete(k); },
        },
      },
      configurable: true,
    });
    try {
      expect(loadPlayerPosition(7)).toBeNull();
      savePlayerPosition(7, { x: 1234.6, y: 567.2, facing: 'left' });
      savePlayerPosition(8, { x: 410, y: 320, facing: 'right' });
      expect(loadPlayerPosition(7)).toEqual({ x: 1235, y: 567, facing: 'left' });
      expect(loadPlayerPosition(8)).toEqual({ x: 410, y: 320, facing: 'right' });

      expect(loadLastPlayedChapter()).toBeNull();
      saveLastPlayedChapter(9);
      expect(loadLastPlayedChapter()).toBe(9);
      expect(loadPlayerPosition(7)).toEqual({ x: 1235, y: 567, facing: 'left' });

      store.clear();
      store.set('wingwing:focus-maple:pos:v2', JSON.stringify({
        positionsByChapter: { 7: { x: 50, y: 100, facing: 'left' }, 6: { x: 100, y: 50, facing: 'right' } },
        lastChapterNumber: 7,
      }));
      expect(loadLastPlayedChapter()).toBe(7);
      expect(loadPlayerPosition(7)).toBeNull();
      expect(loadPlayerPosition(6)).toEqual({ x: 100, y: 50, facing: 'right' });
    } finally {
      Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true });
    }
  });

  it('원형 아이리스 전환 타이밍이 체감 가능한 충분한 호흡과 준비 대기 상한을 유지한다', () => {
    expect(IRIS_CLOSE_MS).toBeGreaterThanOrEqual(400);
    expect(IRIS_HOLD_MS).toBeGreaterThanOrEqual(100);
    expect(IRIS_OPEN_MS).toBeGreaterThanOrEqual(450);
    expect(IRIS_READY_TIMEOUT_MS).toBeGreaterThanOrEqual(4000);
  });

  it('맵 카메라 시점 줌 범위가 모든 챕터·화면 크기에서 가독성 최소치와 여백 방지 덮개 배율을 모두 보장한다', () => {
    for (const { world } of WORLDS) {

      const desktop = computeMapZoomBounds(1280, 666, world.width, world.height);
      expect(desktop.min).toBeGreaterThanOrEqual(MAP_ZOOM_DESKTOP.min);
      expect(desktop.min).toBeGreaterThanOrEqual(Math.max(1280 / world.width, 666 / world.height));
      expect(desktop.default).toBe(MAP_ZOOM_DESKTOP.default);
      expect(desktop.max).toBe(MAP_ZOOM_DESKTOP.max);
      expect(desktop.min).toBeLessThan(desktop.default);
      expect(desktop.default).toBeLessThan(desktop.max);

      const mobile = computeMapZoomBounds(390, 740, world.width, world.height);
      expect(mobile.min).toBeGreaterThanOrEqual(MAP_ZOOM_MOBILE.min);
      expect(mobile.min).toBeGreaterThanOrEqual(Math.max(390 / world.width, 740 / world.height));
      expect(mobile.default).toBe(MAP_ZOOM_MOBILE.default);
      expect(mobile.max).toBe(MAP_ZOOM_MOBILE.max);
    }

    // 초대형 화면에서도 맵 바깥 빈 배경이 드러나지 않도록 최소 덮개 배율이 하한을 끌어올린다
    const ultraWide = computeMapZoomBounds(2800, 1400, 4166, 2714);
    expect(ultraWide.min).toBeGreaterThanOrEqual(2800 / 4166);
    expect(ultraWide.min).toBeLessThanOrEqual(ultraWide.default);
    expect(ultraWide.default).toBeLessThanOrEqual(ultraWide.max);

    const bounds = computeMapZoomBounds(1280, 666, 4267, 2902);
    expect(clampMapZoom(0.1, bounds)).toBe(bounds.min);
    expect(clampMapZoom(5.0, bounds)).toBe(bounds.max);
    expect(clampMapZoom(Number.NaN, bounds)).toBe(bounds.default);
    expect(relativeZoomPercent(bounds.default, bounds)).toBe(100);
    expect(relativeZoomPercent(bounds.min, bounds)).toBe(60);
    expect(relativeZoomPercent(bounds.max, bounds)).toBe(152);
  });

  it('맵 카메라 줌 계산이 기준점(플레이어/커서)을 고정하고 트랙패드 핀치와 마우스 휠을 구분해 부드럽게 변환한다', () => {
    const prevScale = 0.92;
    const nextScale = 1.25;
    const camX = -900;
    const camY = -600;
    const anchorX = 640;
    const anchorY = 333;
    const worldBeforeX = (anchorX - camX) / prevScale;
    const worldBeforeY = (anchorY - camY) / prevScale;

    const nextCam = zoomCameraAroundPoint({
      camX,
      camY,
      prevScale,
      nextScale,
      anchorX,
      anchorY,
      viewWidth: 1280,
      viewHeight: 666,
      worldWidth: 4267,
      worldHeight: 2902,
    });

    // 확대 후에도 기준 화면 좌표 아래의 월드 지점이 동일하게 유지된다
    const worldAfterX = (anchorX - nextCam.x) / nextScale;
    const worldAfterY = (anchorY - nextCam.y) / nextScale;
    expect(worldAfterX).toBeCloseTo(worldBeforeX, 3);
    expect(worldAfterY).toBeCloseTo(worldBeforeY, 3);

    // 트랙패드 미세 핀치는 과도하게 튀지 않고, 마우스 휠 1칸은 안정적인 폭으로 확대·축소된다
    const pinchStep = wheelDeltaToZoomFactor(-4, 0, true);
    expect(pinchStep).toBeGreaterThan(1.01);
    expect(pinchStep).toBeLessThan(1.05);

    const wheelIn = wheelDeltaToZoomFactor(-100, 0, false);
    const wheelOut = wheelDeltaToZoomFactor(100, 0, false);
    expect(wheelIn).toBeGreaterThan(1.08);
    expect(wheelIn).toBeLessThan(1.18);
    expect(wheelOut).toBeGreaterThan(0.84);
    expect(wheelOut).toBeLessThan(0.93);
    expect(wheelDeltaToZoomFactor(0, 0, false)).toBe(1);
  });
});
