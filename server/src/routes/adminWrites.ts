/**
 * 2단계: 관리자 쓰기. 콘텐츠 모양(schema.ts)이 바뀌어도 서버를 고치지 않게 "얇게" 감싼다.
 * - RPC: 허락한 DB 함수(apply_plan 등)에 본문을 그대로 넘긴다. 병합 규칙·검사는 DB 함수와 src/core에 있다
 * - 행: 허락한 표에 넣기·고치기·지우기·읽기. 열 모양은 보지 않는다(이름 형식만)
 * - 파일: 서명 업로드 URL을 주고, 브라우저가 Storage에 직접 올린다(45MB 원본을 서버로 거치지 않게)
 * 모두 사용자 토큰으로 부른다 → is_subject_owner·is_admin RLS가 "내 과목만"을 다시 막는다.
 */
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { Services } from '../types.js';
import { parse } from './validate.js';

/** 관리자가 쓸 수 있는 DB 함수 — 새 함수를 쓰려면 여기에 더한다 */
export const ADMIN_RPCS = new Set(['apply_plan', 'undo_apply_job', 'delete_node', 'save_revision', 'create_postit']);
/** 관리자가 직접 다루는 콘텐츠 표 — 사용자 기록·profiles는 없다 */
export const ADMIN_TABLES = new Set([
  'subjects', 'exams', 'class_events', 'nodes', 'content_blocks', 'block_revisions', 'quizzes', 'quiz_nodes',
  'materials', 'assets', 'lecture_sessions', 'ai_apply_jobs', 'prompt_requests',
]);

const ident = /^[a-z_][a-z0-9_]{0,62}$/;
const row = z.record(z.string().regex(ident), z.unknown());
const select = z.string().regex(/^[a-z0-9_, ]{1,500}$|^\*$/).optional();
const pathSchema = z.string().min(1).max(500).refine((p) => !p.includes('..') && !p.startsWith('/'), '경로');

function table(name: unknown): string {
  const t = String(name);
  if (!ADMIN_TABLES.has(t)) throw new HttpError(400, 'bad_request', `다룰 수 없는 표입니다: ${t}`);
  return t;
}

export function adminWriteRoutes(services: Services, { isAuthenticated, requireAdmin }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireAdmin);
  const db = (token: string) => services.forAdmin(token);

  r.post('/rpc/:fn', async (req, res) => {
    const auth = need(req.auth);
    const fn = String(req.params.fn);
    if (!ADMIN_RPCS.has(fn)) throw new HttpError(400, 'bad_request', `부를 수 없는 함수입니다: ${fn}`);
    const args = parse(row, req.body ?? {}, '함수 인자');
    res.json({ data: await db(auth.token).rpc(fn, args) });
  });

  // 읽기: ?col=값 (같음), order=col 또는 col.desc, select=열,열
  r.get('/rows/:table', async (req, res) => {
    const auth = need(req.auth);
    const t = table(req.params.table);
    const { order, select: sel, ...rest } = req.query as Record<string, string | undefined>;
    const filters = Object.entries(rest).map(([k, v]) => {
      if (!ident.test(k) || typeof v !== 'string') throw new HttpError(400, 'bad_request', `거르기 칸이 올바르지 않습니다: ${k}`);
      return [k, v] as const;
    });
    const orders = (order ?? '').split(',').filter(Boolean).map((o) => {
      const [col, dir] = o.split('.');
      if (!col || !ident.test(col) || (dir && dir !== 'asc' && dir !== 'desc')) throw new HttpError(400, 'bad_request', `정렬이 올바르지 않습니다: ${o}`);
      return { col, ascending: dir !== 'desc' };
    });
    res.json({ rows: await db(auth.token).select(t, { filters, orders, select: parse(select, sel, '열') }) });
  });

  // 넣기 (upsert면 같은 키를 덮어쓴다)
  r.post('/rows/:table', async (req, res) => {
    const auth = need(req.auth);
    const t = table(req.params.table);
    const body = parse(z.object({ rows: z.union([row, z.array(row).min(1).max(1000)]), upsert: z.boolean().optional(), select }), req.body, '넣기');
    const rows = Array.isArray(body.rows) ? body.rows : [body.rows];
    res.status(201).json({ rows: await db(auth.token).insert(t, rows, { upsert: body.upsert ?? false, select: body.select }) });
  });

  r.patch('/rows/:table/:id', async (req, res) => {
    const auth = need(req.auth);
    const t = table(req.params.table);
    const patch = parse(row, req.body, '고치기');
    if ('id' in patch || 'owner_id' in patch) throw new HttpError(400, 'bad_request', 'id·owner_id는 바꿀 수 없습니다.');
    const updated = await db(auth.token).update(t, String(req.params.id), patch);
    if (!updated) throw new HttpError(404, 'not_found', '찾지 못했거나 내 것이 아닙니다.');
    res.json({ row: updated });
  });

  r.delete('/rows/:table/:id', async (req, res) => {
    const auth = need(req.auth);
    await db(auth.token).remove(table(req.params.table), String(req.params.id));
    res.status(204).end();
  });

  // 파일: 경로 첫 폴더(과목 id)가 내 과목이어야 한다
  async function ownPaths(adminId: string, token: string, paths: string[]) {
    const subjects = new Set(paths.map((p) => p.split('/')[0] ?? ''));
    for (const s of subjects) {
      if (!(await db(token).ownsSubject(s, adminId))) throw new HttpError(403, 'forbidden', '내 과목의 파일이 아닙니다.');
    }
  }

  r.post('/storage/upload-url', async (req, res) => {
    const auth = need(req.auth);
    const { path, upsert } = parse(z.object({ path: pathSchema, upsert: z.boolean().optional() }), req.body, '올릴 곳');
    await ownPaths(auth.id, auth.token, [path]);
    res.json(await db(auth.token).uploadUrl(path, upsert ?? false));
  });

  r.post('/storage/remove', async (req, res) => {
    const auth = need(req.auth);
    const { paths } = parse(z.object({ paths: z.array(pathSchema).max(1000) }), req.body, '지울 파일');
    if (paths.length) {
      await ownPaths(auth.id, auth.token, paths);
      await db(auth.token).removeFiles(paths);
    }
    res.status(204).end();
  });

  return r;
}
