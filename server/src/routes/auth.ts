import { Router } from 'express';
import { need, type Guards } from '../middlewares/auth.js';
import type { Services } from '../types.js';

/** GET /api/auth/me — 승인 전이어도 자기 상태는 볼 수 있다(승인 대기 화면) */
export function authRoutes(services: Services, { isAuthenticated }: Guards) {
  const r = Router();
  r.get('/me', isAuthenticated, async (req, res) => {
    const auth = need(req.auth);
    const profile = await services.getProfile(auth.id);
    res.json({ profile });
  });
  return r;
}
