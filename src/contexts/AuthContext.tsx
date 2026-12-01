/* eslint-disable react-refresh/only-export-components -- useAuth와 Provider를 함께 제공합니다 (8주차 client와 같음) */
import { useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../config/supabase';
import { authAPIService } from '../services/authApi';
import type { AppUser } from '../types/auth';

type AuthValue = {
  user: AppUser | null;
  loading: boolean;
  authError: string;
  isAuthenticated: boolean;
  logout: () => Promise<void>;
  checkAuthStatus: () => Promise<AppUser>;
  isAdmin: () => boolean;
};

const AuthContext = createContext<AuthValue | null>(null);
export const useAuth = (): AuthValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider가 필요합니다.');
  return context;
};
const messageOf = (error: unknown) =>
  (error as { userMessage?: string })?.userMessage || (error instanceof Error ? error.message : '') || '인증 요청에 실패했습니다.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  // Supabase 설정이 없으면 확인할 세션도 없다
  const [loading, setLoading] = useState(Boolean(supabase));
  const [authError, setAuthError] = useState('');
  const queryClient = useQueryClient();

  const checkAuthStatus = useCallback(async () => {
    const response = await authAPIService.getCurrentUser();
    setUser(response.data.user);
    setAuthError('');
    return response.data.user;
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    let generation = 0;
    let previousUserId: string | undefined;
    // 이미 확인한 사람의 세션이 다시 오면(탭으로 돌아올 때·토큰 갱신) 대기 화면을 띄우지 않는다 —
    // 띄우면 ProtectedRoute가 화면을 지웠다 다시 그려 🪄 검사 결과·보던 상태가 사라졌다(2026-11-15)
    let confirmedUserId: string | undefined;
    // 처음 열 때 getSession과 onAuthStateChange(INITIAL_SESSION)가 같은 세션을 함께 넘겨 /me를 두 번 불렀다 — 같은 토큰이면 하나를 같이 기다린다
    let pending: { token: string; run: Promise<void> } | null = null;
    const applySession = (session: Session | null): Promise<void> => {
      if (session && pending?.token === session.access_token) return pending.run;
      const run = applyNow(session);
      pending = session ? { token: session.access_token, run } : null;
      // 동시에 온 것만 묶는다 — 끝난 뒤 같은 세션이 다시 오면(탭으로 돌아올 때) 예전처럼 다시 확인
      void run.finally(() => { if (pending?.run === run) pending = null; });
      return run;
    };
    const applyNow = async (session: Session | null) => {
      if (!alive) return;
      const ticket = ++generation;
      // 사람이 바뀌면 앞사람의 화면 데이터를 지운다
      if (session?.user.id !== previousUserId) {
        queryClient.clear();
        previousUserId = session?.user.id;
      }
      if (!session) {
        confirmedUserId = undefined;
        setUser(null);
        setLoading(false);
        return;
      }
      const quiet = confirmedUserId === session.user.id;
      if (!quiet) setLoading(true);
      try {
        // [이론: 인증 결과] 브라우저에 세션이 남아 있어도 그 값만으로 앱 사용자를 확정하지 않는다.
        // /me가 토큰을 검증해 확인한 사용자에 연결된 프로필을 화면의 사용자 상태로 쓴다.
        const response = await authAPIService.getCurrentUser();
        if (alive && ticket === generation) {
          setUser(response.data.user);
          setAuthError('');
          confirmedUserId = session.user.id;
        }
      } catch (error) {
        if (alive && ticket === generation) {
          setUser(null);
          setAuthError(messageOf(error));
          confirmedUserId = undefined;
        }
      } finally {
        if (alive && ticket === generation) setLoading(false);
      }
    };
    // Auth 콜백의 SDK 잠금 밖에서 프로필을 읽는다
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        void applySession(session);
      }, 0);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) {
        setAuthError(error.message);
        setLoading(false);
        return;
      }
      void applySession(data.session);
    });
    return () => {
      alive = false;
      generation++;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  // 로그인은 구글(아주대)만 — 이메일·비밀번호 로그인은 없앴다 (docs/SECURITY.md 2·3번: 비밀번호 무차별 대입·비밀번호 저장을 아예 없앤다)
  const logout = async () => {
    await authAPIService.logout();
    setUser(null);
    setAuthError('');
    // [이론: 상태 정리] 캐시 삭제는 이전 사용자의 화면 데이터를 정리하는 처리다
    queryClient.clear();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        isAuthenticated: Boolean(user),
        logout,
        checkAuthStatus,
        isAdmin: () => user?.userType === 'admin',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
