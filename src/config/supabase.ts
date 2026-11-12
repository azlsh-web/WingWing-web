/**
 * 브라우저 Supabase SDK — 로그인(Auth)에만 쓴다 (8주차 client의 config/supabase.js).
 * 업무 데이터는 Express API로만 간다. publishable 키만 쓴다.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const authConfigured = Boolean(url && key && !url.includes('your-project-ref') && !key.includes('replace_with'));
export const supabase: SupabaseClient | null = authConfigured
  ? createClient(url!, key!, {
      auth: {
        // [이론: 세션·보관] persistSession은 새로고침 뒤 복원을 위해 세션을 브라우저 저장소에 보관한다
        // [이론: 갱신] autoRefreshToken은 만료 전에 새 토큰을 요청한다(기존 JWT의 만료를 늘리지 않는다)
        persistSession: true,
        autoRefreshToken: true,
        // 전용 콜백 페이지(AuthCallbackHandler)가 이번 코드 교환의 결과를 직접 확인한다
        detectSessionInUrl: typeof window !== 'undefined' && window.location.pathname !== '/auth/callback',
        flowType: 'pkce',
      },
    })
  : null;
export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error('클라이언트의 Supabase URL과 Publishable key를 설정하세요.');
  return supabase;
}
