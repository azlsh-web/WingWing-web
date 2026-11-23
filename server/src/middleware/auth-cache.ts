import { createHash } from "node:crypto";
import type { AppUser } from "../types/auth.types";

/**
 * 로그인 확인 결과를 토큰이 만료될 때까지 기억한다 (2026-11-23, 누를 때마다 느리던 문제).
 * 확인 한 번에 Supabase를 3~4번 차례로 부르던 것을, 같은 토큰이면 다시 부르지 않는다.
 * - 권한이 바뀌는 API(승인·관리자 지정·비활성화·명단 추가·프로필 수정)는 clearAuthCache()로 바로 잊는다.
 * - 서버 밖(스크립트·대시보드)에서 바꾼 권한은 토큰이 만료될 때(최대 MAX_MS) 반영된다.
 */
const MAX_MS = 60 * 60 * 1000; // Supabase 액세스 토큰 기본 수명(1시간)보다 길게 기억하지 않는다
const FALLBACK_MS = 5 * 60 * 1000; // 만료 시각을 못 읽으면 짧게
const MAX_ENTRIES = 2000;

type Entry = { user: Promise<AppUser>; until: number };
const cache = new Map<string, Entry>();

// 토큰 원문은 메모리에도 두지 않는다
const keyOf = (token: string) => createHash("sha256").update(token).digest("base64url");

/** JWT 본문의 exp(초). 서명 검증은 Supabase가 이미 했으므로 여기서는 기억할 시간만 정한다 */
function expiresAt(token: string, now: number): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp === "number") return Math.min(payload.exp * 1000, now + MAX_MS);
  } catch {
    // 형식이 이상하면 짧게 기억
  }
  return now + FALLBACK_MS;
}

function prune(now: number) {
  for (const [k, e] of cache) if (e.until <= now) cache.delete(k);
  // 그래도 많으면 오래된 것부터 (Map은 넣은 순서)
  while (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
}

/**
 * 기억한 결과가 있으면 그것을, 없으면 load()로 확인하고 기억한다.
 * 동시에 들어온 같은 토큰의 요청은 확인 한 번을 함께 기다린다. 실패(401·403 등)는 기억하지 않는다.
 */
export async function cachedAuth(token: string, load: () => Promise<AppUser>, now = Date.now()): Promise<{ user: AppUser; hit: boolean }> {
  const key = keyOf(token);
  const found = cache.get(key);
  if (found && found.until > now) return { user: { ...(await found.user) }, hit: true };
  prune(now);
  const user = load();
  cache.set(key, { user, until: expiresAt(token, now) });
  try {
    return { user: { ...(await user) }, hit: false };
  } catch (e) {
    if (cache.get(key)?.user === user) cache.delete(key);
    throw e;
  }
}

/** 권한·프로필이 바뀌면 부른다. 드문 일이라 전부 잊는다 (누구 것인지 고르다 빠뜨리는 것보다 안전) */
export function clearAuthCache() {
  cache.clear();
}
