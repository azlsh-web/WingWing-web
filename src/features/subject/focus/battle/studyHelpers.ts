/**
 * 비주얼 노벨 개념box 학습 및 길목 몹 인카운터용 순수 텍스트 생성기.
 * - 개념 설명(body)은 중복 보일러플레이트를 모두 걷어 내고 '~하다' 체 평서문으로 깔끔하게 통일한다.
 * - 안내원 브릿지(bridge)와 몹 인카운터 대사는 자연스러운 반말로 통일한다.
 */
import type { MapBoard, WorldMob } from './mapLayout';
import type { NodeBossMeta } from './types';

function cleanText(text: string): string {
  return text
    .replace(/\\([\\`*_~|<>[\]$=#])/g, '$1')
    .replace(/==/g, '')
    .replace(/[*`]/g, '')
    .replace(/빠바박/g, '바로')
    .trim();
}

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

export interface ConceptStepMeta {
  label: string;
  isTrap: boolean;
}

/** 개념 보기 하단 스테퍼의 접근성 이름표·함정 여부 계산 */
export function getConceptStepMetas(board: MapBoard, totalSteps: number): ConceptStepMeta[] {
  const items = board.node.items ?? [];
  const hasTrap = (board.node.traps?.length ?? 0) > 0;
  return Array.from({ length: totalSteps }, (_, idx) => {
    if (idx >= items.length && hasTrap) {
      return { label: '시험 함정', isTrap: true };
    }
    const raw = items[idx]?.text;
    return { label: raw ? cleanText(raw) : `${idx + 1}단계`, isTrap: false };
  });
}

export interface DetailedStepExplanation {
  stepBadge: string;
  isTrapStep: boolean;
  /** '~하다' 체로 통일된 간결한 단계별 개념 설명 (마크다운 **강조** 지원) */
  lead: string;
  /** 필요 시 보조 설명(중복 방지를 위해 기본은 비워 둠) */
  detail: string;
  /** 세부 포인트 목록 */
  points: string[];
  /** 마지막 단계에서 안내원이 건네는 짧은 반말 브릿지 대사 */
  bridge?: string;
}

/** 비주얼 노벨 개념 공간의 단계별 설명 생성 ('~하다' 체 통일, 중복 설명 제거) */
export function buildDetailedStepExplanation(
  board: MapBoard,
  stepIdx: number,
  totalSteps: number,
  meta?: NodeBossMeta,
): DetailedStepExplanation {
  const node = board.node;
  const items = node.items ?? [];
  const traps = node.traps ?? [];
  const cleanTitle = cleanText(node.title);
  const isTrapStep = stepIdx >= items.length && traps.length > 0;
  const isLastStep = stepIdx >= totalSteps - 1;
  const bridge = isLastStep && node.next ? cleanText(node.next) : undefined;
  const authoredNote = meta?.stepNotes?.[stepIdx]?.trim();

  if (isTrapStep) {
    const cleanTraps = traps.map((t) => cleanText(t).replace(/^⚠\s*/, '')).filter(Boolean);
    const lead =
      authoredNote ||
      (cleanTraps.length > 0
        ? `시험에서는 **${cleanTraps[0]}** 부분을 뒤바꾸어 출제하는 경우가 많으므로 경계를 정확히 구분해야 한다.`
        : `‘${cleanTitle}’의 핵심 기준과 예외 사례를 혼동하지 않도록 정확히 구분해야 한다.`);
    return {
      stepBadge: '시험 함정',
      isTrapStep: true,
      lead,
      detail: '',
      points: cleanTraps,
      bridge,
    };
  }

  const item = items[stepIdx];
  const itemLabel = item ? cleanText(item.text) : cleanTitle;
  const subPoints = (item?.sub ?? []).map(cleanText).filter(Boolean);
  const badgePrefix = CIRCLED[stepIdx] ?? `${stepIdx + 1}.`;

  let lead = authoredNote ?? '';
  if (!lead) {
    if (subPoints.length > 0) {
      lead = `**${itemLabel}** 단계에서는 ${subPoints.join(', ')} 내용을 중심으로 핵심 관계를 파악한다.`;
    } else if (node.summary) {
      const s = cleanText(node.summary);
      lead = /다[.!?]?$/.test(s) ? s : `${s} 내용을 정리한다.`;
    } else {
      lead = `**${itemLabel}** 항목이 ‘${cleanTitle}’에서 맡는 핵심 원리를 정리한다.`;
    }
  }

  return {
    stepBadge: `${badgePrefix} ${itemLabel}`,
    isTrapStep: false,
    lead,
    detail: '',
    points: subPoints,
    bridge,
  };
}

export interface SignModalSummary {
  title: string;
  regionTitle: string;
  macroRole: string;
  overview: string;
  topics: string[];
  trapHint?: string;
}

/** 게시판 호환 요약 헬퍼 */
export function buildSignSummary(board: MapBoard, meta?: NodeBossMeta): SignModalSummary {
  const node = board.node;
  const title = cleanText(node.title);
  const topics = (node.items ?? []).map((it) => cleanText(it.text)).filter(Boolean);
  const overview = meta?.loot.summary ? cleanText(meta.loot.summary) : cleanText(board.macroRole);
  const trapHint = node.traps?.[0] ? cleanText(node.traps[0]).replace(/^⚠\s*/, '') : undefined;
  return {
    title,
    regionTitle: board.regionTitle,
    macroRole: overview,
    overview,
    topics,
    trapHint,
  };
}

export interface MobReminderSpeech {
  headline: string;
  reminders: string[];
  trapTip?: string;
  inviteLine: string;
}

/** 길목 몹 인카운터용 간결한 반말 대사 생성 */
export function buildMobReminder(
  board: MapBoard,
  meta: NodeBossMeta | undefined,
  cleared: boolean,
  mob?: WorldMob,
): MobReminderSpeech {
  const cleanTitle = cleanText(board.node.title);
  const focus = mob?.focusLabel ? cleanText(mob.focusLabel) : cleanTitle;
  const headline =
    mob?.encounterLine ||
    meta?.introLine ||
    `잠깐! ‘${focus}’ 제대로 아는지 OX로 붙어 보자!`;

  return {
    headline,
    reminders: [],
    inviteLine: cleared
      ? '이미 이겼지만 다른 문제로 한 번 더 붙어 볼래?'
      : '준비됐으면 바로 OX 대결 시작하자!',
  };
}
