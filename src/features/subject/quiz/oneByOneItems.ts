/**
 * 한 문제씩 보기(듀오링고식)의 순수 계산 — 화면은 OneByOne.tsx.
 * 예전 풀이 판(1731214에서 지운 QuizPanel)의 진행도 · 간식 규칙을 문제집 카드 위로 옮겼다 (사용자 2026-12-13).
 */
import type { Id, Quiz, SolveResult, TreeNode } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { quizMarkKey } from '../notes/pen';
import type { WorkbookGroup } from './workbookOrder';

/** 한 문제씩 넘길 때의 한 칸 — 문제집 목록과 같은 순서 · 번호 */
export type OneItem = { key: string; quiz: Quiz; number: number; blockId?: Id; node: TreeNode; topic?: string };

/** 문제집 목록(단원 → 묶음 → 문제)을 한 줄로 편다. key는 문제 id + 내용(문제집 풀이 상태와 같은 열쇠) */
export function flattenWorkbook(units: Unit[], groups: ReadonlyMap<Id, WorkbookGroup[]>): OneItem[] {
  return units.flatMap(({ node }) => (groups.get(node.id) ?? []).flatMap(({ topic, entries }) =>
    entries.map(({ quiz, number, blockId }) => ({
      key: quiz.id + ':' + quiz.contentHash, quiz, number, node,
      ...(blockId ? { blockId } : {}), ...(topic ? { topic } : {}),
    }))));
}

/** 진행도 점은 단원 안에서 지금 문제를 가운데 두고 size개만 보인다 (PC 5 · 폰 3) */
export function trackStart(unitAt: number, count: number, size: number): number {
  return Math.max(0, Math.min(unitAt - Math.floor(size / 2), count - size));
}

/**
 * 목차 · [N문제 풀기] · 방금 만든 문제로 옮기라는 명령을 몇 번째 문제로 바꾼다.
 * 문제 자리(blockId = 문제 표시 열쇠)가 있으면 그 문제, 아니면 그 단원 첫 문제, 단원이 없으면(null) 맨 처음. 못 찾으면 -1
 */
export function jumpIndex(items: readonly OneItem[], unitId: Id | null, blockId?: Id): number {
  if (blockId) {
    const at = items.findIndex(({ quiz }) => quizMarkKey(quiz.id, 'q') === blockId);
    if (at >= 0) return at;
  }
  if (!unitId) return items.length ? 0 : -1;
  return items.findIndex(({ node }) => node.id === unitId);
}

/** 이번에 푼 결과 세기 (끝 화면) */
export function tallyResults(results: readonly (SolveResult | undefined)[]): Record<SolveResult, number> {
  const tally: Record<SolveResult, number> = { o: 0, peek: 0, x: 0 };
  for (const result of results) if (result) tally[result] += 1;
  return tally;
}
