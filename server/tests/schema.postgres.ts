import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { test, before, beforeEach, after } from "node:test";

// supabase/schema.sql을 실제 PostgreSQL(PGlite)에서 실행해 승인 트랜잭션·역할 규칙·권한을 확인한다 (실습 9-4)
const schema = readFileSync(path.join(__dirname, "../supabase/schema.sql"), "utf8");
const adminId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const otherId = "33333333-3333-4333-8333-333333333333";
const authBootstrap = `create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,raw_app_meta_data jsonb);`;
let db: PGlite;
before(async () => {
  db = new PGlite();
  await db.exec(authBootstrap);
  await db.exec(schema);
});
beforeEach(async () => {
  await db.exec("reset role; truncate auth.users,public.profiles,public.access_requests,public.access_grants restart identity cascade;");
  await db.query(
    `insert into auth.users values
      ($1,'admin@example.test','{"name":"관리자","user_type":"admin"}','{"provider":"email"}'),
      ($2,'user@example.test','{"full_name":"열람자"}','{"provider":"google"}'),
      ($3,'other@example.test','{}','{"provider":"email"}')`,
    [adminId, userId, otherId],
  );
  await db.query("update public.profiles set user_type='admin' where id=$1", [adminId]);
});
after(async () => {
  await db?.close();
});

async function request(requester: string) {
  const r = await db.query<{ id: number }>(
    "insert into public.access_requests(requester_id,requester_name,requester_email) values ($1,'이름','e') returning id",
    [requester],
  );
  return r.rows[0]!.id;
}

test("가입하면 프로필이 생기고, metadata에 admin이 있어도 user로 만든다", async () => {
  const rows = (await db.query("select id,name,provider,user_type,is_active from public.profiles order by email")).rows;
  assert.deepEqual(rows, [
    { id: adminId, name: "관리자", provider: "email", user_type: "admin", is_active: true }, // beforeEach에서 바꾼 것
    { id: otherId, name: "사용자", provider: "email", user_type: "user", is_active: true },
    { id: userId, name: "열람자", provider: "google", user_type: "user", is_active: true },
  ]);
  await db.query("insert into auth.users values ('44444444-4444-4444-8444-444444444444','x@example.test','{\"user_type\":\"admin\"}','{}')");
  const made = await db.query("select user_type from public.profiles where id='44444444-4444-4444-8444-444444444444'");
  assert.deepEqual(made.rows, [{ user_type: "user" }]);
});

test("승인: 열람 권한 생성 + 상태 변경을 한 번에, 같은 요청을 두 번 보내도 결과는 하나", async () => {
  const id = await request(userId);
  await db.exec("set role service_role");
  const first = (await db.query("select * from public.approve_wingwing_access_request($1,$2)", [id, adminId])).rows;
  const again = (await db.query("select * from public.approve_wingwing_access_request($1,$2)", [id, adminId])).rows;
  assert.equal(first.length, 1);
  assert.deepEqual(again, first);
  const grants = (await db.query("select user_id,source_request_id,granted_by from public.access_grants")).rows;
  assert.deepEqual(grants, [{ user_id: userId, source_request_id: id, granted_by: adminId }]);
  const req = (await db.query<{ status: string; reviewed_by: string }>("select status,reviewed_by from public.access_requests where id=$1", [id])).rows[0];
  assert.deepEqual(req, { status: "approved", reviewed_by: adminId });
});

test("관리자가 아니면 승인 불가, 거절된 신청은 승인 불가, 없는 신청은 오류", async () => {
  const id = await request(userId);
  await db.exec("set role service_role");
  await assert.rejects(db.query("select * from public.approve_wingwing_access_request($1,$2)", [id, otherId]), /REVIEWER_NOT_ADMIN/);
  await db.query("update public.access_requests set status='rejected' where id=$1", [id]);
  await assert.rejects(db.query("select * from public.approve_wingwing_access_request($1,$2)", [id, adminId]), /REQUEST_NOT_PENDING/);
  await assert.rejects(db.query("select * from public.approve_wingwing_access_request(999,$1)", [adminId]), /REQUEST_NOT_FOUND/);
  assert.deepEqual((await db.query("select * from public.access_grants")).rows, []);
});

test("한 사람의 대기 중 신청은 하나만 (23505)", async () => {
  await request(userId);
  await assert.rejects(request(userId), { code: "23505" });
  await db.query("update public.access_requests set status='rejected'");
  await request(userId); // 거절된 뒤에는 다시 신청할 수 있다
});

test("마지막 관리자는 강등·비활성화할 수 없다", async () => {
  await db.exec("set role service_role");
  await assert.rejects(db.query("select * from public.set_wingwing_user_type($1,'user')", [adminId]), /LAST_ADMIN/);
  await assert.rejects(db.query("select public.deactivate_wingwing_account($1)", [adminId]), /LAST_ADMIN/);
  await db.query("select * from public.set_wingwing_user_type($1,'admin')", [userId]);
  await db.query("select * from public.set_wingwing_user_type($1,'user')", [adminId]);
  await assert.rejects(db.query("select * from public.set_wingwing_user_type($1,'boss')", [otherId]), { code: "23514" });
  await db.query("select public.deactivate_wingwing_account($1)", [otherId]);
  await assert.rejects(db.query("select * from public.set_wingwing_user_type($1,'admin')", [otherId]), /INACTIVE_USER/);
});

test("브라우저 역할(anon·authenticated)은 표와 함수에 닿지 못한다, service_role만", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.profiles"), { code: "42501" });
    await assert.rejects(db.query("select * from public.access_requests"), { code: "42501" });
    await assert.rejects(db.query("select * from public.approve_wingwing_access_request(1,$1)", [adminId]), { code: "42501" });
    await assert.rejects(db.query("select * from public.set_wingwing_user_type($1,'admin')", [userId]), { code: "42501" });
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  await db.query("select count(*) from public.profiles");
});

test("schema.sql은 다시 실행해도 되고, 이전 D1 profiles(role·status·display_name)를 실습 칸으로 옮긴다", async () => {
  await db.exec(schema); // 두 번째 실행
  const old = new PGlite();
  try {
    await old.exec(authBootstrap);
    await old.exec(`create table public.profiles (
      id uuid primary key references auth.users(id) on delete cascade, email text, display_name text,
      role text not null default 'user', status text not null default 'pending', reviewed_by uuid, reviewed_at timestamptz,
      created_at timestamptz not null default now());
      create table public.subjects (id uuid primary key, owner_id uuid);`);
    await old.query(`insert into auth.users values ($1,null,'{}','{}'),($2,'boss@example.test','{}','{}')`, [userId, adminId]);
    await old.query(`insert into public.profiles(id,email,display_name,role) values ($1,null,null,'user'),($2,'boss@example.test','대장','admin')`, [userId, adminId]);
    await old.exec(schema);
    const rows = (await old.query("select id,email,name,user_type,is_active from public.profiles order by email")).rows;
    assert.deepEqual(rows, [
      { id: userId, email: "", name: "사용자", user_type: "user", is_active: true },
      { id: adminId, email: "boss@example.test", name: "대장", user_type: "admin", is_active: true },
    ]);
    const cols = (await old.query("select column_name from information_schema.columns where table_name='subjects' and column_name='published'")).rows;
    assert.equal(cols.length, 1);
    // 예전 칸은 지우지 않는다
    const kept = (await old.query("select column_name from information_schema.columns where table_name='profiles' and column_name in ('role','status','display_name') order by 1")).rows;
    assert.equal(kept.length, 3);
  } finally {
    await old.close();
  }
});
