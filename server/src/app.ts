/** Express 앱 조립. 서비스(Supabase)를 밖에서 받아 테스트에서는 가짜를 넣는다 */
import cors from 'cors';
import express from 'express';
import { errorHandler, HttpError } from './errors.js';
import { createAuthMiddleware } from './middlewares/auth.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { subjectRoutes } from './routes/subjects.js';
import type { Services } from './types.js';

export function createApp(services: Services, opts: { clientUrls: string[] }) {
  const app = express();
  app.disable('x-powered-by');
  // 쿠키를 쓰지 않고 Authorization 헤더로만 → credentials 필요 없음
  app.use(cors({ origin: opts.clientUrls, allowedHeaders: ['Authorization', 'Content-Type'], methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  const guards = createAuthMiddleware(services);
  app.use('/api/auth', authRoutes(services, guards));
  app.use('/api/admin', adminRoutes(services, guards));
  app.use('/api', subjectRoutes(services, guards));

  app.use((_req, _res, next) => next(new HttpError(404, 'not_found', '없는 주소입니다.')));
  app.use(errorHandler);
  return app;
}
