import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { HttpError } from './errors.js';
import type { AdminData, ProfileRow, Services, UserData } from './types.js';

const ADMIN = '00000000-0000-4000-8000-000000000001';
const FRIEND = '00000000-0000-4000-8000-000000000002';
const PENDING = '00000000-0000-4000-8000-000000000003';
const SUBJECT = '00000000-0000-4000-8000-0000000000aa';
const QUIZ = '00000000-0000-4000-8000-0000000000bb';

function profile(id: string, role: ProfileRow['role'], status: ProfileRow['status']): ProfileRow {
  return { id, email: `${id.slice(-1)}@x.kr`, display_name: null, role, status, reviewed_by: null, reviewed_at: null, created_at: '2026-11-12T00:00:00Z' };
}

/** 토큰 = "tok-<id>". DB 함수(review_access_request)와 같은 규칙으로 흉내 낸다 */
function fakeServices() {
  const profiles = new Map<string, ProfileRow>([
    [ADMIN, profile(ADMIN, 'admin', 'approved')],
    [FRIEND, profile(FRIEND, 'user', 'approved')],
    [PENDING, profile(PENDING, 'user', 'pending')],
  ]);
  const written: Record<string, unknown>[] = [];
  const subjects = [{ id: SUBJECT, owner_id: ADMIN, published: true }];
  let updates = 0;
  const data: UserData = {
    listSubjects: async ({ publishedOnly }) => subjects.filter((s) => !publishedOnly || s.published),
    getSnapshot: async (id) => (id === SUBJECT ? { subject: subjects[0] } : null),
    signFile: async (path) => `https://signed/${path}`,
    listMarks: async () => [],
    addMark: async (row) => (written.push(row), row),
    deleteMarks: async () => {},
    addAttempt: async (row) => (written.push(row), row),
    saveQuizState: async (row) => (written.push(row), row),
    listNotes: async () => [],
    createNote: async (row) => (written.push(row), row),
    updateNote: async () => null,
    deleteNote: async () => {},
  };
  const adminCalls: unknown[][] = [];
  const adminData: AdminData = {
    rpc: async (fn, args) => (adminCalls.push(['rpc', fn, args]), { ok: fn }),
    select: async (table, q) => (adminCalls.push(['select', table, q]), []),
    insert: async (table, rows, opts) => (adminCalls.push(['insert', table, rows, opts]), rows),
    update: async (table, id, patch) => (adminCalls.push(['update', table, id, patch]), { id, ...patch }),
    remove: async (table, id) => void adminCalls.push(['remove', table, id]),
    ownsSubject: async (sid, adminId) => sid === SUBJECT && adminId === ADMIN,
    uploadUrl: async (path) => ({ path, token: 't', signedUrl: `https://up/${path}` }),
    removeFiles: async (paths) => void adminCalls.push(['removeFiles', paths]),
  };
  const services: Services = {
    forAdmin: () => adminData,
    verifyToken: async (token) => (token.startsWith('tok-') && profiles.has(token.slice(4)) ? { id: token.slice(4), email: null } : null),
    getProfile: async (id) => profiles.get(id) ?? null,
    forUser: () => data,
    listAccessRequests: async (status) => [...profiles.values()].filter((p) => status === 'all' || p.status === status),
    reviewAccess: async (reviewerId, userId, decision) => {
      if (profiles.get(reviewerId)?.role !== 'admin') throw new HttpError(403, 'forbidden', '관리자만');
      const target = profiles.get(userId);
      if (!target) throw new HttpError(404, 'not_found', '없음');
      if (target.status === decision) return { profile: target, changed: false };
      updates += 1;
      const next = { ...target, status: decision, reviewed_by: reviewerId, reviewed_at: new Date().toISOString() };
      profiles.set(userId, next);
      return { profile: next, changed: true };
    },
    setPublished: async (_a, id, published) => (id === SUBJECT ? { ...subjects[0], published } : null),
  };
  return { services, written, adminCalls, updates: () => updates };
}

let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;
const as = (id: string) => ({ Authorization: `Bearer tok-${id}` });

beforeEach(() => {
  fake = fakeServices();
  app = createApp(fake.services, { clientUrls: ['http://localhost:5173'] });
});

describe('기본', () => {
  it('GET /health는 로그인 없이 된다', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
  it('허용한 주소만 CORS 헤더를 받는다', async () => {
    const okRes = await request(app).get('/health').set('Origin', 'http://localhost:5173');
    expect(okRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const bad = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('isAuthenticated — 401', () => {
  it('토큰이 없으면 401', async () => {
    const res = await request(app).get('/api/subjects');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });
  it('Bearer가 아니거나 무효 토큰이면 401', async () => {
    expect((await request(app).get('/api/auth/me').set('Authorization', 'Basic abc')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', 'Bearer nope')).status).toBe(401);
  });
  it('승인 전이어도 /api/auth/me는 자기 상태를 돌려준다', async () => {
    const res = await request(app).get('/api/auth/me').set(as(PENDING));
    expect(res.status).toBe(200);
    expect(res.body.profile.status).toBe('pending');
  });
});

describe('requireApproved · requireAdmin — 403', () => {
  it('승인 대기는 과목을 못 읽는다', async () => {
    const res = await request(app).get('/api/subjects').set(as(PENDING));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('pending');
  });
  it('승인된 열람자는 공개 과목과 스냅숏을 읽는다', async () => {
    const list = await request(app).get('/api/subjects').set(as(FRIEND));
    expect(list.status).toBe(200);
    expect(list.body.subjects).toHaveLength(1);
    const snap = await request(app).get(`/api/subjects/${SUBJECT}/snapshot`).set(as(FRIEND));
    expect(snap.status).toBe(200);
    expect(snap.body.snapshot.subject.id).toBe(SUBJECT);
  });
  it('열람자는 관리자 API에서 403', async () => {
    expect((await request(app).get('/api/admin/access-requests').set(as(FRIEND))).status).toBe(403);
    expect((await request(app).post(`/api/admin/users/${PENDING}/approve`).set(as(FRIEND))).status).toBe(403);
    expect((await request(app).patch(`/api/admin/subjects/${SUBJECT}`).set(as(FRIEND)).send({ published: false })).status).toBe(403);
  });
  it('승인 대기도 관리자 API에서 403, 토큰 없으면 401', async () => {
    expect((await request(app).get('/api/admin/access-requests').set(as(PENDING))).status).toBe(403);
    expect((await request(app).get('/api/admin/access-requests')).status).toBe(401);
  });
});

describe('자기 기록 — 사용자 id는 토큰에서만', () => {
  it('본문의 user_id를 무시하고 req.auth.id로 저장한다', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .set(as(FRIEND))
      .send({ quiz_id: QUIZ, selected_choice: 1, is_correct: true, content_hash: 'h', user_id: ADMIN });
    expect(res.status).toBe(201);
    expect(fake.written[0]?.user_id).toBe(FRIEND);
  });
  it('형식이 틀리면 400', async () => {
    const res = await request(app).post('/api/attempts').set(as(FRIEND)).send({ quiz_id: 'x' });
    expect(res.status).toBe(400);
  });
  it('다른 과목 폴더의 파일은 서명하지 않는다', async () => {
    const res = await request(app).post(`/api/subjects/${SUBJECT}/signed-url`).set(as(FRIEND)).send({ path: `${QUIZ}/a.png` });
    expect(res.status).toBe(403);
    const good = await request(app).post(`/api/subjects/${SUBJECT}/signed-url`).set(as(FRIEND)).send({ path: `${SUBJECT}/a.png` });
    expect(good.body.url).toContain(SUBJECT);
  });
});

describe('관리자 승인', () => {
  it('대기 목록 → 승인 → 같은 요청을 또 보내도 한 번만 바뀐다', async () => {
    const list = await request(app).get('/api/admin/access-requests').set(as(ADMIN));
    expect(list.body.requests.map((p: ProfileRow) => p.id)).toEqual([PENDING]);

    const first = await request(app).post(`/api/admin/users/${PENDING}/approve`).set(as(ADMIN));
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ changed: true, profile: { status: 'approved', reviewed_by: ADMIN } });

    const again = await request(app).post(`/api/admin/users/${PENDING}/approve`).set(as(ADMIN));
    expect(again.status).toBe(200);
    expect(again.body.changed).toBe(false);
    expect(again.body.profile.reviewed_at).toBe(first.body.profile.reviewed_at);
    expect(fake.updates()).toBe(1);

    // 승인된 뒤에는 읽기가 된다
    expect((await request(app).get('/api/subjects').set(as(PENDING))).status).toBe(200);
  });
  it('거절하면 계속 403(rejected)', async () => {
    await request(app).post(`/api/admin/users/${PENDING}/reject`).set(as(ADMIN));
    const res = await request(app).get('/api/subjects').set(as(PENDING));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('rejected');
  });
  it('자기 자신·없는 id·잘못된 id', async () => {
    expect((await request(app).post(`/api/admin/users/${ADMIN}/reject`).set(as(ADMIN))).status).toBe(400);
    expect((await request(app).post(`/api/admin/users/00000000-0000-4000-8000-0000000000ff/approve`).set(as(ADMIN))).status).toBe(404);
    expect((await request(app).post('/api/admin/users/not-a-uuid/approve').set(as(ADMIN))).status).toBe(400);
  });
  it('과목 공개 켜기', async () => {
    const res = await request(app).patch(`/api/admin/subjects/${SUBJECT}`).set(as(ADMIN)).send({ published: false });
    expect(res.status).toBe(200);
    expect(res.body.subject.published).toBe(false);
  });
});

describe('2단계 관리자 쓰기 (RPC·행·파일을 얇게 감싼다)', () => {
  it('열람자·대기·토큰 없음은 막는다', async () => {
    expect((await request(app).post('/api/admin/rpc/apply_plan').set(as(FRIEND)).send({ p: {} })).status).toBe(403);
    expect((await request(app).post('/api/admin/rows/nodes').set(as(PENDING)).send({ rows: { label: 'x' } })).status).toBe(403);
    expect((await request(app).delete(`/api/admin/rows/nodes/${SUBJECT}`)).status).toBe(401);
    expect(fake.adminCalls).toEqual([]);
  });
  it('허락한 RPC는 본문을 그대로 넘긴다 (콘텐츠 모양을 서버가 보지 않는다)', async () => {
    const p = { job: { id: 'j' }, nodes: [{ temp: 'new_1', anything: { deep: true } }] };
    const res = await request(app).post('/api/admin/rpc/apply_plan').set(as(ADMIN)).send({ p });
    expect(res.status).toBe(200);
    expect(fake.adminCalls[0]).toEqual(['rpc', 'apply_plan', { p }]);
  });
  it('허락하지 않은 함수·표는 400', async () => {
    expect((await request(app).post('/api/admin/rpc/review_access_request').set(as(ADMIN)).send({})).status).toBe(400);
    expect((await request(app).post('/api/admin/rows/profiles').set(as(ADMIN)).send({ rows: { role: 'admin' } })).status).toBe(400);
    expect((await request(app).get('/api/admin/rows/quiz_attempts').set(as(ADMIN))).status).toBe(400);
  });
  it('행 넣기·고치기·읽기, id·owner_id는 못 바꾼다', async () => {
    expect((await request(app).post('/api/admin/rows/exams').set(as(ADMIN)).send({ rows: [{ name: '중간' }], upsert: true })).status).toBe(201);
    expect(fake.adminCalls[0]).toEqual(['insert', 'exams', [{ name: '중간' }], { upsert: true, select: undefined }]);
    expect((await request(app).patch(`/api/admin/rows/subjects/${SUBJECT}`).set(as(ADMIN)).send({ name: '새 이름' })).status).toBe(200);
    expect((await request(app).patch(`/api/admin/rows/subjects/${SUBJECT}`).set(as(ADMIN)).send({ owner_id: FRIEND })).status).toBe(400);
    const sel = await request(app).get(`/api/admin/rows/block_revisions?block_id=${QUIZ}&order=created_at.desc`).set(as(ADMIN));
    expect(sel.status).toBe(200);
    expect(fake.adminCalls.at(-1)).toEqual(['select', 'block_revisions', { filters: [['block_id', QUIZ]], orders: [{ col: 'created_at', ascending: false }], select: undefined }]);
    expect((await request(app).get('/api/admin/rows/nodes?bad-col=1').set(as(ADMIN))).status).toBe(400);
  });
  it('파일은 내 과목 폴더만 업로드 주소·지우기', async () => {
    const up = await request(app).post('/api/admin/storage/upload-url').set(as(ADMIN)).send({ path: `${SUBJECT}/materials/a` });
    expect(up.status).toBe(200);
    expect(up.body.token).toBe('t');
    expect((await request(app).post('/api/admin/storage/upload-url').set(as(ADMIN)).send({ path: `${QUIZ}/a` })).status).toBe(403);
    expect((await request(app).post('/api/admin/storage/upload-url').set(as(ADMIN)).send({ path: `${SUBJECT}/../x` })).status).toBe(400);
    expect((await request(app).post('/api/admin/storage/remove').set(as(ADMIN)).send({ paths: [`${SUBJECT}/a`, `${QUIZ}/b`] })).status).toBe(403);
    expect((await request(app).post('/api/admin/storage/remove').set(as(ADMIN)).send({ paths: [`${SUBJECT}/a`] })).status).toBe(204);
  });
});
