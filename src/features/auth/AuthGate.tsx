/**
 * 로그인 관문: /auth/callback 처리 → 세션 확인 → 내 프로필(승인 상태) → 승인됐으면 앱.
 * mock 모드(useAuth() = null)면 그냥 지나간다.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../data/DataProvider';
import { CALLBACK_PATH, type AuthService } from '../../data/auth';
import type { Profile } from '../../types/auth';
import { Button } from '../../ui';
import { LoginScreen } from './LoginScreen';
import { PendingScreen } from './PendingScreen';
import './auth.css';

type State =
  | { kind: 'loading' }
  | { kind: 'signed-out'; notice?: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; profile: Profile };

// StrictMode가 effect를 두 번 불러도 코드 교환은 한 번만 (같은 code를 두 번 쓰면 실패한다)
let callback: Promise<string | undefined> | null = null;
function finishCallback(auth: AuthService): Promise<string | undefined> {
  return (callback ??= (async () => {
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    const err = params.get('error_description');
    history.replaceState(null, '', '/');
    if (err) return `로그인하지 못했습니다: ${err}`;
    if (!code) return undefined;
    try {
      await auth.exchangeCode(code);
      return undefined;
    } catch (e) {
      return e instanceof Error ? e.message : '로그인하지 못했습니다.';
    }
  })());
}

export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (!auth) return <>{children}</>;
  return <Gate auth={auth}>{children}</Gate>;
}

function Gate({ auth, children }: { auth: AuthService; children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const client = useQueryClient();

  const refresh = useCallback(async (notice?: string) => {
    try {
      const session = await auth.session();
      if (!session) return setState({ kind: 'signed-out', notice });
      const profile = await auth.loadProfile();
      setState(profile ? { kind: 'ready', profile } : { kind: 'error', message: '계정 정보를 찾지 못했습니다. 잠시 뒤 다시 해 보거나 관리자에게 알려 주세요.' });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : '불러오지 못했습니다.' });
    }
  }, [auth]);

  useEffect(() => {
    let alive = true;
    const start = location.pathname === CALLBACK_PATH ? finishCallback(auth) : Promise.resolve(undefined);
    void start.then((notice) => {
      if (alive) void refresh(notice);
    });
    // 로그인·로그아웃(다른 탭 포함). 사람이 바뀌면 앞사람 데이터가 남지 않게 캐시를 비운다
    const off = auth.onChange((event) => {
      if (!alive) return;
      if (event === 'SIGNED_OUT') client.clear();
      void refresh();
    });
    return () => {
      alive = false;
      off();
    };
  }, [auth, client, refresh]);

  if (state.kind === 'loading') return <div className="auth-page"><p className="muted">불러오는 중…</p></div>;
  if (state.kind === 'signed-out') return <LoginScreen notice={state.notice} />;
  if (state.kind === 'error') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-title">문제가 생겼어요</h1>
          <p className="auth-error" role="alert">{state.message}</p>
          <div className="auth-row">
            <Button variant="primary" onClick={() => void refresh()}>다시 시도</Button>
            <Button onClick={() => void auth.signOut().then(() => refresh())}>로그아웃</Button>
          </div>
        </div>
      </div>
    );
  }
  if (state.profile.status !== 'approved') return <PendingScreen profile={state.profile} onRefresh={() => refresh()} />;
  return <>{children}</>;
}
