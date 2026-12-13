/** 탑뷰 탐험 맵 · 길목 몹 OX 전투 공통 타입 */
import type { GameLoot } from '../../../../core/workflow/game';
import type { Quiz } from '../../../../types/schema';

export interface BossTalk {
  /** 오답 시 보스/몹의 짧은 반말 반응 대사 */
  tauntOnWrong: string;
  /** 가운데(힌트/방어) 선택 시 보스/몹의 짧은 반말 힌트 대사 */
  hintOnCenter: string;
  /** 정답 적중 시 보스/몹의 짧은 반말 당황 대사 */
  panicOnHit: string;
}

export interface BattleQuestion {
  id: string;
  nodeId: string;
  /** 같은 개념을 다시 물을 때 묶는 키 (없으면 nodeId로 묶는다) */
  conceptKey?: string;
  /** 게시판 제목 — 답한 뒤와 결과 화면에서 어느 개념인지 알려 준다 */
  conceptTitle?: string;
  attackType: 'normal';
  /** 문제 (한 줄 마크다운 — 굵게 · 수식을 그린다) */
  prompt: string;
  answer: boolean;
  /** 정답 선지의 풀이 (한 줄 마크다운) */
  explanation: string;
  bossTalk: BossTalk;
  /** 문제집에서 가져온 OX만 학습 기록에 쓴다 */
  studyQuiz?: Pick<Quiz, 'id' | 'subjectId' | 'contentHash'>;
}

/** OX 확신도 5구간: -2(확실 X), -1(애매 X), 0(가운데·힌트/방어), +1(애매 O), +2(확실 O) */
export type ConfidenceZone = -2 | -1 | 0 | 1 | 2;

export interface BattleSessionConfig {
  battleKey: string;
  /** 길목 몹을 이기면 함께 깨는 개념 키 (node:<개념 블록 id>) */
  nodeBattleKey?: string;
  /** review = 복습 원정. 여러 장의 개념을 섞어 묻고, 이겨도 깬 기록(진행)에는 남기지 않는다 */
  kind: 'sub-boss' | 'chapter-boss' | 'review';
  title: string;
  bossName: string;
  bossSubtitle: string;
  avatarEmoji: string;
  figureKey?: string;
  themeColor: string;
  introLine: string;
  defeatLine: string;
  usesGameText?: boolean;
  loot?: GameLoot;
  unitSummary?: string[];
  nextChapter?: string;
  /** 후보 문제 전체 풀 — 매 라운드/재도전마다 이 풀에서 셔플·순환 추출 */
  questions: BattleQuestion[];
  /** 한 라운드에 출제할 문항 수 (미지정 시 풀 크기에 맞춰 자동 결정) */
  roundSize?: number;
  /** 오답 노트에 있는 문제 id. 그 개념 차례가 오면 이 문제부터 묻는다. 한 개념에 여럿이면 뒤에 적힌 것이 먼저다 */
  preferQuestionIds?: readonly string[];
}
