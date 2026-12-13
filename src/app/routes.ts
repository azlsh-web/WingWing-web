/**
 * 해시 주소 지킴이 (2026-12-13): 없는 화면 · 볼 수 없는 화면은 같은 방식으로 막는다 — 홈으로 가며 알림 한 번.
 * 예전엔 없는 주소는 말없이 홈, 관리자 화면은 따로 "들어갈 수 없어요" 카드, 개발용은 말없이 홈이라 화면마다 달랐다.
 * 로그인해야 하는 화면(요금제 · 🪄)은 로그인 팝업이 따로 받는다(App의 NEEDS_LOGIN). 주소는 하나도 바꾸지 않는다.
 */

/** 앱이 아는 해시 경로 (#/…). 과목은 #/?subject=… 라 '/'다 */
export const KNOWN_PATHS: ReadonlySet<string> = new Set(['/', '/login', '/register', '/admin', '/plans', '/make', '/make-request']);
export const isKnownPath = (path: string) => KNOWN_PATHS.has(path);

/** 홈으로 보내며 띄우는 알림 */
export const NO_SCREEN = '없는 화면이라 홈으로 왔어요.';
export const NO_ENTRY = '볼 수 없는 화면이라 홈으로 왔어요.';
