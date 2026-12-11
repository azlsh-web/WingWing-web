/** 로그인·계정 (8주차 client의 services/authApi.js). 로그인은 구글(Supabase OAuth)만, 로그아웃은 Supabase Auth SDK, 나머지는 Express.
 * 이메일·비밀번호 가입·로그인은 없앴다 (docs/SECURITY.md) — 되살리려면 Lead 결정 + DECISIONS.md */
import type { AppUser, AuthProviders } from '../types/auth';
import api, { publicApi } from './api';
import { requireSupabase } from '../config/supabase';

type Data<T> = { success?: boolean; data: T };

export const authAPIService = {
  getProviders: async () => publicApi.get<Data<AuthProviders>>('/api/auth/providers'),
  logout: async () => {
    const auth = requireSupabase().auth;
    // [이론: 로그아웃·철회] local = 현재 세션. 이미 발급된 액세스 토큰은 만료 전까지 유효할 수 있다 —
    // 그래서 세션을 지우기 전에 서버에 먼저 알려, 서버가 이 토큰을 만료 전이라도 거부하게 한다 (POST /api/auth/logout).
    // 서버가 잠들어 있거나 끊겨도 로그아웃은 된다: 3초만 기다리고 실패는 넘긴다
    const token = (await auth.getSession()).data.session?.access_token;
    if (token) await api.post<void>('/api/auth/logout', undefined, { token, timeoutMs: 3000 }).catch(() => undefined);
    const { error } = await auth.signOut({ scope: 'local' });
    if (error) throw error;
  },
  getCurrentUser: async () => api.get<Data<{ user: AppUser }>>('/api/auth/me'),
  getAllUsers: async () => api.get<Data<{ users: AppUser[] }>>('/api/users/all'),
  // 미리 승인 명단: 이 이메일로 처음 로그인하면 신청·승인 없이 바로 열람
  getInvites: async () => api.get<Data<{ invites: { email: string; note?: string; createdAt: string }[] }>>('/api/users/invites'),
  addInvites: async (emails: string[]) => api.post<Data<{ invites: { email: string; note?: string; createdAt: string }[] }>>('/api/users/invites', { emails }),
  removeInvite: async (email: string) => api.delete<{ success: boolean }>(`/api/users/invites/${encodeURIComponent(email)}`),
  changeUserType: async (userId: string, userType: 'user' | 'admin') => api.put<Data<{ user: AppUser }>>(`/api/users/${userId}/type`, { userType }),
  updateProfile: async (payload: { name?: string; avatar?: string; nickname?: string; prefs?: AppUser['prefs'] }) => api.put<Data<{ user: AppUser }>>('/api/users/profile', payload),
  deactivateAccount: async () => api.delete<{ success: boolean; message: string }>('/api/users/account'),
  socialLogin: async (provider: 'google' | 'custom:naver') => {
    if (!['google', 'custom:naver'].includes(provider)) throw new Error('지원하지 않는 로그인 방식입니다.');
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider: provider as 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  },
};
