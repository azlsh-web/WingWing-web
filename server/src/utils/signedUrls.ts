import { BUCKET, getSupabase } from "../config/supabase";

/**
 * 그림 서명 URL을 반나절 동안 같은 것으로 돌려준다 (2026-12-01, 그림이 느렸다).
 * 매번 새 URL이면 브라우저가 받아 둔 그림을 못 쓰고 다시 받는다. 같은 URL이면 캐시(max-age · ETag)를 쓴다.
 * 권한 확인은 부르는 쪽이 먼저 한다 — 여기는 경로만 받는다. 파일을 바꾸면 forgetSignedUrl.
 */
const TTL_S = 24 * 60 * 60; // URL 자체의 유효 시간
const REUSE_MS = 12 * 60 * 60 * 1000; // 이만큼 지나면 새로 (남은 시간이 늘 12시간 넘게)
const MAX_ENTRIES = 20000;
const cache = new Map<string, { url: string; at: number }>();

export function forgetSignedUrl(path: string) {
  cache.delete(path);
}

/** 경로마다 서명 URL. 못 만든 경로는 빠진다. 다운로드 이름이 붙는 URL은 따로(signedOne) */
export async function signPaths(paths: string[], now = Date.now()): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const need: string[] = [];
  for (const p of new Set(paths)) {
    const hit = cache.get(p);
    if (hit && now - hit.at < REUSE_MS) out.set(p, hit.url);
    else need.push(p);
  }
  if (need.length) {
    const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrls(need, TTL_S);
    if (!error) for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) {
      out.set(d.path, d.signedUrl);
      cache.set(d.path, { url: d.signedUrl, at: now });
    }
    if (cache.size > MAX_ENTRIES) for (const [k, v] of cache) if (now - v.at >= REUSE_MS || cache.size > MAX_ENTRIES) cache.delete(k);
  }
  return out;
}

/** 원본 파일 받기(다운로드 이름 붙음) — 드물어서 기억하지 않는다 */
export async function signedOne(path: string, download: string): Promise<string> {
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrl(path, 60 * 60, { download });
  return error || !data ? "" : data.signedUrl;
}
