/** 과목 OX 문제 → 전투 설정: 길목 몹(개념 하나) · 장 보스(장 전체) */
import type { Quiz } from '../../../../types/schema';
import type { MapBoard, WorldMob } from './mapLayout';
import { plainText } from './mapLayout';
import type { BattleQuestion, BattleSessionConfig } from './types';

/** OX 문제 하나 → 전투 문항. 선지 0 = O. 해설은 정답 선지의 풀이 */
export function quizToOxQuestion(quiz: Quiz, nodeId: string): BattleQuestion | null {
  if (quiz.format !== 'ox' || quiz.answerIndex === null || !quiz.question.trim()) return null;
  const right = quiz.choices[quiz.answerIndex]?.explanation?.trim();
  return {
    id: quiz.id,
    nodeId,
    attackType: 'normal',
    prompt: plainText(quiz.question),
    answer: quiz.answerIndex === 0,
    explanation: plainText(right || quiz.explanation || '개념 글을 다시 읽어 보자.'),
    bossTalk: {
      tauntOnWrong: '틀렸어! 핵심 기준을 다시 짚어 봐.',
      hintOnCenter: '주어랑 범위가 맞는지 차분히 따져 봐.',
      panicOnHit: '정확해! 제대로 알고 있네.',
    },
  };
}

const toQuestions = (quizzes: readonly Quiz[], nodeOf: (q: Quiz) => string) =>
  quizzes.map((q) => quizToOxQuestion(q, nodeOf(q))).filter((q): q is BattleQuestion => q !== null);

/** 길목 몹: 그 개념의 OX 전부. 이기면 몹과 개념(node:<id>)을 함께 깬다 */
export function resolveMobBattle(mob: WorldMob, board: MapBoard, quizzes: readonly Quiz[]): BattleSessionConfig | null {
  const questions = toQuestions(quizzes, () => board.nodeId);
  if (!questions.length) return null;
  return {
    battleKey: `mob:${mob.id}`,
    nodeBattleKey: `node:${board.nodeId}`,
    kind: 'sub-boss',
    title: mob.focusLabel,
    bossName: mob.name,
    bossSubtitle: board.unitLabel,
    avatarEmoji: mob.avatarEmoji,
    themeColor: mob.themeColor,
    introLine: mob.encounterLine,
    defeatLine: mob.defeatLine,
    questions,
    roundSize: questions.length,
  };
}

/** 장 보스: 장 전체 OX (시험 제외 개념은 뺀다). 문항마다 게시판 id를 달아 개념이 골고루 나오게 한다 */
export function resolveChapterBossBattle(chapterNumber: number, chapterTitle: string, boards: readonly MapBoard[], quizMap: ReadonlyMap<string, readonly Quiz[]>): BattleSessionConfig | null {
  const seen = new Set<string>();
  const questions = boards.filter((b) => !b.node.out).flatMap((b) => toQuestions((quizMap.get(b.nodeId) ?? []).filter((q) => !seen.has(q.id) && seen.add(q.id)), () => b.nodeId));
  if (!questions.length) return null;
  return {
    battleKey: `chapter:${chapterNumber}`,
    kind: 'chapter-boss',
    title: `${chapterNumber}장 · ${chapterTitle}`,
    bossName: `${chapterNumber}장 종합 결전`,
    bossSubtitle: `${chapterTitle} 전 범위 점검`,
    avatarEmoji: '👑',
    themeColor: '#facc15',
    introLine: `${chapterNumber}장 전체 개념을 OX로 한 번에 겨뤄 보자!`,
    defeatLine: `${chapterNumber}장 ‘${chapterTitle}’ 핵심을 전부 꿰뚫었네!`,
    questions,
    roundSize: questions.length,
  };
}
