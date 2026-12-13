/**
 * 오늘 마무리 — 오늘 한 일(하루 기록)과 지금의 기억 상태를 한데 모아 마무리 창에 보여 줄 값을 만든다.
 * 순수 함수만 둔다: 저장소를 읽지 않고, 지금 시각은 받아서 쓴다. 숫자는 모두 이미 있는 기록에서 나온다.
 */
import { dayKey, studyStreak, type DailyLog } from './dailyLog';
import { isDue } from './memory';
import type { ReviewEntry } from './review';

export interface WrapConcept {
  nodeId: string;
  title: string;
  chapterNumber: number;
  /** 기억 단계 (기록이 없으면 0) */
  box: number;
  misconception: boolean;
  /** 다음 복습 때 (기록이 없으면 undefined) */
  dueAt?: number;
}

export interface DayWrapSummary {
  /** 오늘 한 일이 하나라도 있는지 */
  active: boolean;
  /** 오늘 새로 만난 개념 (만난 순서) */
  met: WrapConcept[];
  /** 오늘 복습한 개념 (백지 복습 포함, 중복 없이, 새로 만난 개념은 빼고) */
  reviewed: WrapConcept[];
  notesCleared: number;
  /** 오늘 겨룬 개념 가운데 지금 흔들리는 것 (1단계이거나 착각 표시) — 내일 먼저 볼 것 */
  shaky: WrapConcept[];
  /** 내일(달력 기준 다음 날 끝까지) 복습할 때가 오는 개념 수: 전체 기록 기준 */
  dueTomorrow: number;
  /** 지금 이미 복습할 때가 된 개념 수 */
  dueNow: number;
  streak: number;
}

/** 흔들리는 개념은 이만큼만 보여 준다 */
const SHAKY_LIMIT = 5;

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

const conceptOf = (entry: ReviewEntry): WrapConcept => ({
  nodeId: entry.nodeId,
  title: entry.title,
  chapterNumber: entry.chapterNumber,
  box: entry.memory?.box ?? 0,
  misconception: entry.memory?.misconception ?? false,
  ...(entry.memory ? { dueAt: entry.memory.dueAt } : {}),
});

/** 다음다음 날 0시 (쓰는 사람 시간대) — 내일이 끝나는 때. 하루 길이가 다른 날(서머타임)이 끼어도 달력 날짜로 센다 */
function tomorrowEnd(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 2).getTime();
}

export function dayWrap(entries: readonly ReviewEntry[], log: DailyLog, now: number): DayWrapSummary {
  const byId = new Map<string, ReviewEntry>();
  for (const entry of entries) {
    if (!byId.has(entry.nodeId)) byId.set(entry.nodeId, entry);
  }
  const today = log[dayKey(now)];
  const metIds = new Set(today?.met ?? []);

  // 기록에는 있지만 지금 개념 풀에 없는 id는 건너뛴다
  const pick = (ids: readonly string[], skip: ReadonlySet<string>): WrapConcept[] => {
    const seen = new Set<string>();
    const list: WrapConcept[] = [];
    for (const id of ids) {
      if (seen.has(id) || skip.has(id)) continue;
      seen.add(id);
      const entry = byId.get(id);
      if (entry) list.push(conceptOf(entry));
    }
    return list;
  };
  const met = pick(today?.met ?? [], new Set());
  const reviewed = pick([...(today?.reviewed ?? []), ...(today?.recalled ?? [])], metIds);
  const notesCleared = count(today?.notesCleared);

  // 약한 것부터: 착각 → 낮은 단계. 같으면 오늘 겨룬 순서 그대로 (정렬은 순서를 지킨다)
  const shaky = [...met, ...reviewed]
    .filter((concept) => concept.dueAt !== undefined && (concept.box <= 1 || concept.misconception))
    .sort((a, b) => Number(b.misconception) - Number(a.misconception) || a.box - b.box)
    .slice(0, SHAKY_LIMIT);

  const end = tomorrowEnd(now);
  let dueTomorrow = 0;
  let dueNow = 0;
  for (const entry of entries) {
    if (!entry.memory) continue;
    if (isDue(entry, now)) dueNow += 1;
    else if (entry.memory.dueAt < end) dueTomorrow += 1;
  }

  return {
    active: met.length + reviewed.length + notesCleared > 0,
    met,
    reviewed,
    notesCleared,
    shaky,
    dueTomorrow,
    dueNow,
    streak: studyStreak(log, now),
  };
}

/** 마무리 창 맨 위 한 줄: 오늘 한 일을 센다. 0인 것은 말하지 않는다 */
export function wrapHeadline(summary: DayWrapSummary): string {
  if (!summary.active) return '오늘은 아직 남은 기록이 없어요.';
  const met = summary.met.length;
  const reviewed = summary.reviewed.length;
  const notes = summary.notesCleared > 0 ? `오답 노트 ${summary.notesCleared}문제를 뗐어요` : '';
  const concepts = met > 0 && reviewed > 0
    ? `새 개념 ${met}개를 만나고 ${reviewed}개를 복습했어요`
    : met > 0
      ? `새 개념 ${met}개를 만났어요`
      : reviewed > 0
        ? `개념 ${reviewed}개를 복습했어요`
        : '';
  return `오늘 ${[concepts, notes].filter(Boolean).join(' · ')}`;
}

/** 되돌아보기 칸에 미리 보여 줄 물음: 흔들리는 개념이 있으면 그 이름을 넣어 묻고, 없으면 일반 물음 */
export function reflectionPrompt(summary: DayWrapSummary): string {
  const first = summary.shaky[0];
  if (first) return `‘${first.title}’에서 무엇이 헷갈렸는지 한 줄로 적어 보세요.`;
  if (summary.active) return '오늘 공부한 것 가운데 가장 헷갈린 것을 한 줄로 적어 보세요.';
  return '오늘 떠오르는 것을 한 줄로 적어 보세요.';
}
