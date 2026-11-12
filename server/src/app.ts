/** Express 앱 조립. 저장소(Supabase)를 밖에서 받아 테스트에서는 메모리 저장소를 넣는다 */
import cors from 'cors';
import express from 'express';
import { errorHandler, HttpError } from './errors.js';
import { createAuthMiddleware } from './middlewares/auth.js';
import { adminRoutes } from './routes/admin.js';
import { adminContentRoutes } from './routes/adminContent.js';
import { adminFileRoutes } from './routes/adminFiles.js';
import { authRoutes } from './routes/auth.js';
import { subjectRoutes } from './routes/subjects.js';
import type { Repo } from './types.js';

export function createApp(repo: Repo, opts: { clientUrls: string[] }) {
  const app = express();
  app.disable('x-powered-by');
  // 쿠키를 쓰지 않고 Authorization 헤더로만 → credentials 필요 없음
  app.use(cors({ origin: opts.clientUrls, allowedHeaders: ['Authorization', 'Content-Type'], methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
  // 🪄 반영(apply_plan)·교재 쪽 글자(materials.pages)가 크다
  app.use(express.json({ limit: '25mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  const guards = createAuthMiddleware(repo);
  app.use('/api/auth', authRoutes(repo, guards));
  app.use('/api/admin', adminRoutes(repo, guards));
  app.use('/api/admin', adminContentRoutes(repo, guards));
  app.use('/api/admin', adminFileRoutes(repo, guards));
  app.use('/api', subjectRoutes(repo, guards));

  app.use((_req, _res, next) => next(new HttpError(404, 'not_found', '없는 주소입니다.')));
  app.use(errorHandler);
  return app;
}
