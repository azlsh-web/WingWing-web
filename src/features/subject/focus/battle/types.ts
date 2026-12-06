/** 치탁 메이플 2D XY 탐험 맵 & 고속 OX 보스전 + 전리품 도감 공통 타입 */

export interface BossTalk {
  tauntOnWrong: string;
  hintOnCenter: string;
  panicOnHit: string;
}

export interface BossLoot {
  id: string;
  name: string;
  emoji: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  /** 인벤토리 도감에 표시되는 1줄 핵심 암기 요약 */
  summary: string;
}

export interface BattleQuestion {
  id: string;
  nodeId: string;
  /** 대응하는 세부 개념 키(a01, b02 등) — 전 개념 누락 검증용 */
  conceptKey?: string;
  attackType: 'normal';
  prompt: string;
  answer: boolean;
  explanation: string;
  bossTalk: BossTalk;
}

export interface NodeBossMeta {
  nodeId: string;
  name: string;
  subtitle: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor?: string;
  introLine: string;
  defeatLine: string;
  loot: BossLoot;
}

export interface ChapterBossMeta {
  chapterId: string;
  name: string;
  subtitle: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor?: string;
  introLine: string;
  defeatLine: string;
  loot: BossLoot;
  questions: BattleQuestion[];
}

export interface ChapterBattlePack {
  chapterId: string;
  nodeBosses: Record<string, NodeBossMeta>;
  nodeQuestions: Record<string, BattleQuestion[]>;
  chapterBoss: ChapterBossMeta;
}

/** OX 확신도 5구간: -2(확실 X), -1(애매 X), 0(가운데·모르겠음/회피), +1(애매 O), +2(확실 O) */
export type ConfidenceZone = -2 | -1 | 0 | 1 | 2;

export interface BattleSessionConfig {
  battleKey: string;
  kind: 'sub-boss' | 'chapter-boss';
  title: string;
  bossName: string;
  bossSubtitle: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor: string;
  introLine: string;
  defeatLine: string;
  loot: BossLoot;
  questions: BattleQuestion[];
}
