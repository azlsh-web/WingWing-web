/** 옛 배포 조각을 못 받았을 때 한 번 새로고침 — CrashGuard(Crash.tsx)와 main.tsx가 쓴다 */
const KEY = 'ww-reloaded-at';

/** 옛 배포의 조각 파일을 못 받은 오류인가 (브라우저마다 글이 다르다) */
export function isChunkError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS|module script.*MIME/i.test(m);
}

/** 10초 안에 이미 새로고침했으면 또 하지 않는다 — 계속 실패할 때 새로고침이 끝없이 돌지 않게 */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 10_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** Vite가 조각 받기에 실패했다고 알릴 때 (main.tsx에서 한 번 켠다) */
export function watchNewDeploy() {
  window.addEventListener('vite:preloadError', (e) => {
    if (reloadOnce()) e.preventDefault();
  });
}
