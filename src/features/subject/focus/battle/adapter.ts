/** 챕터 배틀 팩 우선 조회 + 길목 개별 몹 · 노드 전체 · 챕터 종합 OX 어댑터 */
import type { Quiz } from '../../../../types/schema';
import type { FocusNode } from '../types';
import { CHAPTER_BATTLE_PACKS } from './data';
import type { BattleQuestion, BattleSessionConfig, NodeMobSpec } from './types';

function cleanMarkdown(text: string): string {
  return text.replace(/\\([\\`*_~|<>[\]$=#])/g, '$1').replace(/[*=`]/g, '').trim();
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

export function quizToOxQuestion(quiz: Quiz, nodeId: string, fallbackTrap?: string): BattleQuestion | null {
  const raw = quiz as unknown as Record<string, unknown>;
  const prompt = asString(raw.stem) || asString(raw.prompt) || asString(raw.question) || asString(raw.body);
  if (!prompt) return null;

  const explanation =
    asString(raw.explanation) ||
    asString(raw.commentary) ||
    asString(raw.answerText) ||
    fallbackTrap ||
    '해당 개념의 핵심 기준을 다시 확인한다.';
  const choicesRaw = Array.isArray(raw.choices) ? raw.choices : Array.isArray(raw.options) ? raw.options : [];
  const kind = asString(raw.format) || asString(raw.kind) || asString(raw.type);
  const isOx = kind.toLowerCase() === 'ox' || choicesRaw.length === 0 || choicesRaw.length === 2;
  if (!isOx) return null;

  const ansRaw = raw.answer ?? raw.correctIndex ?? raw.answerIndex ?? raw.correct;
  let answer = true;
  if (typeof ansRaw === 'boolean') answer = ansRaw;
  else if (typeof ansRaw === 'number') answer = ansRaw === 0;
  else if (typeof ansRaw === 'string') answer = /^(o|true|0|참|맞)/i.test(ansRaw.trim());

  return {
    id: `fallback-ox-${String(raw.id ?? Math.random())}`,
    nodeId,
    attackType: 'normal',
    prompt,
    answer,
    explanation,
    bossTalk: {
      tauntOnWrong: '틀렸어! 핵심 기준을 다시 짚어 봐.',
      hintOnCenter: fallbackTrap ? `힌트 줄게. ${fallbackTrap}` : '주어랑 범위가 맞는지 차분히 따져 봐.',
      panicOnHit: '정확해! 제대로 알고 있네.',
    },
  };
}

/** 문제 풀 안에 포함된 고유 개념(conceptKey 기준, 없으면 문항 단위) 개수를 센다 */
export function countDistinctConcepts(questions: readonly BattleQuestion[]): number {
  const keys = new Set<string>();
  for (const q of questions) {
    keys.add(q.conceptKey ? `${q.nodeId}:${q.conceptKey}` : q.id);
  }
  return keys.size;
}

/** buildChapterUnit이 붙이는 `${unitId}:` 접두사를 벗겨 챕터 원본 노드 ID를 꺼낸다 */
export function canonicalNodeId(id: string): string {
  const idx = id.lastIndexOf(':');
  return idx >= 0 ? id.slice(idx + 1) : id;
}

/** 개념 전체 OX 대결 설정 조회 (노드 안의 모든 세부 개념을 빠짐없이 복습하도록 문제 수 결정) */
export function resolveNodeBattle(
  node: FocusNode,
  chapterNumber: number | undefined,
  fallbackQuizzes: readonly Quiz[],
): BattleSessionConfig | null {
  const cid = canonicalNodeId(node.id);
  const pack = chapterNumber !== undefined ? CHAPTER_BATTLE_PACKS[String(chapterNumber)] : undefined;
  const customQuestions = pack?.nodeQuestions[cid] ?? pack?.nodeQuestions[node.id];
  const customBoss = pack?.nodeBosses[cid] ?? pack?.nodeBosses[node.id];

  const cleanTitle = cleanMarkdown(node.title);
  const trapText = node.traps?.[0] ? cleanMarkdown(node.traps[0]) : undefined;

  const questions: BattleQuestion[] = customQuestions?.length
    ? customQuestions
    : fallbackQuizzes.map((q) => quizToOxQuestion(q, cid, trapText)).filter((q): q is BattleQuestion => q !== null);

  if (!questions.length) return null;

  // 노드의 모든 세부 개념(conceptKey)과 세부 몹 주제를 빠짐없이 복습할 수 있는 문제 수로 맞춘다
  const distinctConcepts = countDistinctConcepts(questions);
  const mobCount = customBoss?.mobs?.length ?? 0;
  const roundSize = Math.min(questions.length, Math.max(Math.min(2, questions.length), distinctConcepts, mobCount));

  return {
    battleKey: `node:${cid}`,
    nodeBattleKey: `node:${cid}`,
    kind: 'sub-boss',
    title: cleanTitle,
    bossName: customBoss?.name ?? cleanTitle,
    bossSubtitle: customBoss?.subtitle ?? cleanTitle,
    avatarEmoji: customBoss?.avatarEmoji ?? '👾',
    avatarUrl: customBoss?.avatarUrl,
    themeColor: customBoss?.themeColor ?? '#60a5fa',
    introLine: customBoss?.introLine ?? `‘${cleanTitle}’ 제대로 아는지 OX로 붙어 보자!`,
    defeatLine: customBoss?.defeatLine ?? `‘${cleanTitle}’ 핵심은 확실히 잡았네!`,
    loot: customBoss?.loot ?? {
      id: `loot-${cid}`,
      name: `${cleanTitle}의 증표`,
      emoji: '🏅',
      rarity: 'common',
      summary: trapText || `${cleanTitle}의 핵심 원리를 정리한 증표이다.`,
    },
    questions,
    roundSize,
  };
}

/** 길목의 개별 개념 몹 전용 OX 대결 설정 조회 (담당 conceptKeys 문제 풀 우선 + 4문항 순환) */
export function resolveMobBattle(
  mob: NodeMobSpec,
  node: FocusNode,
  chapterNumber: number | undefined,
  fallbackQuizzes: readonly Quiz[],
): BattleSessionConfig | null {
  const base = resolveNodeBattle(node, chapterNumber, fallbackQuizzes);
  if (!base) return null;

  const cid = canonicalNodeId(node.id);
  const keySet = new Set(mob.conceptKeys);
  const focused = keySet.size > 0
    ? base.questions.filter((q) => q.conceptKey !== undefined && keySet.has(q.conceptKey))
    : base.questions;

  // 담당 세부 개념에 4문항 이상(O/X 모두)이 있으면 그 풀을 쓰고, 부족하면 같은 노드의 문항으로 보강한다
  const hasBothPolarities = focused.some((q) => q.answer) && focused.some((q) => !q.answer);
  const pool = focused.length >= 4 && hasBothPolarities ? focused : base.questions;

  // 담당 세부 개념이 모두 포함되도록 문제 수를 맞춘다 (단일 개념 몹은 최소 2칸으로 복습 + 재출제 여유 확보)
  const distinctConcepts = countDistinctConcepts(pool);
  const roundSize = Math.min(pool.length, Math.max(Math.min(2, pool.length), distinctConcepts));

  return {
    ...base,
    battleKey: `mob:${mob.id}`,
    nodeBattleKey: `node:${cid}`,
    title: `${base.title} · ${mob.focusLabel}`,
    bossName: mob.name,
    bossSubtitle: mob.focusLabel,
    avatarEmoji: mob.avatarEmoji,
    avatarUrl: mob.avatarUrl,
    themeColor: mob.themeColor ?? base.themeColor,
    introLine: mob.encounterLine,
    defeatLine: mob.defeatLine,
    questions: pool,
    roundSize,
  };
}

function formatChapterTitle(chapterNumber: number, chapterTitle: string): string {
  const clean = chapterTitle.trim();
  const prefix = `${chapterNumber}장`;
  if (clean.startsWith(prefix)) return clean;
  return `${prefix} · ${clean}`;
}

export function resolveChapterBossBattle(
  chapterNumber: number,
  chapterTitle: string,
  fallbackQuizzes: readonly Quiz[],
): BattleSessionConfig | null {
  const formattedTitle = formatChapterTitle(chapterNumber, chapterTitle);
  const pack = CHAPTER_BATTLE_PACKS[String(chapterNumber)];
  if (pack?.chapterBoss && pack.chapterBoss.questions.length > 0) {
    const boss = pack.chapterBoss;
    return {
      battleKey: `chapter:${chapterNumber}`,
      kind: 'chapter-boss',
      title: formattedTitle,
      bossName: boss.name,
      bossSubtitle: boss.subtitle,
      avatarEmoji: boss.avatarEmoji,
      avatarUrl: boss.avatarUrl,
      themeColor: boss.themeColor ?? '#facc15',
      introLine: boss.introLine,
      defeatLine: boss.defeatLine,
      loot: boss.loot,
      questions: boss.questions,
      // 챕터 종합 결전은 해당 장의 전 범위 개념을 모두 복습하도록 전체 문항을 출제한다
      roundSize: boss.questions.length,
    };
  }

  const ox = fallbackQuizzes
    .map((q) => quizToOxQuestion(q, `chapter:${chapterNumber}`))
    .filter((q): q is BattleQuestion => q !== null);
  if (!ox.length) return null;

  return {
    battleKey: `chapter:${chapterNumber}`,
    kind: 'chapter-boss',
    title: formattedTitle,
    bossName: `${chapterNumber}장 종합 결전`,
    bossSubtitle: `${chapterTitle} 전 범위 점검`,
    avatarEmoji: '👑',
    themeColor: '#facc15',
    introLine: `${chapterNumber}장 전체 개념을 OX로 한 번에 겨뤄 보자!`,
    defeatLine: `${chapterNumber}장 ‘${chapterTitle}’ 핵심을 전부 꿰뚫었네!`,
    loot: {
      id: `loot-chapter-${chapterNumber}`,
      name: `${chapterNumber}장 정복 왕관`,
      emoji: '👑',
      rarity: 'legendary',
      summary: `${chapterNumber}장 ‘${chapterTitle}’의 핵심 개념을 모두 통과하여 얻은 증표이다.`,
    },
    questions: ox,
    roundSize: ox.length,
  };
}
