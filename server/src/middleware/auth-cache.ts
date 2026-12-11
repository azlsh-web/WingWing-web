import { createHash } from "node:crypto";
import type { AppUser } from "../types/auth.types";

/**
 * 로그인 확인 결과를 토큰이 만료될 때까지 기억한다 (2026-11-23, 누를 때마다 느리던 문제).
 * 확인 한 번에 Supabase를 3~4번 차례로 부르던 것을, 같은 토큰이면 다시 부르지 않는다.
 * - 권한이 바뀌는 API(승인·관리자 지정·비활성화·명단 추가·프로필 수정)는 clearAuthCache()로 바로 잊는다.
 * - 서버 밖(스크립트·대시보드)에서 바꾼 권한은 토큰이 만료될 때(최대 MAX_MS) 반영된다.
 * - 로그아웃한 토큰은 revokeToken()으로 기억을 지우고 만료까지 거부 목록에 둔다 (2026-12-11).
 */
const MAX_MS = 60 * 60 * 1000; // Supabase 액세스 토큰 기본 수명(1시간)보다 길게 기억하지 않는다
const FALLBACK_MS = 5 * 60 * 1000; // 만료 시각을 못 읽으면 짧게
const MAX_ENTRIES = 2000;

type Entry = { user: Promise<AppUser>; until: number };
const cache = new Map<string, Entry>();

// 토큰 원문은 메모리에도 두지 않는다
const keyOf = (token: string) => createHash("sha256").update(token).digest("base64url");

/** JWT 본문의 exp(밀리초). 못 읽으면 null. 서명 검증은 Supabase가 이미 했으므로 여기서는 시간만 본다 */
function tokenExp(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp === "number") return payload.exp * 1000;
  } catch {
    // 형식이 이상하면 못 읽은 것으로
  }
  return null;
}
/** 확인 결과를 기억할 시각: 토큰 만료까지, 길어도 MAX_MS. 만료를 못 읽으면 짧게 */
function expiresAt(token: string, now: number): number {
  const exp = tokenExp(token);
  return exp === null ? now + FALLBACK_MS : Math.min(exp, now + MAX_MS);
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

/**
 * 로그아웃한 토큰 거부 목록 (10주차 "로그아웃 시 서버 저장소 무효화").
 * 문제: 화면이 로그아웃해도 서버는 그 토큰의 확인 결과를 만료(최대 1시간)까지 기억해, 복사해 둔 토큰이 계속 통과했다.
 * 기억만 지우면 모자란다 — Supabase가 아직 유효하다고 답하는 동안 다시 물어 다시 기억한다. 그래서 만료 시각까지 따로 거부한다.
 * 만료 뒤에는 Supabase가 거부하므로 목록에서 비운다. 메모리에 두므로 서버가 다시 켜지면 비지만,
 * 그때는 브라우저의 signOut이 지운 Supabase 세션이 두 번째 겹이다. clearAuthCache()로는 비우지 않는다.
 */
const revoked = new Map<string, number>();
export function revokeToken(token: string, now = Date.now()) {
  const key = keyOf(token);
  cache.delete(key);
  for (const [k, until] of revoked) if (until <= now) revoked.delete(k);
  // 꽉 차면 오래된 것부터 — 목록이 끝없이 자라지 않게 (등록은 확인된 토큰만 한다: auth.routes)
  while (revoked.size >= MAX_ENTRIES) revoked.delete(revoked.keys().next().value as string);
  revoked.set(key, tokenExp(token) ?? now + MAX_MS);
}
export function isRevoked(token: string, now = Date.now()): boolean {
  const key = keyOf(token);
  const until = revoked.get(key);
  if (until === undefined) return false;
  if (until > now) return true;
  revoked.delete(key);
  return false;
}
