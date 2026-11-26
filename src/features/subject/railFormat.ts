/** 왼쪽 줄(폰은 아래 막대)에서 바로 고르는 문제 유형 — 섞어 풀기('All')는 📒 오답노트 '모두'로 (사용자 2026-11-27) */
import type { QuizFormat } from '../../types/schema';

export const RAIL_FORMATS = ['ox', 'mc3', 'mc5'] as const satisfies readonly QuizFormat[];
export type RailFormat = (typeof RAIL_FORMATS)[number];

/** 그 유형 버튼이 켜질 유형. 'All'·주관식은 줄에 없으니 아무것도 켜지지 않는다 */
export function railFormat(f: QuizFormat | null | undefined): RailFormat | null {
  return RAIL_FORMATS.find((x) => x === f) ?? null;
}
