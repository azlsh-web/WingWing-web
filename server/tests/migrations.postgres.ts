import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { test, before, after } from "node:test";

// 루트 supabase/migrations 전부를 실제 PostgreSQL(PGlite)에 차례로 올려 본다.
// Supabase가 주는 auth·storage·역할은 최소한의 흉내로 만든다 — 콘텐츠 함수(apply_plan·save_revision·get_snapshot)를 확인하려는 것.
const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, is_anonymous boolean default false);
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
  create function auth.role() returns text language sql as $$ select 'service_role' $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
`;
const dir = path.join(__dirname, "../../supabase/migrations");
let db: PGlite;
const U = "11111111-1111-1111-1111-111111111111";
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

before(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(path.join(dir, f), "utf8")).catch((e: Error) => {
      throw new Error(`${f}: ${e.message}`);
    });
  }
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${U}', 'a@a.a', '{"name":"관리자"}')`);
  await db.exec(`update public.profiles set user_type = 'admin' where id = '${U}'`);
  await db.exec(`select set_config('request.jwt.claim.sub', '${U}', false)`);
});
after(async () => db.close());

test("v2: apply_plan이 항목·펫쌤 설명·출처·문제 항목을 넣고, 고친 리비전은 출처를 이어받는다", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '생명과학') returning id`)).rows[0].id;
  const [unit, item, itemRev, sup, supRev, mat, quiz, job] = [1, 2, 3, 4, 5, 6, 7, 8].map(id);
  const plan = {
    job: { id: job, subject_id: sid, request_id: "v2", action: "APPLY_TEXT", payload: {}, created_ids: {} },
    nodes: [{ id: unit, subject_id: sid, parent_id: null, position: "a0", kind: "unit", label: "3.1 막", sources: [{ materialId: mat, from: 70, through: 75 }] }],
    blocks: [
      { id: item, node_id: unit, kind: "concept", position: "a0", current_revision_id: itemRev },
      { id: sup, node_id: unit, kind: "supplement", position: "a1", current_revision_id: supRev, anchor_block_id: item, note: { style: "explain", lectureDate: "2026-11-04" } },
    ],
    revisions: [
      { id: itemRev, block_id: item, markdown: "▸ 인지질 이중층", media_keys: [], source: "skeleton", sources: [{ materialId: mat, from: 72, through: 73 }] },
      { id: supRev, block_id: sup, markdown: "비누 거품과 같은 원리", media_keys: [], source: "lecture" },
    ],
    quizzes: [{
      id: quiz, subject_id: sid, node_id: unit, format: "ox", source: "ai", question: "인지질 꼬리는 소수성이다", answer_index: 0, content_hash: "h",
      choices: [{ text: "O", explanation: "", reviewBlockId: item }, { text: "X", explanation: "꼬리는 소수성", reviewBlockId: item }],
      block_ids: [item], covered_node_ids: [unit],
    }],
  };
  await db.query(`select public.apply_plan($1::jsonb)`, [JSON.stringify(plan)]);
  await db.query(`select public.save_revision($1, '▸ 인지질 이중층 (고침)', '{}', 'user-edit', $2)`, [item, itemRev]);

  const snap = (await db.query<{ s: Record<string, Record<string, unknown>[]> }>(`select public.get_snapshot($1) as s`, [sid])).rows[0].s;
  assert.deepEqual(snap.nodes[0].sources, [{ materialId: mat, from: 70, through: 75 }]);
  const supRow = snap.blocks.find((b) => b.id === sup)!;
  assert.equal(supRow.kind, "supplement");
  assert.equal(supRow.anchor_block_id, item);
  assert.deepEqual(supRow.note, { style: "explain", lectureDate: "2026-11-04" });
  const edited = snap.revisions.find((r) => r.block_id === item)!;
  assert.equal(edited.markdown, "▸ 인지질 이중층 (고침)");
  assert.deepEqual(edited.sources, [{ materialId: mat, from: 72, through: 73 }]);
  assert.deepEqual(snap.quizzes[0].block_ids, [item]);
  assert.equal((snap.quizzes[0].choices as unknown as { reviewBlockId: string }[])[1].reviewBlockId, item);
});
