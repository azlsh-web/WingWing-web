import { Router } from 'express';
import { getProfile, need, type Guards } from '../middlewares/auth.js';
import type { Repo } from '../types.js';

/** GET /api/auth/me — 승인 전이어도 자기 상태는 볼 수 있다(승인 대기 화면) */
export function authRoutes(repo: Repo, { isAuthenticated }: Guards) {
  const r = Router();
  r.get('/me', isAuthenticated, async (req, res) => {
    const auth = need(req.auth);
    res.json({ profile: await getProfile(repo, auth.id) });
  });
  return r;
}
