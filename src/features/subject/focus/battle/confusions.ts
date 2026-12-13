/**
 * 헷갈린 짝 — 용어 퀴즈에서 서로 바꿔 고른 두 개념을 이 브라우저에 남긴다 (많아야 CONFUSION_LIMIT개).
 * 남은 짝은 다음 용어 퀴즈에서 먼저 나오고, 짝에 든 개념을 이어서 맞히면 목록에서 뗀다.
 * 개념 id와 횟수만 남긴다. 문제와 뜻은 남기지 않는다.
 */
import { isRecord, storedObject } from '../../../../core';

export const CONFUSIONS_STORAGE_KEY = 'wingwing:focus-maple:confusions:v1';

export interface Confusion {
  /** 두 개념 id (정렬한 순서. 어느 쪽을 묻다 틀렸는지는 남기지 않는다) */
  a: string;
  b: string;
  /** 헷갈린 횟수 */
  count: number;
  /** 마지막으로 헷갈린 시각 (ms) */
  lastAt: number;
  /** 마지막으로 헷갈린 뒤 이어서 맞힌 횟수 */
  streak: number;
}

/** 이만큼 이어서 맞히면 목록에서 뗀다 */
export const CONFUSION_CLEAR_STREAK = 2;
/** 남겨 두는 짝 수 */
export const CONFUSION_LIMIT = 50;

/** 답 하나에서 보는 것 (TermAnswer를 그대로 넘겨도 된다) */
type Answered = { nodeId: string; pickedId: string; correct: boolean };

const sorted = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

/** 순서 없는 키 (정렬해서 잇는다) */
export function pairKey(a: string, b: string): string {
  return sorted(a, b).join('|');
}

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

/** 칸을 하나씩 따져 살릴 것만 살린다. 못 살리면 null */
function readConfusion(value: unknown): Confusion | null {
  if (!isRecord(value)) return null;
  const { a, b, lastAt } = value;
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b || a === b) return null;
  if (typeof lastAt !== 'number' || !Number.isFinite(lastAt) || lastAt <= 0) return null;
  const times = count(value.count);
  const streak = count(value.streak);
  // 뗄 만큼 맞힌 짝이 남아 있으면 이미 끝난 것이다
  if (times < 1 || streak >= CONFUSION_CLEAR_STREAK) return null;
  const [first, second] = sorted(a, b);
  return { a: first, b: second, count: times, lastAt, streak };
}

/** 최근에 헷갈린 것부터 놓고, 같은 짝은 앞의 것만 남기고, 한도만큼만 둔다 */
function tidy(list: readonly Confusion[]): Confusion[] {
  const seen = new Set<string>();
  return [...list]
    .sort((left, right) => right.lastAt - left.lastAt)
    .filter((pair) => {
      const key = pairKey(pair.a, pair.b);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, CONFUSION_LIMIT);
}

/** 최근 것부터. 잘못된 값은 버린다 */
export function loadConfusions(): Confusion[] {
  try {
    const parsed = storedObject(window.localStorage.getItem(CONFUSIONS_STORAGE_KEY));
    if (!parsed || !Array.isArray(parsed.pairs)) return [];
    const pairs: Confusion[] = [];
    for (const value of parsed.pairs) {
      const pair = readConfusion(value);
      if (pair) pairs.push(pair);
    }
    return tidy(pairs);
  } catch {
    return [];
  }
}

/**
 * 순수 함수: 답 하나를 반영한 새 목록 (최근에 헷갈린 것부터).
 * 틀리면 (묻는 개념, 고른 개념) 짝의 횟수를 올리고 이어 맞힌 횟수를 0으로 돌린다. 다른 짝은 그대로 둔다.
 * 맞히면 묻는 개념이 든 짝마다 이어 맞힌 횟수를 올리고, CONFUSION_CLEAR_STREAK에 닿으면 뗀다.
 * 틀린 답인데 고른 개념이 없거나 묻는 개념과 같으면, 또는 시각이 잘못됐으면 아무것도 적지 않는다.
 */
export function withTermAnswer(list: readonly Confusion[], answer: Answered, now: number): Confusion[] {
  const { nodeId, pickedId, correct } = answer;
  if (correct) {
    return tidy(list.flatMap((pair) => {
      if (pair.a !== nodeId && pair.b !== nodeId) return [pair];
      const streak = pair.streak + 1;
      return streak >= CONFUSION_CLEAR_STREAK ? [] : [{ ...pair, streak }];
    }));
  }
  if (!nodeId || !pickedId || nodeId === pickedId || !Number.isFinite(now) || now <= 0) return tidy(list);
  const key = pairKey(nodeId, pickedId);
  const before = list.find((pair) => pairKey(pair.a, pair.b) === key);
  const [a, b] = sorted(nodeId, pickedId);
  const next: Confusion = { a, b, count: (before?.count ?? 0) + 1, lastAt: now, streak: 0 };
  return tidy([next, ...list.filter((pair) => pairKey(pair.a, pair.b) !== key)]);
}

/** 읽고 · 반영하고 · 저장한다. 저장을 못 해도 반영한 목록은 그대로 돌려준다 */
export function recordTermAnswer(answer: Answered, now: number): Confusion[] {
  const prev = loadConfusions();
  const next = withTermAnswer(prev, answer, now);
  const saved = JSON.stringify({ pairs: next });
  // 달라진 게 없으면 다시 적지 않는다 (헷갈린 짝이 없을 때 맞힌 답)
  if (saved === JSON.stringify({ pairs: prev })) return next;
  try {
    window.localStorage.setItem(CONFUSIONS_STORAGE_KEY, saved);
  } catch {
    // 저장 못 하면 이번 답은 다음 판에 이어지지 않는다
  }
  return next;
}

export function resetConfusions(): void {
  try {
    window.localStorage.removeItem(CONFUSIONS_STORAGE_KEY);
  } catch {
    // 저장소를 못 쓰는 브라우저에서는 지울 것도 없다
  }
}
