/**
 * 시험 준비도 어림 — 기억 기록(memory.ts)만 보고 "지금 시험을 보면 OX 문제를 얼마나 맞힐지"를 장별 · 전체로 어림한다.
 * 실제 시험 점수를 재서 맞춘 예측이 아니다. 아래 규칙으로 셈한 대강의 값이다.
 * - 기록이 있는 개념: 마지막으로 푼 뒤 시간이 갈수록 잊는다고 본다. 떠올릴 확률 R = exp(-지난 시간 / S).
 *   S는 그 단계의 복습 간격(10분 · 1일 · 3일 · 7일 · 14일)이 지났을 때 R이 딱 0.9가 되게 잡는다. 간격의 k배가 지나면 0.9^k.
 * - 착각 표시가 있으면 떠올릴 확률을 절반으로 본다.
 * - 기록은 없지만 전에 깬 개념(기록이 생기기 전에 배운 것): 0.5로 둔다.
 * - 한 번도 안 만난 개념: 0.
 * - OX 한 문제: 떠올리면 맞히고, 못 떠올리면 찍는다(반반). 착각이면 찍을 때 틀린 쪽으로 기울어 0.3으로 본다.
 * - 점수 = 범위 안 모든 개념의 맞힐 확률 평균. 안 만난 개념도 빼지 않고 0.5(찍기)로 넣는다.
 * 시각은 늘 인자로 받는다 (여기서 Date.now를 부르지 않는다).
 */
import { BOX_INTERVALS, MAX_BOX, type ConceptMemory, type ReviewCandidate } from './memory';

export interface ReadinessInput extends ReviewCandidate {
  title: string;
  chapterNumber: number;
}

/** 복습 간격이 지났을 때 남아 있다고 보는 떠올릴 확률 */
const RECALL_AT_INTERVAL = 0.9;
/** 기록 없이 전에 깬 개념의 떠올릴 확률 */
const CLEARED_RECALL = 0.5;
/** 못 떠올렸을 때 찍어서 맞힐 확률 */
const GUESS = 0.5;
/** 착각이 있을 때 찍어서 맞힐 확률 (틀린 믿음 쪽으로 기운다) */
const SLIP_GUESS = 0.3;
const SLIP_RECALL_FACTOR = 0.5;
const WEAKEST_LIMIT = 5;

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);

/** 그 시각에 이 개념을 떠올릴 확률 어림 (0~1) */
export function recallChance(memory: ConceptMemory | undefined, cleared: boolean, at: number): number {
  if (!memory) return cleared ? CLEARED_RECALL : 0;
  const box = Number.isFinite(memory.box) ? Math.max(1, Math.min(MAX_BOX, Math.round(memory.box))) : 1;
  const stability = BOX_INTERVALS[box - 1]! / -Math.log(RECALL_AT_INTERVAL);
  // 마지막으로 푼 시각이 미래면(기기 시계가 앞서 있었던 경우) 방금 푼 것으로 친다
  const elapsed = Math.max(0, at - memory.lastAt);
  // 시각을 읽을 수 없는 기록은 '전에 깬 개념'처럼 다룬다
  const base = Number.isNaN(elapsed) ? CLEARED_RECALL : Math.exp(-elapsed / stability);
  return clamp01(memory.misconception ? base * SLIP_RECALL_FACTOR : base);
}

/** OX 한 문제를 맞힐 확률 어림: 떠올리면 맞히고, 못 떠올리면 찍는다 */
export function answerChance(recall: number, misconception: boolean): number {
  const known = clamp01(recall);
  return known + (1 - known) * (misconception ? SLIP_GUESS : GUESS);
}

export interface WeakSpot {
  nodeId: string;
  title: string;
  chapterNumber: number;
  /** 지금 이 개념의 OX 문제를 맞힐 확률 어림 */
  chance: number;
}

export interface ChapterReadiness {
  chapterNumber: number;
  /** 이 장의 개념 수 */
  total: number;
  /** 한 번이라도 겨뤄 본(기록이 있거나 깬) 개념 수 */
  met: number;
  /** 지금 시험을 보면 맞힐 비율 어림 (0~1) */
  score: number;
  /** 더 공부하지 않고 시험 날을 맞으면 (examAt이 앞날일 때만) */
  scoreAtExam?: number;
}

export interface Readiness {
  total: number;
  met: number;
  score: number;
  scoreAtExam?: number;
  /** 장 번호 순 */
  chapters: ChapterReadiness[];
  /** 지금 점수를 가장 많이 깎는, 이미 만난 개념 (맞힐 확률이 낮은 순, 많아야 5개) */
  weakest: WeakSpot[];
}

const chanceAt = (entry: ReadinessInput, at: number) =>
  answerChance(recallChance(entry.memory, entry.cleared, at), entry.memory?.misconception ?? false);

const isMet = (entry: ReadinessInput) => entry.memory !== undefined || entry.cleared;

const mean = (values: readonly number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

/** 한 범위(장 하나 또는 전체)의 개념 수 · 만난 수 · 점수 */
function scopeReadiness(entries: readonly ReadinessInput[], now: number, examAt: number | undefined) {
  return {
    total: entries.length,
    met: entries.filter(isMet).length,
    score: mean(entries.map((entry) => chanceAt(entry, now))),
    ...(examAt === undefined ? {} : { scoreAtExam: mean(entries.map((entry) => chanceAt(entry, examAt))) }),
  };
}

export function examReadiness(entries: readonly ReadinessInput[], now: number, examAt?: number): Readiness {
  // 시험이 지났거나 날짜가 없으면 시험 날 점수는 셈하지 않는다
  const exam = examAt !== undefined && Number.isFinite(examAt) && examAt > now ? examAt : undefined;
  const byChapter = new Map<number, ReadinessInput[]>();
  for (const entry of entries) {
    const list = byChapter.get(entry.chapterNumber);
    if (list) list.push(entry); else byChapter.set(entry.chapterNumber, [entry]);
  }
  const chapters = [...byChapter]
    .sort(([a], [b]) => a - b)
    .map(([chapterNumber, list]): ChapterReadiness => ({ chapterNumber, ...scopeReadiness(list, now, exam) }));
  const weakest = entries
    .filter(isMet)
    .map((entry): WeakSpot => ({ nodeId: entry.nodeId, title: entry.title, chapterNumber: entry.chapterNumber, chance: chanceAt(entry, now) }))
    .sort((a, b) => a.chance - b.chance || a.title.localeCompare(b.title, 'ko') || a.nodeId.localeCompare(b.nodeId))
    .slice(0, WEAKEST_LIMIT);
  return { ...scopeReadiness(entries, now, exam), chapters, weakest };
}

/** 0~1 값을 0~100 정수로 (화면에 쓰는 퍼센트) */
export function percent(value: number): number {
  return Math.round(clamp01(value) * 100);
}
