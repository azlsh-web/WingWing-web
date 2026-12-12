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

// ── 나가기 전 확인: 일하는 중인 화면(🪄 파일 올리기 · zip 만들기)이 단다.
//    왼쪽 줄 🏠 · ⚙ 안 요금제 · 관리자 화면처럼 어느 화면에서든 다른 주소로 가는 길은 모두 navigate를 지나니, 여기서 한 번 묻는다 (2026-12-12)
let leaveAsk: string | null = null;
/** ask를 단다 — 돌려준 함수로 뗀다 (그사이 다른 화면이 새로 달았으면 그것은 두고) */
export function holdLeave(ask: string): () => void {
  leaveAsk = ask;
  return () => { if (leaveAsk === ask) leaveAsk = null; };
}
/** on인 동안 navigate가 다른 주소로 가기 전에 ask로 묻는다 (한 화면만 단다 — 마지막에 단 것이 이긴다) */
export function useLeaveGuard(on: boolean, ask: string) {
  useEffect(() => (on ? holdLeave(ask) : undefined), [on, ask]);
}
/** 나가도 되는가 — 확인할 것이 없으면 바로 예, 있으면 한 번 묻는다 */
export const canLeave = () => !leaveAsk || window.confirm(leaveAsk);
/** 이미 물었으면 다시 묻지 않고 간다 (화면 안 나가기 버튼이 먼저 물은 뒤 navigate를 부를 때) */
export function leaveThen(go: () => void) {
  if (!canLeave()) return;
  const ask = leaveAsk;
  leaveAsk = null;
  try { go(); } finally { if (leaveAsk === null) leaveAsk = ask; }
}

/** <Navigate replace> 대신. 나가기 전 확인(useLeaveGuard)이 걸려 있으면 먼저 묻고, 아니라고 하면 가지 않는다 */
export function navigate(to: string, { replace = false } = {}) {
  if (!canLeave()) return;
  if (replace) window.location.replace(`#${to}`);
  else window.location.hash = to;
}
