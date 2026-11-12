/**
 * Supabase 저장소 — secret 키 하나로 모든 DB·Storage 요청을 한다 (강의 8주차).
 * RLS를 건너뛰므로 권한 검사는 미들웨어(isAuthenticated → requireApproved → requireAdmin)와 라우트가 맡는다.
 */
import { createClient } from '@supabase/supabase-js';
import type { Env } from '../config/env.js';
import { fromDbError } from '../errors.js';
import type { Filters, Repo, Row } from '../types.js';

const BUCKET = 'assets';
const URL_TTL = 60 * 60; // 서명 URL 유효 시간(초)

function ok<T>(res: { data: T; error: { code?: string; message: string } | null }, what: string): T {
  if (res.error) throw fromDbError(res.error, what);
  return res.data;
}

/** PostgREST 거르기 빌더 중 쓰는 부분만 (열 이름을 문자열로 받으므로 supabase-js의 깊은 제네릭을 피한다) */
interface Filterable {
  eq(col: string, v: unknown): Filterable;
  in(col: string, v: readonly unknown[]): Filterable;
  is(col: string, v: null): Filterable;
}
function where<Q>(query: Q, filters: Filters): Q {
  let q = query as unknown as Filterable;
  for (const [col, v] of Object.entries(filters)) q = Array.isArray(v) ? q.in(col, v) : v === null ? q.is(col, null) : q.eq(col, v);
  return q as unknown as Q;
}

export function createSupabaseRepo(env: Env): Repo {
  const db = createClient(env.supabaseUrl, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

  return {
    async verifyToken(token) {
      const { data, error } = await db.auth.getUser(token);
      if (error || !data.user) return null;
      return { id: data.user.id, email: data.user.email ?? null };
    },

    async find(table, filters, opts = {}) {
      let q = where(db.from(table).select(opts.select ?? '*'), filters);
      for (const o of opts.order ?? []) q = q.order(o.col, { ascending: o.ascending ?? true, nullsFirst: false });
      return ok(await q, `${table} 읽기`) as unknown as Row[];
    },
    async insert(table, rows, opts = {}) {
      const q = opts.upsert ? db.from(table).upsert(rows) : db.from(table).insert(rows);
      return ok(await q.select(opts.select ?? '*'), `${table} 저장`) as unknown as Row[];
    },
    async update(table, filters, patch) {
      return ok(await where(db.from(table).update(patch), filters).select(), `${table} 고치기`) as unknown as Row[];
    },
    async remove(table, filters) {
      ok(await where(db.from(table).delete(), filters), `${table} 지우기`);
    },

    async rpc(fn, args) {
      return ok(await db.rpc(fn, args), fn);
    },
    async rpcAs(userId, fn, args) {
      return ok(await db.rpc('run_as_user', { p_user_id: userId, p_fn: fn, p_args: args }), fn);
    },

    async signUrl(path, download) {
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, URL_TTL, download ? { download } : undefined);
      return error || !data ? null : data.signedUrl;
    },
    async uploadUrl(path, upsert) {
      const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path, { upsert });
      if (error || !data) throw fromDbError({ message: error?.message ?? '업로드 주소를 만들지 못했습니다.' }, '파일 올리기');
      return { path: data.path, token: data.token };
    },
    async removeFiles(paths) {
      if (!paths.length) return;
      const { error } = await db.storage.from(BUCKET).remove(paths);
      if (error) throw fromDbError(error, '파일 지우기');
    },
  };
}
