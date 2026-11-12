/**
 * 인증·권한 미들웨어 (강의 8주차 구조): isAuthenticated → requireApproved → requireAdmin
 * - 토큰이 없거나 무효 → 401, 로그인했지만 권한이 없음 → 403
 */
import type { RequestHandler } from 'express';
import { HttpError } from '../errors.js';
import type { AuthContext, ProfileRow, Repo } from '../types.js';

export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

export async function getProfile(repo: Repo, userId: string): Promise<ProfileRow | null> {
  return ((await repo.find('profiles', { id: userId }))[0] as ProfileRow | undefined) ?? null;
}

export function createAuthMiddleware(repo: Repo) {
  /** 토큰 확인(getUser) → profiles 조회 → req.auth */
  const isAuthenticated: RequestHandler = async (req, _res, next) => {
    const token = bearerToken(req.header('authorization'));
    if (!token) throw new HttpError(401, 'unauthenticated', '로그인이 필요합니다.');
    const user = await repo.verifyToken(token);
    if (!user) throw new HttpError(401, 'invalid_token', '로그인이 만료됐습니다. 다시 로그인해 주세요.');
    const profile = await getProfile(repo, user.id);
    if (!profile) throw new HttpError(403, 'no_profile', '계정 정보를 찾지 못했습니다. 관리자에게 문의해 주세요.');
    const auth: AuthContext = { id: user.id, email: user.email ?? profile.email, role: profile.role, status: profile.status };
    req.auth = auth;
    next();
  };

  /** 승인된 사용자만 (관리자도 승인된 상태여야 한다) */
  const requireApproved: RequestHandler = (req, _res, next) => {
    const auth = need(req.auth);
    if (auth.status !== 'approved') {
      throw new HttpError(403, auth.status === 'rejected' ? 'rejected' : 'pending', auth.status === 'rejected' ? '가입이 거절됐습니다.' : '관리자 승인을 기다리고 있어요.');
    }
    next();
  };

  const requireAdmin: RequestHandler = (req, _res, next) => {
    const auth = need(req.auth);
    if (auth.role !== 'admin' || auth.status !== 'approved') throw new HttpError(403, 'not_admin', '관리자만 할 수 있습니다.');
    next();
  };

  return { isAuthenticated, requireApproved, requireAdmin };
}

export type Guards = ReturnType<typeof createAuthMiddleware>;

/** isAuthenticated 뒤에서만 쓴다 — 순서를 잘못 붙이면 401로 막는다 */
export function need(auth: AuthContext | undefined): AuthContext {
  if (!auth) throw new HttpError(401, 'unauthenticated', '로그인이 필요합니다.');
  return auth;
}
