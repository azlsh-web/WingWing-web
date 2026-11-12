/**
 * 로그인 서비스 (D1). Supabase Auth로 로그인만 하고, "누구인가(profiles)"는 Express API에서 받는다.
 * - 구글: signInWithOAuth → 구글 → /auth/callback?code=… → exchangeCodeForSession
 * - 이메일: 비밀번호 로그인 / 가입(확인 메일의 링크도 /auth/callback으로)
 * 화면(src/features/auth)은 이 객체만 쓴다. 지금 프로필은 작은 저장소로 두어 데이터 포트·화면이 함께 본다.
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../types/auth';
import { ApiError, type Api } from './http/api';
import { fromRow } from './supabase/rows';

export const CALLBACK_PATH = '/auth/callback';

export type AuthService = ReturnType<typeof createAuthService>;

export function createAuthService(sb: SupabaseClient, api: Api | null) {
  let profile: Profile | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((f) => f());

  const redirectTo = () => `${location.origin}${CALLBACK_PATH}`;
  const fail = (what: string, e: { message: string } | null) => {
    if (e) throw new Error(`${what}: ${koreanAuthError(e.message)}`);
  };

  return {
    /** 관리자 승인 화면·과목 공개는 Express API가 있어야 한다 */
    hasApi: api !== null,
    api,

    async session(): Promise<Session | null> {
      return (await sb.auth.getSession()).data.session;
    },
    /** 로그인·로그아웃·계정 바뀜만 알린다 (토큰 새로 고침·처음 상태는 화면을 다시 그릴 필요가 없다) */
    onChange(f: (event: 'SIGNED_IN' | 'SIGNED_OUT' | 'USER_UPDATED', session: Session | null) => void): () => void {
      const { data } = sb.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') f(event, session);
      });
      return () => data.subscription.unsubscribe();
    },

    async signInWithGoogle() {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
      fail('구글 로그인', error);
    },
    async signInWithEmail(email: string, password: string) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      fail('로그인', error);
    },
    /** 가입. 이메일 확인을 켜 두면 세션 없이 끝나고 메일 링크로 돌아온다 → needsConfirm */
    async signUpWithEmail(email: string, password: string, displayName: string): Promise<{ needsConfirm: boolean }> {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo(), data: { full_name: displayName } } });
      fail('가입', error);
      return { needsConfirm: !data.session };
    },
    /** /auth/callback?code=… 에서 부른다 */
    async exchangeCode(code: string) {
      const { error } = await sb.auth.exchangeCodeForSession(code);
      fail('로그인 마무리', error);
    },
    async signOut() {
      await sb.auth.signOut();
      profile = null;
      emit();
    },

    /** 내 프로필을 새로 읽는다. API가 없으면(VITE_DATA_SOURCE=supabase) profiles를 직접 읽는다(RLS: 본인 행만) */
    async loadProfile(): Promise<Profile | null> {
      if (api) {
        try {
          profile = await api.me();
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) profile = null;
          else throw e;
        }
      } else {
        const { data: s } = await sb.auth.getSession();
        const res = s.session ? await sb.from('profiles').select('*').eq('id', s.session.user.id).maybeSingle() : { data: null, error: null };
        if (res.error) throw new Error(`계정 정보: ${res.error.message}`);
        profile = res.data ? fromRow<Profile>(res.data as Record<string, unknown>) : null;
      }
      emit();
      return profile;
    },
    profile: () => profile,
    subscribe(f: () => void): () => void {
      listeners.add(f);
      return () => listeners.delete(f);
    },
  };
}

/** Supabase Auth 영어 오류 중 자주 나오는 것만 한국어로 */
export function koreanAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return '이메일 또는 비밀번호가 맞지 않습니다.';
  if (m.includes('email not confirmed')) return '메일함의 확인 링크를 먼저 눌러 주세요.';
  if (m.includes('already registered')) return '이미 가입한 이메일입니다. 로그인해 주세요.';
  if (m.includes('password should be at least')) return '비밀번호는 6자 이상이어야 합니다.';
  if (m.includes('provider is not enabled')) return '이 로그인 방법이 아직 켜져 있지 않습니다. 관리자에게 알려 주세요.';
  if (m.includes('rate limit')) return '잠시 뒤 다시 해 주세요(요청이 너무 많습니다).';
  return message;
}
