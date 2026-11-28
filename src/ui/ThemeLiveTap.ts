/**
 * 테마 놀이 누르기 판정 (2026-11-28 C15, 사용자: "테마 놀이 반응도 없었다").
 * - 누르기 = pointerdown · pointerup 사이에 거의 움직이지 않은 것. 남은 글자 고르기 · 떠 있는 펜툴은 보지 않는다
 *   (포스트잇 noteTap과 같은 길 — 남은 고르기 하나가 놀이를 막던 것을 끊는다).
 * - 이 누르기가 새로 만든 것만 비켜 간다: 두 번 눌러 단어 고르기(고른 글자가 바뀜), 펜 자국을 눌러 뜬 펜툴(없던 것이 생김).
 * - DOM 없이 값만 받는다 — 테스트할 수 있게.
 */

/** 이만큼(px)보다 많이 움직이면 누르기가 아니다(끌기 · 글자 고르기) */
export const PLAY_MOVE = 6;

export type PlayPress = { x: number; y: number };
/** 누를 때 · 뗀 뒤의 화면 상태 — 고른 글자와 펜툴이 떠 있는지 */
export type PlaySeen = { sel: string; bar: boolean };

/** 누른 자리에서 거의 움직이지 않고 뗐나 */
export const isPlayTap = (down: PlayPress, up: PlayPress) => Math.hypot(up.x - down.x, up.y - down.y) <= PLAY_MOVE;

/** 이 누르기가 글자 고르기 · 펜툴을 새로 열었나 — 그때만 놀이를 쉰다. 남아 있던 것은 상관없다 */
export const pressOpenedPen = (before: PlaySeen, after: PlaySeen) =>
  (!!after.sel && after.sel !== before.sel) || (after.bar && !before.bar);
