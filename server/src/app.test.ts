import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { HttpError } from './errors.js';
import type { Filters, ProfileRow, Repo, Row } from './types.js';

const ADMIN = '00000000-0000-4000-8000-000000000001';
const FRIEND = '00000000-0000-4000-8000-000000000002';
const PENDING = '00000000-0000-4000-8000-000000000003';
const OTHER_ADMIN = '00000000-0000-4000-8000-000000000004';
const PUB = '00000000-0000-4000-8000-0000000000a1'; // 관리자 과목, 공개
const PRIV = '00000000-0000-4000-8000-0000000000a2'; // 관리자 과목, 비공개
const ALIEN = '00000000-0000-4000-8000-0000000000a3'; // 다른 관리자 과목
const NODE = '00000000-0000-4000-8000-0000000000b1';
const ALIEN_NODE = '00000000-0000-4000-8000-0000000000b2';
const BLOCK = '00000000-0000-4000-8000-0000000000c1';
const QUIZ_PUB = '00000000-0000-4000-8000-0000000000d1';
const QUIZ_PRIV = '00000000-0000-4000-8000-0000000000d2';

function profile(id: string, role: ProfileRow['role'], status: ProfileRow['status'], email: string | null = `${id.slice(-1)}@x.kr`): ProfileRow {
  return { id, email, display_name: null, role, status, reviewed_by: null, reviewed_at: null, created_at: '2026-11-12T00:00:00Z' };
}

/** 메모리 저장소 — secret 키처럼 아무 검사 없이 읽고 쓴다. 검사는 라우트가 해야 한다 */
function memRepo() {
  const t: Record<string, Row[]> = {
    profiles: [profile(ADMIN, 'admin', 'approved'), profile(FRIEND, 'user', 'approved'), profile(PENDING, 'user', 'pending'), profile(OTHER_ADMIN, 'admin', 'approved'), profile('anon', 'user', 'pending', null)],
    subjects: [
      { id: PUB, owner_id: ADMIN, published: true, name: '생명과학' },
      { id: PRIV, owner_id: ADMIN, published: false, name: '비공개' },
      { id: ALIEN, owner_id: OTHER_ADMIN, published: false, name: '남의 과목' },
    ],
    nodes: [{ id: NODE, subject_id: PUB, label: '1장' }, { id: ALIEN_NODE, subject_id: ALIEN, label: '남' }],
    content_blocks: [{ id: BLOCK, node_id: NODE }],
    quizzes: [{ id: QUIZ_PUB, subject_id: PUB }, { id: QUIZ_PRIV, subject_id: PRIV }],
  };
  const calls: unknown[][] = [];
  const match = (row: Row, f: Filters) => Object.entries(f).every(([k, v]) => (Array.isArray(v) ? v.includes(row[k] as string) : row[k] === v));
  const tbl = (name: string) => (t[name] ??= []);
  let reviews = 0;
  const repo: Repo = {
    verifyToken: async (token) => (token.startsWith('tok-') ? { id: token.slice(4), email: null } : null),
    find: async (table, f) => tbl(table).filter((r) => match(r, f)),
    insert: async (table, rows, opts) => {
      const out = rows.map((r) => ({ id: r.id ?? crypto.randomUUID(), ...r }));
      if (opts?.upsert) t[table] = tbl(table).filter((x) => !out.some((o) => o.id === x.id && x.id !== undefined));
      tbl(table).push(...out);
      return out;
    },
    update: async (table, f, patch) => tbl(table).filter((r) => match(r, f)).map((r) => Object.assign(r, patch)),
    remove: async (table, f) => void (t[table] = tbl(table).filter((r) => !match(r, f))),
    rpc: async (fn, args) => {
      // review_access_request와 같은 규칙
      if (fn !== 'review_access_request') throw new Error(fn);
      const target = tbl('profiles').find((p) => p.id === args.p_user_id) as ProfileRow | undefined;
      if (!target) throw new HttpError(404, 'not_found', '없음');
      if (target.status === args.p_decision) return { profile: target, changed: false };
      reviews += 1;
      Object.assign(target, { status: args.p_decision, reviewed_by: args.p_reviewer_id, reviewed_at: new Date(Date.now() + reviews).toISOString() });
      return { profile: target, changed: true };
    },
    rpcAs: async (userId, fn, args) => {
      calls.push(['rpcAs', userId, fn, args]);
      if (fn === 'get_snapshot') return { subject: tbl('subjects').find((s) => s.id === args.p_subject_id), lectures: [{ id: 'l', transcript_text: '비밀' }] };
      if (fn === 'undo_apply_job') return [`${PUB}/g1`, ''];
      return { ok: fn };
    },
    signUrl: async (path) => `https://signed/${path}`,
    uploadUrl: async (path) => ({ path, token: `up:${path}` }),
    removeFiles: async (paths) => void calls.push(['removeFiles', paths]),
  };
  return { repo, t, calls, reviews: () => reviews };
}

let mem: ReturnType<typeof memRepo>;
let app: ReturnType<typeof createApp>;
const as = (id: string) => ({ Authorization: `Bearer tok-${id}` });

beforeEach(() => {
  mem = memRepo();
  app = createApp(mem.repo, { clientUrls: ['http://localhost:5173'] });
});

describe('기본', () => {
  it('GET /health는 로그인 없이 된다', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
  it('허용한 주소만 CORS 헤더를 받는다', async () => {
    expect((await request(app).get('/health').set('Origin', 'http://localhost:5173')).headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect((await request(app).get('/health').set('Origin', 'https://evil.example')).headers['access-control-allow-origin']).toBeUndefined();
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

describe('열람 — requireApproved + 과목 공개', () => {
  it('승인 대기는 403(pending)', async () => {
    const res = await request(app).get('/api/subjects').set(as(PENDING));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('pending');
  });
  it('열람자는 공개 과목만 보고, 수업 기록은 빠진 스냅숏을 받는다', async () => {
    const list = await request(app).get('/api/subjects').set(as(FRIEND));
    expect(list.body.subjects.map((s: Row) => s.id)).toEqual([PUB]);
    const snap = await request(app).get(`/api/subjects/${PUB}/snapshot`).set(as(FRIEND));
    expect(snap.status).toBe(200);
    expect(snap.body.snapshot.lectures).toEqual([]);
    expect(mem.calls[0]).toEqual(['rpcAs', FRIEND, 'get_snapshot', { p_subject_id: PUB }]); // 내 풀이만 오게 "나로" 부른다
    expect((await request(app).get(`/api/subjects/${PRIV}/snapshot`).set(as(FRIEND))).status).toBe(404);
  });
  it('관리자는 내 과목 전부, 수업 기록까지', async () => {
    const list = await request(app).get('/api/subjects').set(as(ADMIN));
    expect(list.body.subjects.map((s: Row) => s.id).sort()).toEqual([PUB, PRIV].sort());
    const snap = await request(app).get(`/api/subjects/${PRIV}/snapshot`).set(as(ADMIN));
    expect(snap.body.snapshot.lectures).toHaveLength(1);
  });
  it('서명 URL: 읽을 수 있는 과목 폴더만', async () => {
    expect((await request(app).post(`/api/subjects/${PUB}/signed-url`).set(as(FRIEND)).send({ path: `${PUB}/g` })).body.url).toBe(`https://signed/${PUB}/g`);
    expect((await request(app).post(`/api/subjects/${PUB}/signed-url`).set(as(FRIEND)).send({ path: `${PRIV}/g` })).status).toBe(403);
    expect((await request(app).post(`/api/subjects/${PRIV}/signed-url`).set(as(FRIEND)).send({ path: `${PRIV}/g` })).status).toBe(404);
  });
});

describe('자기 기록 — user_id는 req.auth.id로만', () => {
  it('본문의 user_id를 버리고 토큰 주인으로 저장한다', async () => {
    const res = await request(app).post('/api/attempts').set(as(FRIEND)).send({ quiz_id: QUIZ_PUB, selected_choice: 1, is_correct: true, content_hash: 'h', user_id: ADMIN });
    expect(res.status).toBe(201);
    expect(mem.t.quiz_attempts?.[0]?.user_id).toBe(FRIEND);
  });
  it('비공개 과목 문제에는 기록을 못 남긴다', async () => {
    expect((await request(app).post('/api/attempts').set(as(FRIEND)).send({ quiz_id: QUIZ_PRIV, selected_choice: 1, is_correct: true, content_hash: 'h' })).status).toBe(404);
  });
  it('남의 펜 표시·포스트잇은 지우지 못한다', async () => {
    const mark = { block_id: BLOCK, quote: '세포', occurrence: 0, style: 'highlight', color: 'yellow' };
    const mine = (await request(app).post(`/api/subjects/${PUB}/marks`).set(as(ADMIN)).send(mark)).body.mark;
    await request(app).delete('/api/marks').set(as(FRIEND)).send({ ids: [mine.id] });
    expect(mem.t.text_marks).toHaveLength(1);
    expect((await request(app).get(`/api/subjects/${PUB}/marks`).set(as(FRIEND))).body.marks).toEqual([]);
    const note = (await request(app).post(`/api/subjects/${PUB}/notes`).set(as(ADMIN)).send({ node_id: NODE, markdown: '메모' })).body.note;
    expect((await request(app).patch(`/api/notes/${note.id}`).set(as(FRIEND)).send({ markdown: '해킹' })).status).toBe(404);
  });
  it('메모는 안 보낸 칸을 지킨다', async () => {
    await request(app).put(`/api/quiz-states/${QUIZ_PUB}`).set(as(FRIEND)).send({ bookmarked: true });
    const res = await request(app).put(`/api/quiz-states/${QUIZ_PUB}`).set(as(FRIEND)).send({ feedback_memo: '다시 보기' });
    expect(res.body.state).toMatchObject({ user_id: FRIEND, bookmarked: true, feedback_memo: '다시 보기' });
  });
  it('형식이 틀리면 400', async () => {
    expect((await request(app).post('/api/attempts').set(as(FRIEND)).send({ quiz_id: 'x' })).status).toBe(400);
  });
});

describe('관리자 승인', () => {
  it('대기 목록(익명 제외) → 승인 → 같은 요청을 또 보내도 한 번만 바뀐다 → 읽기 가능', async () => {
    const list = await request(app).get('/api/admin/access-requests').set(as(ADMIN));
    expect(list.body.requests.map((p: ProfileRow) => p.id)).toEqual([PENDING]);
    const first = await request(app).post(`/api/admin/users/${PENDING}/approve`).set(as(ADMIN));
    expect(first.body).toMatchObject({ changed: true, profile: { status: 'approved', reviewed_by: ADMIN } });
    const again = await request(app).post(`/api/admin/users/${PENDING}/approve`).set(as(ADMIN));
    expect(again.body.changed).toBe(false);
    expect(again.body.profile.reviewed_at).toBe(first.body.profile.reviewed_at);
    expect(mem.reviews()).toBe(1);
    expect((await request(app).get('/api/subjects').set(as(PENDING))).status).toBe(200);
  });
  it('거절하면 계속 403(rejected)', async () => {
    await request(app).post(`/api/admin/users/${PENDING}/reject`).set(as(ADMIN));
    expect((await request(app).get('/api/subjects').set(as(PENDING))).body.error.code).toBe('rejected');
  });
  it('열람자·대기는 관리자 API에서 403, 자기 자신 400, 잘못된 id 400', async () => {
    expect((await request(app).get('/api/admin/access-requests').set(as(FRIEND))).status).toBe(403);
    expect((await request(app).post(`/api/admin/users/${PENDING}/approve`).set(as(PENDING))).status).toBe(403);
    expect((await request(app).post(`/api/admin/users/${ADMIN}/reject`).set(as(ADMIN))).status).toBe(400);
    expect((await request(app).post('/api/admin/users/not-a-uuid/approve').set(as(ADMIN))).status).toBe(400);
  });
});

describe('관리자 쓰기 — 기능별 엔드포인트, 내 과목만', () => {
  it('열람자는 모든 쓰기에서 403', async () => {
    const tries = [
      request(app).post('/api/admin/subjects').set(as(FRIEND)).send({ name: 'x' }),
      request(app).patch(`/api/admin/subjects/${PUB}`).set(as(FRIEND)).send({ published: false }),
      request(app).patch(`/api/admin/nodes/${NODE}`).set(as(FRIEND)).send({ label: 'x' }),
      request(app).post(`/api/admin/subjects/${PUB}/apply`).set(as(FRIEND)).send({ p: { job: { subject_id: PUB } } }),
      request(app).post(`/api/admin/subjects/${PUB}/assets/upload-url`).set(as(FRIEND)),
    ];
    for (const res of await Promise.all(tries)) expect(res.status).toBe(403);
    expect(mem.calls).toEqual([]);
  });
  it('과목 만들기: 주인은 토큰 주인, 본문의 owner_id는 버린다. 시험도 같이', async () => {
    const res = await request(app).post('/api/admin/subjects').set(as(ADMIN)).send({ name: '오픈소스', owner_id: FRIEND, exams: [{ name: '중간', subject_id: ALIEN }] });
    expect(res.status).toBe(201);
    expect(res.body.subject.owner_id).toBe(ADMIN);
    expect(mem.t.exams?.[0]).toMatchObject({ name: '중간', subject_id: res.body.subject.id });
  });
  it('공개 켜기·끄기 = 과목 고치기', async () => {
    const res = await request(app).patch(`/api/admin/subjects/${PRIV}`).set(as(ADMIN)).send({ published: true });
    expect(res.body.subject.published).toBe(true);
  });
  it('다른 관리자의 과목·목차는 404 (없는 것처럼)', async () => {
    expect((await request(app).patch(`/api/admin/subjects/${ALIEN}`).set(as(ADMIN)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).patch(`/api/admin/nodes/${ALIEN_NODE}`).set(as(ADMIN)).send({ label: 'x' })).status).toBe(404);
    expect((await request(app).delete(`/api/admin/nodes/${ALIEN_NODE}`).set(as(ADMIN))).status).toBe(404);
    expect((await request(app).put('/api/admin/subjects/order').set(as(ADMIN)).send({ ids: [PUB, ALIEN] })).status).toBe(404);
  });
  it('여러 행을 바꾸는 일은 DB 함수를 "그 관리자로" 부른다', async () => {
    await request(app).delete(`/api/admin/nodes/${NODE}`).set(as(ADMIN));
    await request(app).post(`/api/admin/blocks/${BLOCK}/revisions`).set(as(ADMIN)).send({ markdown: '# 새', media_keys: [], source: 'user-edit', base_revision_id: NODE });
    expect(mem.calls.map((c) => [c[1], c[2]])).toEqual([[ADMIN, 'delete_node'], [ADMIN, 'save_revision']]);
  });
  it('🪄 반영: 과목이 맞아야 하고, 계획은 그대로 넘긴다', async () => {
    const p = { job: { id: 'j', subject_id: PUB }, nodes: [{ temp_id: 'new_1', anything: { deep: true } }] };
    const ok = await request(app).post(`/api/admin/subjects/${PUB}/apply`).set(as(ADMIN)).send({ p });
    expect(ok.status).toBe(200);
    expect(mem.calls[0]).toEqual(['rpcAs', ADMIN, 'apply_plan', { p }]);
    const wrong = await request(app).post(`/api/admin/subjects/${PUB}/apply`).set(as(ADMIN)).send({ p: { job: { subject_id: PRIV } } });
    expect(wrong.status).toBe(400);
  });
  it('되돌리기: 그 반영이 만든 그림 파일도 지운다', async () => {
    mem.t.ai_apply_jobs = [{ id: NODE, subject_id: PUB }];
    expect((await request(app).post(`/api/admin/apply-jobs/${NODE}/undo`).set(as(ADMIN))).status).toBe(204);
    expect(mem.calls.at(-1)).toEqual(['removeFiles', [`${PUB}/g1`]]);
  });
  it('그림: 서버가 정한 경로로 업로드 주소 → 행 저장', async () => {
    const up = await request(app).post(`/api/admin/subjects/${PUB}/assets/upload-url`).set(as(ADMIN));
    expect(up.body.path).toBe(`${PUB}/${up.body.id}`);
    const saved = await request(app).post(`/api/admin/subjects/${PUB}/assets`).set(as(ADMIN)).send({ id: up.body.id, key: 'fig1', storage_path: 'evil/path' });
    expect(saved.body.asset).toMatchObject({ key: 'fig1', subject_id: PUB, storage_path: `${PUB}/${up.body.id}` });
    expect((await request(app).post(`/api/admin/subjects/${ALIEN}/assets/upload-url`).set(as(ADMIN))).status).toBe(404);
  });
  it('자료: 조각 수만큼 업로드 주소, 행의 원본 경로는 서버가 정한다', async () => {
    const up = await request(app).post(`/api/admin/subjects/${PUB}/materials/upload-urls`).set(as(ADMIN)).send({ parts: 2 });
    expect(up.body.uploads.map((u: { path: string }) => u.path)).toEqual([`${PUB}/materials/${up.body.id}.1`, `${PUB}/materials/${up.body.id}.2`]);
    const saved = await request(app).post(`/api/admin/subjects/${PUB}/materials`).set(as(ADMIN))
      .send({ id: up.body.id, name: '교재.pdf', kind: 'textbook', page_count: 2, pages: [{ page: 1, text: 'a' }, { page: 2, text: 'b' }], has_file: true, storage_path: 'x' });
    expect(saved.body.material.storage_path).toBe(`${PUB}/materials/${up.body.id}`);
    const pages = await request(app).get(`/api/admin/materials/${up.body.id}/pages?from=2`).set(as(ADMIN));
    expect(pages.body.pages).toEqual([{ page: 2, text: 'b' }]);
  });
  it('남의 과목 폴더 파일은 못 지운다', async () => {
    expect((await request(app).post(`/api/admin/subjects/${PUB}/files/remove`).set(as(ADMIN)).send({ paths: [`${ALIEN}/x`] })).status).toBe(403);
  });
});
