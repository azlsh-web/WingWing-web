/**
 * Supabase 연결 두 가지
 * - admin (secret 키): 토큰 확인, profiles 조회, 승인 함수, 과목 공개. RLS를 건너뛰므로 여기서만 쓴다
 * - forUser(token) (공개 키 + 사용자 토큰): 과목 읽기·자기 기록. RLS가 그대로 걸린다
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../config/env.js';
import { fromDbError } from '../errors.js';
import type { AccessStatus, AdminData, ProfileRow, Services, UserData } from '../types.js';

type Row = Record<string, unknown>;
const BUCKET = 'assets';
const URL_TTL = 60 * 60;
const noSession = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

function ok<T>(res: { data: T; error: { code?: string; message: string } | null }, what: string): T {
  if (res.error) throw fromDbError(res.error, what);
  return res.data;
}

function userData(sb: SupabaseClient): UserData {
  return {
    async listSubjects({ ownerId, publishedOnly }) {
      let q = sb.from('subjects').select('*');
      if (ownerId) q = q.eq('owner_id', ownerId);
      if (publishedOnly) q = q.eq('published', true);
      return ok(await q.order('sort_order', { nullsFirst: false }).order('created_at'), '과목 목록') as Row[];
    },
    async getSnapshot(subjectId) {
      return ok(await sb.rpc('get_snapshot', { p_subject_id: subjectId }), '과목 불러오기') as Row | null;
    },
    async signFile(path, download) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, URL_TTL, download ? { download } : undefined);
      return error || !data ? null : data.signedUrl;
    },
    async listMarks(subjectId) {
      return ok(await sb.from('text_marks').select('*').eq('subject_id', subjectId), '펜 표시 불러오기') as Row[];
    },
    async addMark(row) {
      return ok(await sb.from('text_marks').insert(row).select().single(), '펜 표시 저장') as Row;
    },
    async deleteMarks(ids) {
      if (ids.length) ok(await sb.from('text_marks').delete().in('id', ids), '펜 표시 지우기');
    },
    async addAttempt(row) {
      return ok(await sb.from('quiz_attempts').insert(row).select().single(), '풀이 저장') as Row;
    },
    async saveQuizState(row) {
      // 안 보낸 칸은 이전 값을 지킨다
      const prev = ok(await sb.from('quiz_user_state').select('*').eq('user_id', row.user_id as string).eq('quiz_id', row.quiz_id as string).maybeSingle(), '메모 불러오기') as Row | null;
      const next = {
        user_id: row.user_id,
        quiz_id: row.quiz_id,
        bookmarked: row.bookmarked ?? prev?.bookmarked ?? false,
        feedback_memo: row.feedback_memo !== undefined ? row.feedback_memo : (prev?.feedback_memo ?? null),
        updated_at: new Date().toISOString(),
      };
      return ok(await sb.from('quiz_user_state').upsert(next).select().single(), '메모 저장') as Row;
    },
    async listNotes(subjectId) {
      return ok(await sb.from('user_notes').select('*').eq('subject_id', subjectId).order('created_at'), '포스트잇 불러오기') as Row[];
    },
    async createNote(row) {
      return ok(await sb.from('user_notes').insert(row).select().single(), '포스트잇 저장') as Row;
    },
    async updateNote(id, markdown) {
      return ok(await sb.from('user_notes').update({ markdown, updated_at: new Date().toISOString() }).eq('id', id).select().maybeSingle(), '포스트잇 고치기') as Row | null;
    },
    async deleteNote(id) {
      ok(await sb.from('user_notes').delete().eq('id', id), '포스트잇 지우기');
    },
  };
}

function adminData(sb: SupabaseClient): AdminData {
  return {
    async rpc(fn, args) {
      return ok(await sb.rpc(fn, args), fn);
    },
    async select(table, { filters, orders, select }) {
      let q = sb.from(table).select(select ?? '*');
      for (const [col, val] of filters) q = q.eq(col, val);
      for (const o of orders) q = q.order(o.col, { ascending: o.ascending });
      return ok(await q, `${table} 읽기`) as unknown as Row[];
    },
    async insert(table, rows, { upsert, select }) {
      const q = upsert ? sb.from(table).upsert(rows) : sb.from(table).insert(rows);
      return ok(await q.select(select ?? '*'), `${table} 저장`) as unknown as Row[];
    },
    async update(table, id, patch) {
      return ok(await sb.from(table).update(patch).eq('id', id).select().maybeSingle(), `${table} 고치기`) as Row | null;
    },
    async remove(table, id) {
      ok(await sb.from(table).delete().eq('id', id), `${table} 지우기`);
    },
    async ownsSubject(subjectId, adminId) {
      const row = ok(await sb.from('subjects').select('id').eq('id', subjectId).eq('owner_id', adminId).maybeSingle(), '과목 확인');
      return row !== null;
    },
    async uploadUrl(path, upsert) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path, { upsert });
      if (error || !data) throw fromDbError({ message: error?.message ?? '업로드 주소를 만들지 못했습니다.' }, '파일 올리기');
      return data;
    },
    async removeFiles(paths) {
      const { error } = await sb.storage.from(BUCKET).remove(paths);
      if (error) throw fromDbError(error, '파일 지우기');
    },
  };
}

export function createSupabaseServices(env: Env): Services {
  const admin = createClient(env.supabaseUrl, env.secretKey, { auth: noSession });
  const asUser = (token: string) =>
    createClient(env.supabaseUrl, env.publishableKey, { auth: noSession, global: { headers: { Authorization: `Bearer ${token}` } } });

  return {
    async verifyToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return null;
      return { id: data.user.id, email: data.user.email ?? null };
    },

    async getProfile(userId) {
      return ok(await admin.from('profiles').select('*').eq('id', userId).maybeSingle(), '계정 정보') as ProfileRow | null;
    },

    forUser: (token) => userData(asUser(token)),
    forAdmin: (token) => adminData(asUser(token)),

    async listAccessRequests(status: AccessStatus | 'all') {
      let q = admin.from('profiles').select('*');
      if (status !== 'all') q = q.eq('status', status);
      // 익명 계정(이메일 없음)은 가입 요청이 아니다 — 예전 익명 로그인으로 생긴 행
      return ok(await q.not('email', 'is', null).order('created_at', { ascending: false }), '가입 요청') as ProfileRow[];
    },

    async reviewAccess(reviewerId, userId, decision) {
      const res = ok(
        await admin.rpc('review_access_request', { p_reviewer_id: reviewerId, p_user_id: userId, p_decision: decision }),
        decision === 'approved' ? '승인' : '거절',
      ) as { profile: ProfileRow; changed: boolean };
      return res;
    },

    async setPublished(adminId, subjectId, published) {
      return ok(
        await admin.from('subjects').update({ published }).eq('id', subjectId).eq('owner_id', adminId).select().maybeSingle(),
        '과목 공개',
      ) as Row | null;
    },
  };
}
