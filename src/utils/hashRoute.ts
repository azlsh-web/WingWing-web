/**
 * 아주 작은 해시 라우터 — 실습은 react-router-dom의 HashRouter(#/login, #/register, #/admin)를 쓴다.
 * 의존성을 더하지 않으려고 같은 주소 모양만 흉내 낸다.
 */
import { useSyncExternalStore } from 'react';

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

/** <Navigate replace> 대신 */
export function navigate(to: string, { replace = false } = {}) {
  if (replace) window.location.replace(`#${to}`);
  else window.location.hash = to;
}
