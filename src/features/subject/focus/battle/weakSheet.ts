/**
 * 약점 요약지 — 시험 직전에 훑어볼 한 장. 지금 가장 틀리기 쉬운 개념을 골라 게시판 핵심 줄과 전에 틀린 문제를 모은다.
 * 이미 있는 기록(기억 단계 · 오답 노트)을 읽기만 하고 아무것도 바꾸지 않는다. 여기에는 계산만 둔다 (화면은 WeakSheet).
 * - 후보: 한 번이라도 겨뤄 본 개념 (기억 기록이 있거나 몹을 이긴 개념)
 * - 순서: 착각 → 오답 노트에 문제가 남은 개념 → 맞힐 확률(readiness.ts의 어림)이 낮은 순 → 장 → 이름
 * - 핵심 줄도 틀린 문제도 없는 개념은 보여 줄 게 없어 뺀다
 * 시각은 늘 인자로 받는다 (여기서 Date.now를 부르지 않는다).
 */
import { missedQuestions } from './adapter';
import { answerChance, recallChance } from './readiness';
import { recallPoints, type RecallPoint } from './recall';
import type { ReviewEntry } from './review';

/** 요약지에 싣는 개념 수 (기본값) */
export const WEAK_SHEET_SIZE = 10;

/** 오답 노트에 남은 문제 하나 */
export interface WeakNote {
  id: string;
  prompt: string;
  answer: boolean;
  explanation: string;
}

export interface WeakCard {
  nodeId: string;
  title: string;
  chapterNumber: number;
  /** 지금 OX 한 문제를 맞힐 확률 어림 (0~1) */
  chance: number;
  /** 기억 단계 (기록이 없으면 0) */
  box: number;
  misconception: boolean;
  /** 왜 약점으로 뽑혔는지 한 줄 */
  reason: string;
  points: RecallPoint[];
  /** 오답 노트에 남은 문제 (최근에 틀린 것부터) */
  notes: WeakNote[];
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** 마지막으로 푼 뒤 지난 시간을 한 줄로. 시각이 미래면(기기 시계가 앞서 있었던 경우) 방금 푼 것으로 친다 */
function sinceLine(lastAt: number, now: number): string {
  const elapsed = now - lastAt;
  if (!Number.isFinite(elapsed)) return '마지막으로 푼 때를 알 수 없어요';
  if (elapsed < HOUR) return '방금 풀었어요';
  if (elapsed < DAY) return `마지막으로 푼 지 ${Math.floor(elapsed / HOUR)}시간 됐어요`;
  return `마지막으로 푼 지 ${Math.floor(elapsed / DAY)}일 됐어요`;
}

/** 약점으로 뽑힌 까닭. 위에서부터 처음 맞는 것 하나 */
function reasonOf(entry: ReviewEntry, noteCount: number, now: number): string {
  const { memory } = entry;
  if (memory?.misconception) return '확신하고 틀린 적이 있어요';
  if (noteCount > 0) return `오답 노트에 ${noteCount}문제가 남아 있어요`;
  if (!memory) return '깬 뒤로 다시 확인한 적이 없어요';
  if (memory.box <= 1) return '아직 1단계예요';
  return sinceLine(memory.lastAt, now);
}

/** 지금도 문제 풀에 있는 오답 노트 문제 (없어진 문제는 건너뛴다) */
function notesOf(entry: ReviewEntry): WeakNote[] {
  const missed = entry.memory?.missed;
  if (!missed?.length) return [];
  return missedQuestions(entry.concept.node, entry.concept.quizzes, missed)
    .map(({ id, prompt, answer, explanation }) => ({ id, prompt, answer, explanation }));
}

/** 약한 개념부터 size개. 한 번이라도 겨뤄 본 개념만 (기록이 있거나 몹을 이긴 개념) */
export function weakSheet(entries: readonly ReviewEntry[], now: number, size: number = WEAK_SHEET_SIZE): WeakCard[] {
  if (!(size > 0)) return [];
  const ranked = entries
    .filter((entry) => entry.memory !== undefined || entry.cleared)
    .map((entry) => {
      const misconception = Boolean(entry.memory?.misconception);
      return { entry, misconception, chance: answerChance(recallChance(entry.memory, entry.cleared, now), misconception), notes: notesOf(entry) };
    })
    .sort((a, b) =>
      Number(b.misconception) - Number(a.misconception)
      || Number(b.notes.length > 0) - Number(a.notes.length > 0)
      || a.chance - b.chance
      || a.entry.chapterNumber - b.entry.chapterNumber
      || a.entry.title.localeCompare(b.entry.title, 'ko')
      || a.entry.nodeId.localeCompare(b.entry.nodeId));

  const cards: WeakCard[] = [];
  const taken = new Set<string>();
  // 핵심 줄은 실릴 개념만 뽑는다 (순서를 정하는 데는 쓰지 않는다)
  for (const { entry, misconception, chance, notes } of ranked) {
    if (cards.length >= size) break;
    if (taken.has(entry.nodeId)) continue;
    const points = recallPoints(entry.concept.node.readings[0]?.rev.markdown ?? '');
    if (!points.length && !notes.length) continue;
    taken.add(entry.nodeId);
    cards.push({
      nodeId: entry.nodeId,
      title: entry.title,
      chapterNumber: entry.chapterNumber,
      chance,
      box: entry.memory?.box ?? 0,
      misconception,
      reason: reasonOf(entry, notes.length, now),
      points,
      notes,
    });
  }
  return cards;
}

/** 요약지를 장별로 묶는다 (장 번호 순, 장 안에서는 받은 순서 그대로 = 약한 순) */
export function byChapter(cards: readonly WeakCard[]): { chapterNumber: number; cards: WeakCard[] }[] {
  const groups = new Map<number, WeakCard[]>();
  for (const card of cards) {
    const list = groups.get(card.chapterNumber);
    if (list) list.push(card); else groups.set(card.chapterNumber, [card]);
  }
  return [...groups].sort(([a], [b]) => a - b).map(([chapterNumber, list]) => ({ chapterNumber, cards: list }));
}
