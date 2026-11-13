/** 로그인·계정 (8주차 client의 services/authApi.js). 가입·로그인·로그아웃·비밀번호는 Supabase Auth SDK, 나머지는 Express */
import type { AppUser, AuthProviders } from '../types/auth';
import api, { publicApi } from './api';
import { requireSupabase } from '../config/supabase';

type Data<T> = { success?: boolean; data: T };

export const authAPIService = {
  getProviders: async () => publicApi.get<Data<AuthProviders>>('/api/auth/providers'),
  register: async ({ email, password, name }: { email: string; password: string; name: string }) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
    return data;
  },
  login: async ({ email, password }: { email: string; password: string }) => {
    // [이론: 계정·인증] 이메일로 계정을 지정하고 비밀번호를 증거로 제시한다. 해시·솔트 대조는 Supabase Auth가 한다
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    return data;
  },
  logout: async () => {
    // [이론: 로그아웃·철회] local = 현재 세션. 이미 발급된 액세스 토큰은 만료 전까지 유효할 수 있다
    const { error } = await requireSupabase().auth.signOut({ scope: 'local' });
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
  changePassword: async (currentPassword: string, password: string) => {
    const { error } = await requireSupabase().auth.updateUser({ current_password: currentPassword, password } as { password: string });
    if (error) throw error;
  },
  socialLogin: async (provider: 'google' | 'custom:naver') => {
    if (!['google', 'custom:naver'].includes(provider)) throw new Error('지원하지 않는 로그인 방식입니다.');
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider: provider as 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  },
};
export { api as authAPI };
