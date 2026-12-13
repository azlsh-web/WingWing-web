/** 게시판에 묶인 문제집 OX와 게임 OX → 몹 · 소보스 · 장 보스 전투, 그리고 복습 원정 */
import { gameFigureKey, type GameChapterText, type GameCharacter } from '../../../../core/workflow/game';
import type { Quiz } from '../../../../types/schema';
import type { FocusNode } from '../types';
import { bubbleMarkdown, type MapBoard, type WorldMob, type WorldUnitBoss } from './mapLayout';
import { conceptLoot } from './loot';
import { missedRested, type MemoryBook } from './memory';
import type { BattleQuestion, BattleSessionConfig, BossTalk } from './types';

function battleTalk(game?: GameCharacter): BossTalk {
  return {
    tauntOnWrong: game?.talk.wrong || '틀렸어! 핵심 기준을 다시 짚어 봐.',
    hintOnCenter: game?.talk.hint || '주어랑 범위가 맞는지 차분히 따져 봐.',
    panicOnHit: game?.talk.hit || '정확해! 제대로 알고 있네.',
  };
}

/** OX 문제 하나 → 전투 문항. 선지 0 = O. 해설은 정답 선지의 풀이 */
export function quizToOxQuestion(quiz: Quiz, nodeId: string): BattleQuestion | null {
  if (quiz.retired || quiz.format !== 'ox' || (quiz.answerIndex !== 0 && quiz.answerIndex !== 1)) return null;
  const prompt = bubbleMarkdown(quiz.question);
  if (!prompt) return null;
  const right = quiz.choices[quiz.answerIndex]?.explanation?.trim();
  return {
    id: quiz.id,
    nodeId,
    attackType: 'normal',
    prompt,
    answer: quiz.answerIndex === 0,
    explanation: bubbleMarkdown(right || quiz.explanation || '개념 글을 다시 읽어 보자.'),
    bossTalk: battleTalk(),
  };
}

/** 개념(게시판) 하나의 문제집 OX + 게임 OX. grouped면 문제집 OX도 같은 개념으로 묶어 개념마다 한 칸을 쓴다 */
function nodeQuestions(node: FocusNode, quizzes: readonly Quiz[], bossTalk: BossTalk, grouped: boolean, recordStudy = false): BattleQuestion[] {
  const nodeId = node.id;
  const conceptKey = grouped ? nodeId : undefined;
  const conceptTitle = node.title;
  const questions = quizzes.flatMap((quiz) => {
    const question = quizToOxQuestion(quiz, nodeId);
    if (!question) return [];
    const { id, subjectId, contentHash } = quiz;
    const studyQuiz = recordStudy ? { id, subjectId, contentHash } : undefined;
    return [{ ...question, bossTalk, conceptKey, conceptTitle, studyQuiz }];
  });
  const gameQuestions = (node.game?.ox ?? []).map((ox, index): BattleQuestion => ({
    id: `game:${nodeId}:${index}`,
    nodeId,
    conceptKey: nodeId,
    conceptTitle,
    attackType: 'normal',
    prompt: bubbleMarkdown(ox.text),
    answer: ox.answer,
    explanation: bubbleMarkdown(ox.why),
    bossTalk,
  }));
  return [...questions, ...gameQuestions];
}

/** 모의고사: 이 개념에서 낼 수 있는 OX 문제 전부 (풀이 기록은 남기지 않는다) */
export function conceptQuestions(node: FocusNode, quizzes: readonly Quiz[]): BattleQuestion[] {
  return nodeQuestions(node, quizzes, battleTalk(), true);
}

/** 오답 노트: 이 개념에서 전에 틀린 문제를 문제 풀에서 다시 찾는다 (없어진 문제는 건너뛴다) */
export function missedQuestions(node: FocusNode, quizzes: readonly Quiz[], missedIds: readonly string[]): BattleQuestion[] {
  if (!missedIds.length) return [];
  const byId = new Map(nodeQuestions(node, quizzes, battleTalk(), true).map((question) => [question.id, question]));
  return missedIds.flatMap((id) => byId.get(id) ?? []).reverse();
}

const boardQuestions = (board: MapBoard, quizzes: readonly Quiz[], boss?: GameCharacter, recordStudy = false) =>
  nodeQuestions(board.node, quizzes, battleTalk(boss), Boolean(boss), recordStudy);

type QuizMap = ReadonlyMap<string, readonly Quiz[]>;

function bossQuestions(boards: readonly MapBoard[], quizMap: QuizMap, boss?: GameCharacter, recordStudy = false): BattleQuestion[] {
  const seen = new Set<string>();
  return boards.flatMap((board) => boardQuestions(board, quizMap.get(board.nodeId) ?? [], boss, recordStudy))
    .filter((q) => !seen.has(q.id) && seen.add(q.id));
}

const conceptCount = (questions: readonly BattleQuestion[]) => new Set(questions.map((q) => q.nodeId)).size;

export function resolveMobBattle(mob: WorldMob, board: MapBoard, quizzes: readonly Quiz[], recordStudy = false): BattleSessionConfig | null {
  const game = board.node.game;
  const questions = boardQuestions(board, quizzes, game, recordStudy);
  if (!questions.length) return null;
  return {
    battleKey: `mob:${mob.id}`,
    nodeBattleKey: `node:${board.nodeId}`,
    kind: 'sub-boss',
    title: mob.focusLabel,
    bossName: mob.name,
    bossSubtitle: game?.subtitle ?? board.unitLabel,
    avatarEmoji: mob.avatarEmoji,
    figureKey: mob.figureKey,
    themeColor: mob.themeColor,
    introLine: mob.encounterLine,
    defeatLine: mob.defeatLine,
    usesGameText: Boolean(game),
    loot: conceptLoot(board.node),
    questions,
    roundSize: game ? Math.min(3, questions.length) : questions.length,
  };
}

/** 소보스와 장 보스는 온 범위에서 개념마다 한 문제씩 뽑는다 */
export function resolveUnitBossBattle(boss: WorldUnitBoss, boards: readonly MapBoard[], quizMap: QuizMap, recordStudy = false): BattleSessionConfig | null {
  const { game } = boss;
  const questions = bossQuestions(boards.filter((board) => board.unitId === boss.unitId), quizMap, game, recordStudy);
  if (!questions.length) return null;
  return {
    battleKey: `unit:${boss.unitId}`,
    kind: 'sub-boss',
    title: boss.unitLabel,
    bossName: game.name,
    bossSubtitle: game.subtitle ?? boss.unitLabel,
    avatarEmoji: game.emoji,
    figureKey: boss.figureKey,
    themeColor: boss.themeColor,
    introLine: game.talk.intro,
    defeatLine: game.talk.defeat,
    usesGameText: true,
    loot: game.loot,
    unitSummary: game.summary,
    questions,
    roundSize: conceptCount(questions),
  };
}

export function resolveChapterBossBattle(chapterNumber: number, chapterTitle: string, boards: readonly MapBoard[], quizMap: QuizMap, game?: GameChapterText, recordStudy = false): BattleSessionConfig | null {
  const scope = game ? boards : boards.filter((b) => !b.node.out);
  const usesGameText = Boolean(game) || scope.some((board) => board.node.game?.ox.length);
  const questions = bossQuestions(scope, quizMap, game, recordStudy);
  if (!questions.length) return null;
  return {
    battleKey: `chapter:${chapterNumber}`,
    kind: 'chapter-boss',
    title: `${chapterNumber}장 · ${chapterTitle}`,
    bossName: game?.name ?? `${chapterNumber}장 종합 결전`,
    bossSubtitle: game?.subtitle ?? `${chapterTitle} 전 범위 점검`,
    avatarEmoji: game?.emoji ?? '👑',
    figureKey: game ? gameFigureKey(chapterNumber, 'boss') : undefined,
    themeColor: 'var(--color-star)',
    introLine: game?.talk.intro ?? `${chapterNumber}장 전체 개념을 OX로 한 번에 겨뤄 보자!`,
    defeatLine: game?.talk.defeat ?? `${chapterNumber}장 ‘${chapterTitle}’ 핵심을 전부 꿰뚫었네!`,
    usesGameText,
    loot: game?.loot,
    nextChapter: game?.next,
    questions,
    roundSize: game ? conceptCount(questions) : questions.length,
  };
}

/** 복습 원정에 나올 수 있는 개념 하나 — 어느 장이든 게시판과 그 OX 묶음 */
export interface ReviewConcept {
  node: FocusNode;
  quizzes: readonly Quiz[];
  chapterNumber: number;
}

/** 복습 상대: 잊힘을 맡은 안개. 장마다 다른 몹 대신 늘 같은 상대라 '무슨 개념 차례인지'를 말투로 알 수 없다 */
const REVIEW_TALK: BossTalk = {
  tauntOnWrong: '거봐, 벌써 흐려졌잖아. 해설 읽고 다시 붙잡아.',
  hintOnCenter: '처음 배울 때 무엇과 무엇을 구분했는지 떠올려 봐.',
  panicOnHit: '앗, 이건 안 잊었네.',
};

/**
 * 복습 원정 — 고른 개념마다 한 문제씩, 순서를 섞어 묻는다 (장·단원 순서대로가 아니라서 개념을 스스로 구분해야 한다).
 * scopeKey는 출제 이력 키(장 번호 또는 all).
 */
export function resolveReviewBattle(scopeKey: string, title: string, concepts: readonly ReviewConcept[], recordStudy = false): BattleSessionConfig | null {
  const seen = new Set<string>();
  const questions = concepts.flatMap((concept) => nodeQuestions(concept.node, concept.quizzes, REVIEW_TALK, true, recordStudy))
    .filter((q) => !seen.has(q.id) && seen.add(q.id));
  if (!questions.length) return null;
  return {
    battleKey: `review:${scopeKey}`,
    kind: 'review',
    title,
    bossName: '가물가물',
    bossSubtitle: '기억을 흐리는 안개',
    avatarEmoji: '🌫️',
    themeColor: '#94a3b8',
    introLine: '전에 배운 거, 슬슬 가물가물하지? 얼마나 남았나 보자.',
    defeatLine: '아직 또렷하네. 흐려질 때쯤 다시 올게.',
    usesGameText: true,
    questions,
    roundSize: conceptCount(questions),
  };
}

/**
 * 전투에 나오는 개념들의 오답 노트 문제를 먼저 묻게 표시한다 (오답 노트가 없으면 그대로).
 * 개념마다 뒤에 적힌 문제부터 묻는다: 방금 본 문제(맞혀도 노트에 남는다)를 앞에, 지금 맞히면 뗄 수 있는 문제를 뒤에 둔다.
 */
export function withMissedFirst(config: BattleSessionConfig, book: MemoryBook, now: number = Date.now()): BattleSessionConfig {
  const nodeIds = new Set(config.questions.map((question) => question.nodeId));
  const preferQuestionIds = [...nodeIds].flatMap((nodeId) => {
    const memory = book[nodeId];
    if (!memory) return [];
    const rested = (id: string) => missedRested(memory, id, now);
    return [...memory.missed.filter((id) => !rested(id)), ...memory.missed.filter(rested)];
  });
  return preferQuestionIds.length ? { ...config, preferQuestionIds } : config;
}
