/**
 * ⚙️ 소리 칸에 보이는 칸 = 실제로 소리가 나는 칸 (2026-12-13).
 *  읽기 곡: 개념 화면 · 풀기 곡: 문제집을 연 동안 · 결과 곡: 탐험 대결 결과 화면.
 *  정답 · 오답: 문제집 카드에서 답을 고를 때 · 넘김: 개념 ↔ 문제집을 오갈 때 · 완료: 탐험 대결에서 이겼을 때.
 *  간식은 펫쌤에게 간식을 주는 화면이 아직 없어 숨긴다 (생기면 여기에 다시 넣는다)
 */
import { SFX_SLOTS, type Sfx, type Slot } from './catalog';

export const SHOWN_SLOTS = ['read', 'solve', 'result', 'correct', 'wrong', 'flip', 'done'] as const satisfies readonly Slot[];

/** 미리 받아 둘 효과음 = 보이는(실제로 나는) 효과음 칸 */
export const LIVE_SFX: readonly Sfx[] = SFX_SLOTS.filter((s) => (SHOWN_SLOTS as readonly Slot[]).includes(s));
