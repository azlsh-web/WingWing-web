/** 관리자: 가입 승인·거절 (강의의 제보 승인 흐름) */
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { ProfileRow, Repo } from '../types.js';
import { idParam, parse } from './validate.js';

export function adminRoutes(repo: Repo, { isAuthenticated, requireAdmin }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireAdmin);

  r.get('/access-requests', async (req, res) => {
    const status = parse(z.enum(['pending', 'approved', 'rejected', 'all']).default('pending'), req.query.status, '상태');
    const rows = (await repo.find('profiles', status === 'all' ? {} : { status }, { order: [{ col: 'created_at', ascending: false }] })) as ProfileRow[];
    // 예전 익명 로그인으로 생긴 행(이메일 없음)은 가입 요청이 아니다
    res.json({ requests: rows.filter((p) => p.email) });
  });

  // 승인·거절은 DB 함수 하나(한 트랜잭션): 관리자 확인 + 현재 상태 확인, 같은 요청이 두 번 와도 한 번만 바뀐다(changed: false)
  const decisions = [['approve', 'approved'], ['reject', 'rejected']] as const;
  for (const [path, decision] of decisions) {
    r.post(`/users/:id/${path}`, async (req, res) => {
      const auth = need(req.auth);
      const userId = idParam(req.params.id);
      if (userId === auth.id) throw new HttpError(400, 'bad_request', '자기 계정은 승인·거절할 수 없습니다.');
      const result = await repo.rpc('review_access_request', { p_reviewer_id: auth.id, p_user_id: userId, p_decision: decision });
      res.json(result);
    });
  }

  return r;
}
