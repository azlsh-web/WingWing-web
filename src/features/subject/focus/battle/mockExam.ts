/**
 * 모의고사 — 시험 범위 전체에서 OX 문제를 뽑아 힌트 · 해설 없이 끝까지 풀고 한꺼번에 채점한다.
 * 여기는 뽑기와 채점 규칙만 있다 (화면은 MockExam.tsx, 기록은 mockExamLog.ts). 시각과 난수는 밖에서 받는다.
 * - 장마다 개념 수에 비례해 뽑는다. 개념 하나에서 한 문제만 낸다.
 * - 안 푼 문제는 틀린 것으로 채점하지만 '틀림'이 아니라 '안 품'으로 따로 센다.
 */
import type { AnswerOutcome } from './memory';

/** 모의고사에 낼 수 있는 개념 하나와 그 문제들 */
export interface MockConcept {
  nodeId: string;
  title: string;
  chapterNumber: number;
  /** 한 번이라도 겨뤄 본 개념인지 */
  met: boolean;
  questions: readonly { id: string; prompt: string; answer: boolean; explanation: string }[];
}

export interface MockQuestion {
  id: string;
  nodeId: string;
  conceptTitle: string;
  chapterNumber: number;
  prompt: string;
  answer: boolean;
  explanation: string;
}

export const MOCK_SIZES: readonly number[] = [10, 20, 30];
/** 문제당 주는 시간 (초) */
export const MOCK_SECONDS_PER_QUESTION = 30;
export type MockScope = 'met' | 'all';

/** 고른 범위에서 낼 수 있는 개념: 문제가 하나라도 있고, 'met'이면 겨뤄 본 것만. 같은 개념이 두 번 들어오면 앞의 것만 쓴다 */
export function mockPool(concepts: readonly MockConcept[], scope: MockScope): MockConcept[] {
  const seen = new Set<string>();
  const pool: MockConcept[] = [];
  for (const concept of concepts) {
    if (!concept.questions.length || (scope === 'met' && !concept.met) || seen.has(concept.nodeId)) continue;
    seen.add(concept.nodeId);
    pool.push(concept);
  }
  return pool;
}

/** 겨뤄 본 개념이 이만큼은 있어야 처음 범위를 '만난 개념만'으로 둔다 */
export const MOCK_MET_MINIMUM = 10;

/** 처음 고르는 범위: 겨뤄 본 개념이 넉넉하면 그것만, 아니면 시험 범위 전체 */
export function defaultMockScope(concepts: readonly MockConcept[]): MockScope {
  return mockPool(concepts, 'met').length >= MOCK_MET_MINIMUM ? 'met' : 'all';
}

/** 시작 화면의 문제 수 선택지 하나 */
export interface MockSizeOption {
  /** MOCK_SIZES의 값 (선택지를 가리는 키) */
  size: number;
  /** 실제로 내는 문제 수 */
  count: number;
  /** 낼 개념이 모자라 size보다 적게, 있는 대로 전부 낸다 */
  whole: boolean;
  disabled: boolean;
}

/** 낼 수 있는 개념 수에 맞춘 선택지. 개념이 모자라는 첫 크기는 '전부'로 바꾸고, 그보다 큰 크기는 못 고르게 한다 */
export function mockSizeOptions(available: number): MockSizeOption[] {
  return MOCK_SIZES.map((size, at) => {
    if (size <= available) return { size, count: size, whole: false, disabled: false };
    const below = at > 0 ? MOCK_SIZES[at - 1]! : 0;
    if (available > below) return { size, count: available, whole: true, disabled: false };
    return { size, count: size, whole: false, disabled: true };
  });
}

/** 0 이상 length 미만의 칸 번호. 난수가 범위를 벗어나거나 숫자가 아니어도 칸 안에 머문다 */
function randomIndex(length: number, random: () => number): number {
  const value = Math.floor(random() * length);
  return Number.isFinite(value) ? Math.max(0, Math.min(length - 1, value)) : 0;
}

/** 피셔–예이츠로 섞은 새 배열 */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1, random);
    const moved = next[i]!;
    next[i] = next[j]!;
    next[j] = moved;
  }
  return next;
}

/**
 * 장마다 낼 문제 수. 개념 수에 비례해 나누고 남는 자리는 소수 부분이 큰 장부터 준다 (같으면 개념이 많은 장, 그다음 앞 장).
 * 낼 문제가 장 수보다 적지 않으면, 0이 된 장에 가장 넉넉히 받은 장의 자리를 하나 옮겨 준다.
 */
function chapterQuotas(sizes: readonly number[], count: number): number[] {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (count >= total) return [...sizes];
  const exact = sizes.map((size) => (count * size) / total);
  const quotas = exact.map((share) => Math.floor(share));
  let left = count - quotas.reduce((sum, quota) => sum + quota, 0);
  const byRemainder = sizes.map((_, at) => at).sort((a, b) => (exact[b]! - quotas[b]!) - (exact[a]! - quotas[a]!) || sizes[b]! - sizes[a]! || a - b);
  for (const at of byRemainder) {
    if (left <= 0) break;
    if (quotas[at]! >= sizes[at]!) continue;
    quotas[at] = quotas[at]! + 1;
    left -= 1;
  }
  if (count < sizes.length) return quotas;
  for (let at = 0; at < quotas.length; at += 1) {
    if (quotas[at]! > 0) continue;
    // 제 몫보다 가장 많이 받은 장에서 하나 가져온다 (둘 이상 가진 장만)
    let donor = -1;
    for (let other = 0; other < quotas.length; other += 1) {
      if (quotas[other]! < 2) continue;
      if (donor < 0 || quotas[other]! - exact[other]! > quotas[donor]! - exact[donor]!) donor = other;
    }
    if (donor < 0) break;
    quotas[donor] = quotas[donor]! - 1;
    quotas[at] = 1;
  }
  return quotas;
}

/** 장마다 개념 수에 비례해 뽑고(장마다 적어도 하나, 큰 나머지 순), 개념마다 한 문제, 순서는 섞는다 */
export function pickMockExam(concepts: readonly MockConcept[], size: number, scope: MockScope, random: () => number): MockQuestion[] {
  const wanted = Number.isFinite(size) ? Math.floor(size) : 0;
  const pool = mockPool(concepts, scope);
  if (wanted <= 0 || !pool.length) return [];
  const byChapter = new Map<number, MockConcept[]>();
  for (const concept of pool) {
    const group = byChapter.get(concept.chapterNumber);
    if (group) group.push(concept);
    else byChapter.set(concept.chapterNumber, [concept]);
  }
  const chapters = [...byChapter.entries()].sort(([a], [b]) => a - b).map(([, group]) => group);
  const quotas = chapterQuotas(chapters.map((group) => group.length), Math.min(wanted, pool.length));
  const usedIds = new Set<string>();
  const picked: MockQuestion[] = [];
  chapters.forEach((group, at) => {
    for (const concept of shuffled(group, random).slice(0, quotas[at]!)) {
      // 다른 개념에서 이미 낸 문제(같은 id)는 다시 내지 않는다
      const fresh = concept.questions.filter((question) => !usedIds.has(question.id));
      if (!fresh.length) continue;
      const question = fresh[randomIndex(fresh.length, random)]!;
      usedIds.add(question.id);
      picked.push({
        id: question.id, nodeId: concept.nodeId, conceptTitle: concept.title, chapterNumber: concept.chapterNumber,
        prompt: question.prompt, answer: question.answer, explanation: question.explanation,
      });
    }
  });
  return shuffled(picked, random);
}

export interface MockAnswer {
  choice: boolean | null;
  /** 자신 없이 고른 답 */
  unsure: boolean;
}

export interface MockItem {
  question: MockQuestion;
  choice: boolean | null;
  unsure: boolean;
  correct: boolean;
  outcome: AnswerOutcome;
}

export interface MockChapterScore {
  chapterNumber: number;
  total: number;
  right: number;
}

export interface MockResult {
  total: number;
  right: number;
  wrong: number;
  skipped: number;
  /** 맞힌 비율 0~1 (문제가 없으면 0) */
  score: number;
  /** 장 번호 순 */
  byChapter: MockChapterScore[];
  /** 낸 순서 */
  items: MockItem[];
  /** 확신한 답 · 자신 없던 답이 각각 얼마나 맞았는지 */
  sure: number;
  sureRight: number;
  unsure: number;
  unsureRight: number;
}

/** 답 하나의 결과. 안 푼 문제는 '애매하게 틀림'으로 남긴다 (확신하고 틀린 착각과는 다르게 다룬다) */
function outcomeOfAnswer(choice: boolean | null, unsure: boolean, correct: boolean): AnswerOutcome {
  if (choice === null) return 'unsure-wrong';
  if (correct) return unsure ? 'unsure-right' : 'sure-right';
  return unsure ? 'unsure-wrong' : 'sure-wrong';
}

export function gradeMockExam(questions: readonly MockQuestion[], answers: ReadonlyMap<string, MockAnswer>): MockResult {
  const chapters = new Map<number, MockChapterScore>();
  const counts = { right: 0, wrong: 0, skipped: 0, sure: 0, sureRight: 0, unsure: 0, unsureRight: 0 };
  const items = questions.map((question): MockItem => {
    const answer = answers.get(question.id);
    const choice = answer?.choice ?? null;
    // 안 푼 문제에 눌러 둔 '자신 없어요'는 채점에 쓰지 않는다
    const unsure = choice !== null && answer?.unsure === true;
    const correct = choice !== null && choice === question.answer;
    const chapter = chapters.get(question.chapterNumber) ?? { chapterNumber: question.chapterNumber, total: 0, right: 0 };
    chapter.total += 1;
    if (correct) chapter.right += 1;
    chapters.set(question.chapterNumber, chapter);
    if (choice === null) counts.skipped += 1;
    else {
      if (correct) counts.right += 1;
      else counts.wrong += 1;
      if (unsure) { counts.unsure += 1; if (correct) counts.unsureRight += 1; }
      else { counts.sure += 1; if (correct) counts.sureRight += 1; }
    }
    return { question, choice, unsure, correct, outcome: outcomeOfAnswer(choice, unsure, correct) };
  });
  return {
    total: items.length,
    ...counts,
    score: items.length ? counts.right / items.length : 0,
    byChapter: [...chapters.values()].sort((a, b) => a.chapterNumber - b.chapterNumber),
    items,
  };
}

/** 문제 수에 맞는 제한 시간 (초) */
export function mockSeconds(count: number): number {
  return Number.isFinite(count) && count > 0 ? Math.floor(count) * MOCK_SECONDS_PER_QUESTION : 0;
}

/** 초 → m:ss (0 아래로 내려가지 않는다) */
export function clock(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
