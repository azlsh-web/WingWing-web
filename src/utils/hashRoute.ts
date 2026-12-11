/**
 * 아주 작은 해시 라우터 — 실습은 react-router-dom의 HashRouter(#/login, #/register, #/admin)를 쓴다.
 * 의존성을 더하지 않으려고 같은 주소 모양만 흉내 낸다.
 */
import { useEffect, useSyncExternalStore } from 'react';

export type HashRoute = { path: string; params: URLSearchParams };

function read(): string {
  return typeof window === 'undefined' ? '/' : window.location.hash.replace(/^#/, '') || '/';
}
function subscribe(f: () => void) {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
}

export function parseHash(hash: string): HashRoute {
  const [path = '/', query = ''] = hash.split('?');
  return { path: path || '/', params: new URLSearchParams(query) };
}

export function useHashRoute(): HashRoute {
  return parseHash(useSyncExternalStore(subscribe, read, () => '/'));
}

// ── 화면마다 탭 제목. SPA는 주소가 바뀌어도 문서가 그대로라 제목을 직접 바꿔 줘야 한다.
//    안 바꾸면 탭 여러 개 · 방문 기록 · 방문 통계에서 전부 같은 제목이라 어느 화면인지 알 수 없다.
/** 첫 HTML(index.html)의 제목 = 홈 제목 */
const HOME_TITLE = typeof document === 'undefined' ? 'WingWing' : document.title;
/** 화면 이름 → 탭 제목. 이름이 없으면 홈 제목 */
export const pageTitle = (name?: string | null, home = HOME_TITLE) => (name?.trim() ? `${name.trim()} | WingWing` : home);
/** 지금 화면의 이름을 탭 제목으로. 화면을 고르는 곳(App)에서 화면마다 하나씩 둔다 — 그리는 것은 없다 */
export function PageTitle({ name }: { name?: string | null }) {
  useEffect(() => { document.title = pageTitle(name); }, [name]);
  return null;
}

/** <Navigate replace> 대신 */
export function navigate(to: string, { replace = false } = {}) {
  if (replace) window.location.replace(`#${to}`);
  else window.location.hash = to;
}
