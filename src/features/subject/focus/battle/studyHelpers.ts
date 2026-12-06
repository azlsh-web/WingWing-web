/**
 * 3단계 학습 흐름(가이드 → 나무 게시판 상세공부 → 몹 리마인드·OX)용 순수 해설·리마인드 생성기.
 * - 개념 공간의 스텝 대사가 1줄로 너무 짧아 이해하기 어렵지 않도록,
 *   원본 stepTalks에 현재 스텝의 세부 핵심(items.sub) · 시험 함정(traps) · 큰 그림 연결(macroRole/next)을
 *   자연스러운 한국어 구어체로 엮어 충분한 설명을 만든다.
 * - 광장을 돌아다니는 개념 몹은 "게시판 보고 와" 대신 해당 개념의 핵심 포인트와 함정을 직접 리마인드한다.
 */
import type { MapBoard } from './mapLayout';
import type { NodeBossMeta } from './types';

function cleanText(text: string): string {
  return text
    .replace(/\\([\\`*_~|<>[\]$=#])/g, '$1')
    .replace(/==/g, '')
    .replace(/[*`]/g, '')
    .trim();
}

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

export interface DetailedStepExplanation {
  stepBadge: string;
  isTrapStep: boolean;
  /** 마크다운 강조(**핵심어**)가 포함될 수 있는 도입 대사 */
  lead: string;
  /** 현재 스텝의 세부 내용과 앞뒤 맥락을 풀어 쓴 이해용 본문 */
  detail: string;
  /** 한눈에 짚어 보는 세부 포인트 */
  points: string[];
  /** 다음 개념으로 이어지는 브릿지 (마지막 스텝) */
  bridge?: string;
}

export function buildDetailedStepExplanation(
  board: MapBoard,
  stepIdx: number,
  totalSteps: number,
): DetailedStepExplanation {
  const node = board.node;
  const items = node.items ?? [];
  const traps = node.traps ?? [];
  const rawTalk = (node.stepTalks ?? [])[stepIdx]?.trim();
  const cleanTitle = cleanText(node.title);
  const isTrapStep = stepIdx >= items.length && traps.length > 0;
  const isLastStep = stepIdx >= totalSteps - 1;
  const bridge = isLastStep && node.next ? cleanText(node.next) : undefined;

  if (isTrapStep) {
    const cleanTraps = traps.map(cleanText).filter(Boolean);
    const lead =
      rawTalk ||
      `**‘${cleanTitle}’**에서 시험 선지가 가장 자주 말을 바꿔 출제하는 핵심 함정을 짚고 넘어갈게요.`;
    const detail =
      cleanTraps.length > 0
        ? `이 개념을 공부할 때 놓치기 쉬운 부분은 바로 「${cleanTraps[0]}」입니다.${
            cleanTraps.length > 1
              ? ` 함께 「${cleanTraps.slice(1).join(' / ')}」 부분도 경계를 분명히 구분해 두어야 합니다.`
              : ''
          } OX 대결이나 실제 시험에서 주어·범위·인과 방향이 뒤바뀌어 나오는지 끝까지 확인해 보세요.`
        : `‘${cleanTitle}’의 핵심 기준과 예외 사례를 혼동하지 않도록 정리해 두세요.`;
    return {
      stepBadge: '시험 함정 짚기',
      isTrapStep: true,
      lead,
      detail,
      points: cleanTraps,
      bridge,
    };
  }

  const item = items[stepIdx];
  const itemLabel = item ? cleanText(item.text) : cleanTitle;
  const subPoints = (item?.sub ?? []).map(cleanText).filter(Boolean);
  const badgePrefix = CIRCLED[stepIdx] ?? `${stepIdx + 1}.`;

  const lead =
    rawTalk ||
    `**${itemLabel}** — ‘${cleanTitle}’에서 꼭 짚고 가야 하는 핵심 단계예요.`;

  const detailParts: string[] = [];
  if (stepIdx === 0 && board.macroRole) {
    detailParts.push(`큰 그림에서 이 개념은 ‘${cleanText(board.macroRole)}’ 역할을 맡습니다.`);
  }
  if (subPoints.length === 1) {
    detailParts.push(`여기서 핵심으로 기억할 내용은 ‘${subPoints[0]}’입니다.`);
  } else if (subPoints.length >= 2) {
    detailParts.push(
      `이 단계에서는 ${subPoints.map((p) => `‘${p}’`).join(' · ')} 내용을 하나의 흐름으로 묶어 이해해야 합니다.`,
    );
  } else if (node.summary) {
    detailParts.push(cleanText(node.summary));
  }

  // 표/비교 구조가 있으면 보는 관점을 덧붙여 이해도 보강
  if (node.layout === 'compare' && stepIdx === 0) {
    detailParts.push('위 비교표에서 기준축을 따라 항목끼리 무엇이 같고 무엇이 다른지 대조하며 읽어 보세요.');
  } else if (node.layout === 'matrix' && stepIdx === 0) {
    detailParts.push('위 매트릭스 표의 가로·세로 조건이 교차하는 칸에 어떤 결과가 들어가는지 확인해 보세요.');
  } else if (isLastStep && traps.length === 0 && node.next) {
    detailParts.push(`여기까지 이해했다면 다음 개념(${cleanText(node.next)})으로 자연스럽게 이어집니다.`);
  }

  return {
    stepBadge: `${badgePrefix} ${itemLabel}`,
    isTrapStep: false,
    lead,
    detail: detailParts.join(' '),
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

/** 슈퍼마리오 63 스타일 나무 게시판 모달(Z / Space)에 보여 줄 요약 정보 */
export function buildSignSummary(board: MapBoard): SignModalSummary {
  const node = board.node;
  const title = cleanText(node.title);
  const topics = (node.items ?? []).map((it) => cleanText(it.text)).filter(Boolean);
  const firstTalk = node.stepTalks?.[0] ? cleanText(node.stepTalks[0]) : '';
  const overview = node.summary ? cleanText(node.summary) : firstTalk || cleanText(board.macroRole);
  const trapHint = node.traps?.[0] ? cleanText(node.traps[0]) : undefined;
  return {
    title,
    regionTitle: board.regionTitle,
    macroRole: cleanText(board.macroRole),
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

/** 돌아다니는 개념 몹이 해당 개념의 핵심을 직접 리마인드해 주는 대사 생성 ("게시판 보고 와" 배제) */
export function buildMobReminder(
  board: MapBoard,
  meta: NodeBossMeta | undefined,
  cleared: boolean,
): MobReminderSpeech {
  const cleanTitle = cleanText(board.node.title);
  const lootSummary = meta?.loot.summary ? cleanText(meta.loot.summary) : '';
  const items = board.node.items ?? [];

  const reminders: string[] = [];
  if (lootSummary) {
    reminders.push(lootSummary);
  }
  for (const it of items) {
    if (reminders.length >= 2) break;
    const head = cleanText(it.text);
    const sub = it.sub?.[0] ? cleanText(it.sub[0]) : '';
    const line = sub ? `${head}: ${sub}` : head;
    if (line && !reminders.some((r) => r.includes(head))) {
      reminders.push(line);
    }
  }
  if (reminders.length === 0) {
    reminders.push(cleanText(board.macroRole));
  }

  const trapTip = board.node.traps?.[0] ? cleanText(board.node.traps[0]) : undefined;

  return {
    headline: `잠깐! ‘${cleanTitle}’ 핵심만 짚고 가자!`,
    reminders,
    trapTip,
    inviteLine: cleared
      ? '이미 전리품을 챙겼구나! 방금 리마인드한 핵심을 OX 대결로 한 번 더 완벽히 다져 볼래?'
      : '방금 리마인드한 포인트가 머리에 딱 떠올랐다면, OX 대결로 나를 꺾고 전리품을 가져가 봐!',
  };
}
