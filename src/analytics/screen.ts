/**
 * 통계로 보내는 값 고르기 (순수 계산 — 브라우저 없이 테스트한다).
 * 왜 따로 두나: 실제 주소에는 과목 id(#/?subject=…)나 로그인 코드(/auth/callback?code=…)가 들어 있다.
 * 그대로 보내면 구글에 남으니, "어떤 종류의 화면인가"만 남기고 나머지는 여기서 버린다.
 */

/** 통계에 남는 화면 종류. 과목이 무엇인지는 남기지 않는다 */
export type Screen = 'home' | 'subject' | 'login' | 'make' | 'admin' | 'plans';

const BY_PATH: Record<string, Screen> = {
  '/login': 'login',
  '/register': 'login', // 옛 가입 주소도 로그인 화면이다 (app/App.tsx)
  '/make': 'make',
  '/make-request': 'make',
  '/admin': 'admin',
  '/plans': 'plans',
};

const TITLE: Record<Screen, string> = {
  home: '홈',
  subject: '과목',
  login: '로그인',
  make: '과목 만들기',
  admin: '관리자',
  plans: '요금제',
};

/** 과목 화면은 주소가 아니라 브라우저 기록(history.state)에 적혀 있다 (app/App.tsx의 Screens) */
const isSubjectState = (s: unknown): boolean => typeof s === 'object' && s !== null && (s as { ww?: unknown }).ww === 'subject';

/**
 * 지금 화면의 종류. 로그인 코드를 받는 /auth/callback은 null — 그 화면에서는 아무것도 보내지 않는다.
 * 모르는 해시 경로는 앱이 홈으로 처리하므로 홈으로 센다.
 */
export function screenOf(loc: { pathname: string; hash: string }, state: unknown): Screen | null {
  if (loc.pathname.startsWith('/auth/')) return null;
  // 결제창에서 돌아온 화면(/pay/success · /pay/fail)도 요금제 화면으로 센다. 결제 키는 앱이 뜨자마자 주소에서 지운다(features/plans/payReturn)
  if (loc.pathname.startsWith('/pay/')) return 'plans';
  const [path = '/', query = ''] = loc.hash.replace(/^#/, '').split('?');
  const known = BY_PATH[path];
  if (known) return known;
  if (new URLSearchParams(query).has('subject') || isSubjectState(state)) return 'subject';
  return 'home';
}

/** 구글에 보내는 "가짜 주소"와 제목. 진짜 주소 대신 화면 종류만 담는다 */
export function pageOf(origin: string, screen: Screen): { page_location: string; page_title: string } {
  return { page_location: `${origin}/app/${screen}`, page_title: `WingWing · ${TITLE[screen]}` };
}

/** 어디서 들어왔는지: 주소의 ? 뒤와 # 뒤를 버린다 (/auth/callback?code=… 가 그대로 남지 않게) */
export function cleanReferrer(referrer: string): string {
  if (!referrer) return '';
  try {
    const u = new URL(referrer);
    return `${u.origin}${u.pathname.startsWith('/auth/') ? '/' : u.pathname}`;
  } catch {
    return '';
  }
}

/** 측정 ID는 G-로 시작하는 영문 대문자·숫자만. 다른 모양이면 통계를 켜지 않는다 */
export const isGaId = (id: string): boolean => /^G-[A-Z0-9]{4,20}$/.test(id);

const NAME = /^[a-z][a-z0-9_]{0,39}$/;
const WORD = /^[a-z0-9_]{1,40}$/;

/** 이벤트 이름: 영문 소문자·숫자·밑줄만 (예: quiz_solved). 아니면 null */
export const cleanName = (name: string): string | null => (NAME.test(name) ? name : null);

export type TrackValue = string | number | boolean;

/**
 * 이벤트 값 거르기 — 숫자 · 참거짓 · 짧은 영문 낱말(예: 'ox', 'correct')만 통과한다.
 * 한글 문장 · 이메일(@) · id(UUID의 -)는 모양이 달라 저절로 떨어진다:
 * 부르는 쪽이 실수로 이름이나 문제 글을 넣어도 구글로 나가지 않는다.
 */
export function cleanParams(params: Record<string, unknown> = {}): Record<string, TrackValue> {
  const out: Record<string, TrackValue> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!NAME.test(key)) continue;
    if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'string' && WORD.test(value)) out[key] = value;
  }
  return out;
}
