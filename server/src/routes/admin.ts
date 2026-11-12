/** 관리자: 가입 승인·거절, 과목 공개 켜기·끄기 */
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { Services } from '../types.js';
import { idParam, parse } from './validate.js';

export function adminRoutes(services: Services, { isAuthenticated, requireAdmin }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireAdmin);

  r.get('/access-requests', async (req, res) => {
    const status = parse(z.enum(['pending', 'approved', 'rejected', 'all']).default('pending'), req.query.status, '상태');
    res.json({ requests: await services.listAccessRequests(status) });
  });

  // 같은 요청이 두 번 와도 DB 함수가 한 번만 바꾸고, 두 번째는 changed: false로 그대로 돌려준다
  const decisions = [['approve', 'approved'], ['reject', 'rejected']] as const;
  for (const [path, decision] of decisions) {
    r.post(`/users/:id/${path}`, async (req, res) => {
      const auth = need(req.auth);
      const userId = idParam(req.params.id);
      if (userId === auth.id) throw new HttpError(400, 'bad_request', '자기 계정은 승인·거절할 수 없습니다.');
      res.json(await services.reviewAccess(auth.id, userId, decision));
    });
  }

  r.patch('/subjects/:id', async (req, res) => {
    const auth = need(req.auth);
    const { published } = parse(z.object({ published: z.boolean() }), req.body, '과목 공개');
    const subject = await services.setPublished(auth.id, idParam(req.params.id), published);
    if (!subject) throw new HttpError(404, 'not_found', '내 과목에서 찾지 못했습니다.');
    res.json({ subject });
  });

  return r;
}
