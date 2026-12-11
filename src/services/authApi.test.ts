import { afterEach, expect, it, vi } from 'vitest';

// 로그아웃 순서: 서버에 먼저 알리고(그 토큰으로) → 브라우저 세션을 지운다. 서버가 안 받아도 로그아웃은 된다
const order: string[] = [];
const signOut = vi.fn(async () => { order.push('signOut'); return { error: null }; });
const getSession = vi.fn(async () => ({ data: { session: { access_token: 'tok-1' } as { access_token: string } | null } }));
vi.mock('../config/supabase', () => {
  const supabase = { auth: { getSession: () => getSession(), signOut: () => signOut() } };
  return { supabase, requireSupabase: () => supabase, authConfigured: true };
});
import { setFetcher } from './api';
import { authAPIService } from './authApi';

afterEach(() => { order.length = 0; vi.clearAllMocks(); setFetcher((...a) => fetch(...a)); });

it('로그아웃하면 세션을 지우기 전에 서버에 그 토큰으로 알린다', async () => {
  const calls: { url: string; method?: string; auth?: string }[] = [];
  setFetcher(vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    order.push('server');
    calls.push({ url: String(url), method: init?.method, auth: (init?.headers as Record<string, string>).Authorization });
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch);
  await authAPIService.logout();
  expect(calls).toEqual([{ url: 'http://localhost:3000/api/auth/logout', method: 'POST', auth: 'Bearer tok-1' }]);
  expect(order).toEqual(['server', 'signOut']);
});
it('서버가 꺼져 있어도 로그아웃은 끝난다', async () => {
  setFetcher(vi.fn(async () => { throw new TypeError('network'); }) as unknown as typeof fetch);
  await expect(authAPIService.logout()).resolves.toBeUndefined();
  expect(signOut).toHaveBeenCalledTimes(1);
});
it('세션이 이미 없으면 서버를 부르지 않고 지우기만 한다', async () => {
  getSession.mockResolvedValueOnce({ data: { session: null } });
  const f = vi.fn();
  setFetcher(f as unknown as typeof fetch);
  await authAPIService.logout();
  expect(f).not.toHaveBeenCalled();
  expect(signOut).toHaveBeenCalledTimes(1);
});
