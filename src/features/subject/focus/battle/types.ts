/** 탑뷰 탐험 맵 & 길목 몹 OX 전투 + 전리품 도감 공통 타입 */

export interface BossTalk {
  /** 오답 시 보스/몹의 짧은 반말 반응 대사 */
  tauntOnWrong: string;
  /** 가운데(힌트/방어) 선택 시 보스/몹의 짧은 반말 힌트 대사 */
  hintOnCenter: string;
  /** 정답 적중 시 보스/몹의 짧은 반말 당황 대사 */
  panicOnHit: string;
}

export interface BossLoot {
  id: string;
  name: string;
  emoji: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  /** 인벤토리 도감 및 승리 화면에 표시되는 완성형(~하다 체) 핵심 개념 설명 */
  summary: string;
}

export interface BattleQuestion {
  id: string;
  nodeId: string;
  /** 대응하는 세부 개념 키(a01, b02 등) — 전 개념 누락 검증 및 몹별 출제용 */
  conceptKey?: string;
  attackType: 'normal';
  prompt: string;
  answer: boolean;
  /** ~하다 체로 통일된 개념 해설 */
  explanation: string;
  bossTalk: BossTalk;
}

/** 길목에 배치되는 개별 개념 몹 정의 (한 개념에 세부 주제에 맞게 1~4마리+) */
export interface NodeMobSpec {
  /** 고유 몹 ID (예: '7-early-evidence:0') */
  id: string;
  name: string;
  /** 이 몹이 맡은 세부 주제 이름 (예: '생물지리학', '흔적기관', '격변설') */
  focusLabel: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor?: string;
  /** 이 몹이 우선 출제할 세부 개념 키 목록 (비어 있으면 노드 전체) */
  conceptKeys: string[];
  /** 길목에서 말 걸었을 때 1줄 반말 대사 */
  encounterLine: string;
  /** 격파했을 때 1줄 반말 대사 */
  defeatLine: string;
}

export interface NodeBossMeta {
  nodeId: string;
  name: string;
  subtitle: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor?: string;
  /** 반말 시작 대사 */
  introLine: string;
  /** 반말 격파 대사 */
  defeatLine: string;
  loot: BossLoot;
  /** 비주얼 노벨 개념 공간의 단계별 ~하다 체 설명 (items 순서 + 마지막 함정 스텝) */
  stepNotes?: string[];
  /** 개념 길목에 등장하는 세부 개념별 몹 목록 */
  mobs?: NodeMobSpec[];
}

export interface ChapterBossMeta {
  chapterId: string;
  name: string;
  subtitle: string;
  avatarEmoji: string;
  avatarUrl?: string;
  themeColor?: string;
  /** 반말 시작 대사 */
  introLine: string;
  /** 반말 격파 대사 */
  defeatLine: string;
  loot: BossLoot;
  /** 종합 결전 문제 풀 (라운드마다 셔플·순환 출제) */
  questions: BattleQuestion[];
}

export interface ChapterBattlePack {
  chapterId: string;
  nodeBosses: Record<string, NodeBossMeta>;
  nodeQuestions: Record<string, BattleQuestion[]>;
  chapterBoss: ChapterBossMeta;
}

/** OX 확신도 5구간: -2(확실 X), -1(애매 X), 0(가운데·힌트/방어), +1(애매 O), +2(확실 O) */
export type ConfidenceZone = -2 | -1 | 0 | 1 | 2;

export interface BattleSessionConfig {
  battleKey: string;
  /** 길목 개별 몹 격파 시 함께 기록할 상위 노드 배틀 키 (전리품·도감 연동용) */
  nodeBattleKey?: string;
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
  /** 후보 문제 전체 풀 — 매 라운드/재도전마다 이 풀에서 셔플·순환 추출 */
  questions: BattleQuestion[];
  /** 한 라운드에 출제할 문항 수 (미지정 시 풀 크기에 맞춰 자동 결정) */
  roundSize?: number;
}
