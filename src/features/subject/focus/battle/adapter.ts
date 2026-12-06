/** 챕터 배틀 팩 우선 조회 + 미등록 챕터용 OX 폴백 어댑터 */
import type { Quiz } from '../../../../types/schema';
import type { FocusNode } from '../types';
import { CHAPTER_BATTLE_PACKS } from './data';
import type { BattleQuestion, BattleSessionConfig } from './types';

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

  const explanation = asString(raw.explanation) || asString(raw.commentary) || asString(raw.answerText) || fallbackTrap || '개념 게시판의 핵심 내용을 다시 확인해 봐!';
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
      tauntOnWrong: `다시 확인해 보세요. ${explanation}`,
      hintOnCenter: `핵심 단서를 확인해 보세요. ${fallbackTrap || explanation}`,
      panicOnHit: '정확해요!',
    },
  };
}

/** buildChapterUnit이 붙이는 `${unitId}:` 접두사를 벗겨 챕터 원본 노드 ID를 꺼낸다 */
export function canonicalNodeId(id: string): string {
  const idx = id.lastIndexOf(':');
  return idx >= 0 ? id.slice(idx + 1) : id;
}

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

  return {
    battleKey: `node:${cid}`,
    kind: 'sub-boss',
    title: cleanTitle,
    bossName: customBoss?.name ?? cleanTitle,
    bossSubtitle: customBoss?.subtitle ?? cleanTitle,
    avatarEmoji: customBoss?.avatarEmoji ?? '👾',
    avatarUrl: customBoss?.avatarUrl,
    themeColor: customBoss?.themeColor ?? '#60a5fa',
    introLine: customBoss?.introLine ?? `"${cleanTitle}" 핵심 개념을 OX로 확인해 보세요.`,
    defeatLine: customBoss?.defeatLine ?? `"${cleanTitle}" 핵심 OX를 모두 정리했어요.`,
    loot: customBoss?.loot ?? {
      id: `loot-${cid}`,
      name: `${cleanTitle}의 증표`,
      emoji: '🏅',
      rarity: 'common',
      summary: trapText || `${cleanTitle} 핵심 개념 완료`,
    },
    questions,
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
    };
  }

  const ox = fallbackQuizzes
    .map((q) => quizToOxQuestion(q, `chapter:${chapterNumber}`))
    .filter((q): q is BattleQuestion => q !== null)
    .slice(0, 10);
  if (!ox.length) return null;

  return {
    battleKey: `chapter:${chapterNumber}`,
    kind: 'chapter-boss',
    title: formattedTitle,
    bossName: `${chapterNumber}장 종합 결전`,
    bossSubtitle: `${chapterTitle} 전 범위 점검`,
    avatarEmoji: '👑',
    themeColor: '#facc15',
    introLine: `${chapterNumber}장 전체 핵심 개념을 OX로 종합 점검해 보세요.`,
    defeatLine: `${chapterNumber}장 '${chapterTitle}' 핵심 개념을 모두 정리했어요.`,
    loot: {
      id: `loot-chapter-${chapterNumber}`,
      name: `${chapterNumber}장 정복 왕관`,
      emoji: '👑',
      rarity: 'legendary',
      summary: `${chapterNumber}장 '${chapterTitle}' 전체 OX 정복 완료!`,
    },
    questions: ox,
  };
}
