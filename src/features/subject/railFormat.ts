/** 오답노트에서 고를 수 있는 문제 유형. */
import type { QuizFormat } from '../../types/schema';

export const RAIL_FORMATS = ['ox', 'mc3', 'mc5'] as const satisfies readonly QuizFormat[];
export type RailFormat = (typeof RAIL_FORMATS)[number];

/** 그 유형 버튼이 켜질 유형. 'All'·주관식은 줄에 없으니 아무것도 켜지지 않는다 */
export function railFormat(f: QuizFormat | null | undefined): RailFormat | null {
  return RAIL_FORMATS.find((x) => x === f) ?? null;
}
