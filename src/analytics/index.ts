/**
 * 방문 통계 (Google Analytics 4).
 * 왜: 어떤 화면과 기능이 실제로 쓰이는지 볼 방법이 없어, 무엇을 먼저 고칠지를 감으로 정하고 있었다.
 *
 * - VITE_GA_ID가 없으면 아무것도 하지 않는다 (스크립트도 받지 않는다). 로컬 개발 · 장면 판 캡처는 세지 않는다.
 * - 한 페이지 앱이라 화면이 바뀌어도 구글이 모른다 → 화면 종류가 바뀔 때마다 "페이지 봤음"을 직접 보낸다.
 * - 보내는 것은 화면 종류(홈 · 과목 · …)와 track()의 이름 · 숫자뿐. 이메일 · 이름 · 과목 id · 글 내용은 보내지 않는다(screen.ts).
 * - 브라우저의 "추적 안 함" 설정을 켠 사람은 세지 않는다 (처리방침에 적은 거부 방법).
 */
import { cleanName, cleanParams, cleanReferrer, isGaId, pageOf, screenOf, type Screen } from './screen';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

const GA_ID = ((import.meta.env.VITE_GA_ID as string | undefined) ?? '').trim();

type Gtag = (...args: unknown[]) => void;
let gtag: Gtag | null = null;
let last: Screen | null = null;
let lastLocation = '';

const optedOut = (): boolean => {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
};

/** 화면 종류가 바뀌었으면 페이지 조회를 보낸다. 같은 종류 안의 이동(단원 넘기기 등)은 세지 않는다 */
function report(): void {
  if (!gtag) return;
  const screen = screenOf(location, history.state);
  if (!screen || screen === last) return;
  const page = pageOf(location.origin, screen);
  const from = { page_referrer: lastLocation };
  // set: 구글이 스스로 보내는 이벤트(머문 시간 등)에도 진짜 주소 대신 이 값이 붙게 한다
  gtag('set', { ...page, ...from });
  gtag('event', 'page_view', { ...page, ...from });
  last = screen;
  lastLocation = page.page_location;
}

/** main.tsx가 한 번 부른다 */
export function initAnalytics(): void {
  if (gtag || !isGaId(GA_ID) || optedOut()) return;
  // 로그인 코드가 주소에 있는 화면에서는 시작하지 않는다. 이 화면은 곧 /#/… 로 새로 열리고, 그때 시작한다
  if (location.pathname.startsWith('/auth/')) return;
  // 장면 판 캡처(?db=memory)는 사람이 쓴 것이 아니다
  if (new URLSearchParams(location.search).get('db') === 'memory') return;

  const layer = (window.dataLayer ??= []);
  // gtag.js는 배열이 아니라 arguments 객체를 넣어야 명령으로 읽는다 (구글 공식 조각과 같은 모양)
  gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  } as Gtag;
  lastLocation = cleanReferrer(document.referrer);

  gtag('js', new Date());
  gtag('config', GA_ID, {
    send_page_view: false, // 첫 조회도 우리가 고른 값으로 직접 보낸다
    page_location: `${location.origin}/`,
    page_referrer: lastLocation,
    allow_google_signals: false, // 광고를 하지 않으니 관심사 · 광고 맞춤 신호는 꺼 둔다
    allow_ad_personalization_signals: false,
  });

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(tag);

  report();
  window.addEventListener('hashchange', report);
  window.addEventListener('popstate', report);
  // 과목을 열 때는 주소가 그대로고 history.pushState만 부른다(app/App.tsx). 이 호출에는 이벤트가 없어 감싸서 알아챈다
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method].bind(history);
    history[method] = (...args: Parameters<History['pushState']>) => {
      original(...args);
      report();
    };
  }
}

/**
 * 사용자 행동 하나를 센다. 예: track('quiz_solved', { format: 'ox', correct: true })
 * 서버 저장이 성공한 뒤에 부른다. 통계가 꺼져 있으면 아무 일도 하지 않으니 어디서든 그냥 불러도 된다.
 * 값은 숫자 · 참거짓 · 짧은 영문 낱말만 나간다 — 이름 · 이메일 · id · 글 내용은 넣어도 버려진다.
 */
export function track(name: string, params?: Record<string, unknown>): void {
  const event = cleanName(name);
  if (!gtag || !event) return;
  gtag('event', event, cleanParams(params));
}
