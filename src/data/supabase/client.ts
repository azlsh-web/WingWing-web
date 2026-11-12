/**
 * 브라우저의 Supabase 클라이언트 — 앱 전체에 하나만 (StrictMode가 두 번 불러도 로그인 상태가 둘 생기지 않게).
 * 공개(publishable) 키만 쓴다. API 모드에서는 로그인에만 쓰고 업무 데이터는 Express API로 간다.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key) throw new Error('.env.local에 VITE_SUPABASE_URL과 VITE_SUPABASE_PUBLISHABLE_KEY가 없습니다.');
  // PKCE: 구글·이메일 확인 뒤 /auth/callback?code=... 로 돌아오면 exchangeCodeForSession으로 직접 바꾼다
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, flowType: 'pkce', detectSessionInUrl: false },
  });
  return client;
}

/** 지금 로그인한 사람의 access token. 없으면 null */
export async function accessToken(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}
