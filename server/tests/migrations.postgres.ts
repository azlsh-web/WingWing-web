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
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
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
    // 풀이 기록 마이그레이션 직전에 예전 모양(solve_id 없음)의 기록을 넣어 채우기를 확인한다
    if (f === SOLVE_MIGRATION) await seedLegacyAttempt();
    if (f === VERSIONS_MIGRATION) await seedOldEdits();
    // 빈 이름 제약 직전에 빈 이름 행을 넣어, 기존 행 때문에 migration이 실패하지 않는지 본다
    if (f === NONBLANK_MIGRATION) await seedBlankNames();
    // 연습장 마이그레이션 직전에 예전 한 칸 메모를 넣어 옮기기를 확인한다
    if (f === "20261203090000_quiz_memos.sql") await db.exec(`insert into public.quiz_user_state (user_id, quiz_id, feedback_memo) values ('${L}', '${LEGACY_QUIZ}', '예전 메모')`);
    await db.exec(readFileSync(path.join(dir, f), "utf8")).catch((e: Error) => {
      throw new Error(`${f}: ${e.message}`);
    });
  }
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${U}', 'a@a.a', '{"name":"관리자"}')`);
  await db.exec(`update public.profiles set user_type = 'admin' where id = '${U}'`);
  await db.exec(`select set_config('request.jwt.claim.sub', '${U}', false)`);
});
after(async () => db.close());

const SOLVE_MIGRATION = "20261115000000_solve_records.sql";
const L = "33333333-3333-3333-3333-333333333333"; // 예전 기록의 주인
const [LEGACY_SUBJECT, LEGACY_UNIT, LEGACY_QUIZ, LEGACY_ATTEMPT] = [901, 902, 903, 904].map(id);
async function seedLegacyAttempt() {
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values ('${L}', 'l@a.a', '{"name":"예전"}');
    insert into public.subjects (id, owner_id, name) values ('${LEGACY_SUBJECT}', '${L}', '예전 과목');
    insert into public.nodes (id, subject_id, parent_id, position, kind, label) values ('${LEGACY_UNIT}', '${LEGACY_SUBJECT}', null, 'a0', 'unit', '1.1');
    insert into public.quizzes (id, subject_id, node_id, format, source, question, choices, answer_index, content_hash)
      values ('${LEGACY_QUIZ}', '${LEGACY_SUBJECT}', '${LEGACY_UNIT}', 'ox', 'ai', '예전 문제', '[]', 0, 'h');
    insert into public.quiz_attempts (id, user_id, quiz_id, selected_choice, is_correct, content_hash)
      values ('${LEGACY_ATTEMPT}', '${L}', '${LEGACY_QUIZ}', 1, false, 'h');
  `);
}

const NONBLANK_MIGRATION = "20261211110000_nonblank_names.sql";
const [BLANK_SUBJECT, BLANK_NODE, BLANK_EXAM, NAMED_NODE] = [911, 912, 913, 914].map(id);
/** 제약이 없던 때 들어간 빈 이름들 ('' · 공백만 · 탭) + 멀쩡한 이름 하나 */
async function seedBlankNames() {
  await db.exec(`
    insert into public.subjects (id, owner_id, name) values ('${BLANK_SUBJECT}', '${L}', '');
    insert into public.nodes (id, subject_id, parent_id, position, kind, label) values
      ('${BLANK_NODE}', '${BLANK_SUBJECT}', null, 'a0', 'unit', '   '),
      ('${NAMED_NODE}', '${BLANK_SUBJECT}', null, 'a1', 'unit', '1.1 세포');
    insert into public.exams (id, subject_id, name) values ('${BLANK_EXAM}', '${BLANK_SUBJECT}', E'\\t');
  `);
}

const VERSIONS_MIGRATION = "20261202090000_text_edit_versions.sql";
const [OLD_BLOCK, OLD_REV, NOW_REV] = [905, 906, 907].map(id);
/** 내 버전 전: 주인이 공식 글을 한 번 고쳤고(리비전 둘), 내 화면 이름도 하나 고쳐 둔 과목 */
async function seedOldEdits() {
  await db.exec(`
    begin;
    insert into public.content_blocks (id, node_id, kind, position, current_revision_id) values ('${OLD_BLOCK}', '${LEGACY_UNIT}', 'concept', 'a0', '${NOW_REV}');
    insert into public.block_revisions (id, block_id, markdown, source) values ('${OLD_REV}', '${OLD_BLOCK}', '예전 공식', 'skeleton'), ('${NOW_REV}', '${OLD_BLOCK}', '지금 공식', 'user-edit');
    commit;
    insert into public.user_text_edits (user_id, subject_id, node_id, text) values ('${L}', '${LEGACY_SUBJECT}', '${LEGACY_UNIT}', '내 이름');
  `);
}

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

test("내 문제: get_snapshot은 공식 + 공유된 것 + 내가 만든 것만 보여 준다", async () => {
  const F = "22222222-2222-2222-2222-222222222222"; // 친구
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${F}', 'f@a.a', '{"name":"친구"}')`);
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '내 문제 시험') returning id`)).rows[0].id;
  const unit = id(101);
  await db.exec(`insert into public.nodes (id, subject_id, parent_id, position, kind, label) values ('${unit}', '${sid}', null, 'a0', 'unit', '1.1')`);
  const add = (n: number, author: string | null, share: string) => db.exec(
    `insert into public.quizzes (id, subject_id, node_id, format, source, question, choices, answer_index, content_hash, author_id, share)
     values ('${id(n)}', '${sid}', '${unit}', 'ox', 'ai', 'q${n}', '[]', 0, 'h', ${author ? `'${author}'` : "null"}, '${share}')`);
  await add(201, null, "shared"); // 공식
  await add(202, F, "private"); // 친구 것, 나만
  await add(203, F, "shared"); // 친구 것, 공유 승인됨
  await add(204, U, "requested"); // 관리자 본인이 만든 것
  const seen = async (who: string) => {
    await db.exec(`select set_config('request.jwt.claim.sub', '${who}', false)`);
    const s = (await db.query<{ s: { quizzes: { question: string }[] } }>(`select public.get_snapshot($1) as s`, [sid])).rows[0].s;
    return s.quizzes.map((q) => q.question).sort();
  };
  assert.deepEqual(await seen(F), ["q201", "q202", "q203"]);
  assert.deepEqual(await seen(U), ["q201", "q203", "q204"]);
  await db.exec(`select set_config('request.jwt.claim.sub', '${U}', false)`);
});

test("과목 열기: covered_node_ids는 ord 순서, 덮는 단원 줄이 없으면 빈 배열", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '덮는 단원') returning id`)).rows[0].id;
  const [u1, u2, q1, q2] = [111, 112, 211, 212].map(id);
  await db.exec(`insert into public.nodes (id, subject_id, parent_id, position, kind, label) values ('${u1}', '${sid}', null, 'a0', 'unit', '1.1'), ('${u2}', '${sid}', null, 'a1', 'unit', '1.2')`);
  for (const [quiz, q] of [[q1, "덮음"], [q2, "없음"]]) await db.exec(
    `insert into public.quizzes (id, subject_id, node_id, format, source, question, choices, answer_index, content_hash) values ('${quiz}', '${sid}', '${u1}', 'ox', 'ai', '${q}', '[]', 0, 'h')`);
  await db.exec(`insert into public.quiz_nodes (quiz_id, node_id, ord) values ('${q1}', '${u1}', 1), ('${q1}', '${u2}', 0)`);
  const snap = (await db.query<{ s: { quizzes: { question: string; covered_node_ids: string[] }[] } }>(`select public.get_snapshot($1) as s`, [sid])).rows[0].s;
  assert.deepEqual(Object.fromEntries(snap.quizzes.map((q) => [q.question, q.covered_node_ids])), { "덮음": [u2, u1], "없음": [] });
});

test("과목 나눠 받기: 가벼운 스냅숏 + 문제 본문 = get_snapshot (보이는 문제 · 나머지 칸까지 같다), 서버만 부른다", async () => {
  const F = "22222222-2222-2222-2222-222222222222"; // 위 "내 문제" 시험의 친구
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '나눠 받기') returning id`)).rows[0].id;
  const [u1, u2, q1, q2, q3, exam, lecture] = [121, 122, 221, 222, 223, 321, 421].map(id);
  await db.exec(`
    insert into public.nodes (id, subject_id, parent_id, position, kind, label) values ('${u1}', '${sid}', null, 'a0', 'unit', '1.1'), ('${u2}', '${sid}', null, 'a1', 'unit', '1.2');
    insert into public.exams (id, subject_id, name) values ('${exam}', '${sid}', '기말');
    insert into public.lecture_sessions (id, subject_id, date, transcript_text) values ('${lecture}', '${sid}', '2026-12-01', '긴 전사본');
    insert into public.quizzes (id, subject_id, node_id, format, source, past_exam_label, question, asset_key, choices, answer_index, accepted_answers, explanation, content_hash, book, author_id, share)
    values ('${q1}', '${sid}', '${u1}', 'mc3', 'past-exam', '2025 기말', '공식 문제', 'k', '[{"text":"a","explanation":"b"}]', 0, '{"답"}', '해설', 'h1', 2, null, 'shared'),
           ('${q2}', '${sid}', '${u2}', 'ox', 'ai', null, '친구만 보는 문제', null, '[]', 1, null, null, 'h2', null, '${F}', 'private'),
           ('${q3}', '${sid}', '${u2}', 'ox', 'ai', null, '친구가 공유한 문제', null, '[]', 1, null, null, 'h3', null, '${F}', 'shared');
    insert into public.quiz_nodes (quiz_id, node_id, ord) values ('${q1}', '${u1}', 0), ('${q1}', '${u2}', 1);
    insert into public.quiz_attempts (user_id, quiz_id, selected_choice, is_correct, content_hash) values ('${U}', '${q1}', 0, true, 'h1');
    insert into public.quiz_user_state (user_id, quiz_id, bookmarked) values ('${U}', '${q1}', true);
  `);
  type Snap = Record<string, unknown> & { quizzes: Record<string, unknown>[] };
  const call = async <T>(fn: string, who: string) =>
    (await db.query<{ r: T }>(`select public.run_as_user($1, $2, $3::jsonb) as r`, [who, fn, JSON.stringify({ p_subject_id: sid })])).rows[0].r;
  const byId = (rows: Record<string, unknown>[]) => new Map(rows.map((r) => [r.id as string, r]));
  const BODY = ["question", "asset_key", "choices", "answer_index", "accepted_answers", "explanation"];
  for (const who of [U, F]) {
    const full = await call<Snap>("get_snapshot", who);
    const study = await call<Snap>("get_study_snapshot", who);
    const bodies = await call<Record<string, unknown>[]>("get_quiz_bodies", who);
    assert.deepEqual(study.quizzes.map((q) => q.id), full.quizzes.map((q) => q.id), "보이는 문제와 순서가 같다");
    assert.ok(study.quizzes.every((q) => BODY.every((k) => !(k in q))), "가벼운 스냅숏에는 본문 칸이 없다");
    assert.equal(bodies.length, full.quizzes.length);
    const body = byId(bodies);
    assert.deepEqual(study.quizzes.map((q) => ({ ...q, ...body.get(q.id as string) })), full.quizzes, "합치면 전체와 같다");
    assert.deepEqual(study.lectures, []);
    const rest = (s: Snap) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== "quizzes" && k !== "lectures"));
    assert.deepEqual(rest(study), rest(full), "문제 · 수업 기록 말고는 같다");
  }
  // 과목을 읽는 셋은 work_mem이 같다 — 하나만 디스크 임시 파일로 넘치지 않게
  const config = (await db.query<{ proname: string; proconfig: string[] }>(
    `select proname, proconfig from pg_proc where proname in ('get_snapshot', 'get_study_snapshot', 'get_quiz_bodies') order by proname`)).rows;
  assert.equal(config.length, 3);
  for (const f of config) assert.ok(f.proconfig.includes("work_mem=64MB"), f.proname);
  // 브라우저 역할은 새 함수를 직접 부를 수 없다 — 서버만
  await db.exec(`set role authenticated`);
  try {
    for (const fn of ["get_study_snapshot", "get_quiz_bodies"]) await assert.rejects(db.query(`select public.${fn}($1)`, [sid]), /permission denied/);
  } finally {
    await db.exec(`reset role`);
    await db.exec(`select set_config('request.jwt.claim.sub', '${U}', false)`);
  }
});

test("풀이 기록: 예전 줄은 solve_id = 자기 id·peeked false, 새 줄은 solve_id로 묶이고 get_snapshot에 함께 온다", async () => {
  const legacy = (await db.query<{ solve_id: string; peeked: boolean }>(`select solve_id, peeked from public.quiz_attempts where id = $1`, [LEGACY_ATTEMPT])).rows[0];
  assert.deepEqual(legacy, { solve_id: LEGACY_ATTEMPT, peeked: false });

  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '풀이 기록') returning id`)).rows[0].id;
  const [unit, quiz, solve] = [301, 302, 303].map(id);
  await db.exec(`insert into public.nodes (id, subject_id, parent_id, position, kind, label) values ('${unit}', '${sid}', null, 'a0', 'unit', '1.1')`);
  await db.exec(`insert into public.quizzes (id, subject_id, node_id, format, source, question, choices, answer_index, content_hash)
    values ('${quiz}', '${sid}', '${unit}', 'mc3', 'ai', 'q', '[]', 0, 'h')`);
  // 한 풀이: 컨닝 뒤 틀림 → 다시 골라 맞힘
  await db.exec(`insert into public.quiz_attempts (user_id, quiz_id, solve_id, selected_choice, is_correct, peeked, content_hash, at)
    values ('${U}', '${quiz}', '${solve}', 2, false, true, 'h', '2026-11-15T10:00:00Z'),
           ('${U}', '${quiz}', '${solve}', 0, true, true, 'h', '2026-11-15T10:00:05Z')`);
  // solve_id 없이 넣는 예전 서버 — 자기 id로 채워진다
  const old = (await db.query<{ id: string; solve_id: string; peeked: boolean }>(
    `insert into public.quiz_attempts (user_id, quiz_id, selected_choice, is_correct, content_hash) values ('${U}', '${quiz}', 0, true, 'h') returning id, solve_id, peeked`)).rows[0];
  assert.equal(old.solve_id, old.id);
  assert.equal(old.peeked, false);

  const snap = (await db.query<{ s: { attempts: { solve_id: string; peeked: boolean; is_correct: boolean }[] } }>(`select public.get_snapshot($1) as s`, [sid])).rows[0].s;
  assert.equal(snap.attempts.length, 3);
  assert.deepEqual(snap.attempts.filter((a) => a.solve_id === solve).map((a) => [a.solve_id, a.peeked, a.is_correct]), [[solve, true, false], [solve, true, true]]);
});

test("🪄 누구나 만들기: 아주대 계정이면 승인 없이 자기 과목에 apply_plan을 하고, 아주대가 아니거나 남의 과목이면 막힌다", async () => {
  const FR = "44444444-4444-4444-4444-444444444444";
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${FR}', 'fr@a.a', '{"name":"반영친구"}')`);
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${FR}', '친구 과목') returning id`)).rows[0].id;
  const plan = (s: string, j: string, u: string) => JSON.stringify({ job: { id: j, subject_id: s, request_id: `fr-${j}`, action: "APPLY_TEXT", payload: {}, created_ids: {} }, nodes: [{ id: u, subject_id: s, parent_id: null, position: "a0", kind: "chapter", label: "1장" }] });
  const as = (who: string) => db.exec(`select set_config('request.jwt.claim.sub', '${who}', false)`);
  try {
    await as(FR);
    // 아주대가 아니면 옛 만들기 권한(access_grants)이 있어도 자기 과목에 못 쓴다
    await db.exec(`insert into public.access_grants (user_id, granted_by) values ('${FR}', '${U}')`);
    await assert.rejects(db.query(`select public.apply_plan($1::jsonb)`, [plan(sid, id(701), id(702))]));
    // 아주대 계정이면 신청 · 승인 없이 된다 (2026-12-08)
    await db.exec(`delete from public.access_grants where user_id = '${FR}'; update public.profiles set email = 'fr@ajou.ac.kr' where id = '${FR}'`);
    await db.query(`select public.apply_plan($1::jsonb)`, [plan(sid, id(703), id(704))]);
    const n = (await db.query<{ c: number }>(`select count(*)::int as c from public.nodes where subject_id = $1`, [sid])).rows[0].c;
    assert.equal(n, 1);
    // 관리자 과목에는 친구가 못 쓴다
    const adminSid = (await db.query<{ id: string }>(`select id from public.subjects where owner_id = '${U}' limit 1`)).rows[0].id;
    await assert.rejects(db.query(`select public.apply_plan($1::jsonb)`, [plan(adminSid, id(705), id(706))]));
    // 관리자도 친구 과목에는 못 쓴다
    await as(U);
    await assert.rejects(db.query(`select public.apply_plan($1::jsonb)`, [plan(sid, id(707), id(708))]));
    const row = (await db.query<{ publish_locked: boolean }>(`select publish_locked from public.subjects where id = $1`, [sid])).rows[0];
    assert.equal(row.publish_locked, false);
  } finally {
    await as(U);
  }
});

test("🎮 게임 글: game 블록은 장 노드(맨 위)에도 붙고, 다른 종류는 여전히 끝단(unit)에만", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '게임 글') returning id`)).rows[0].id;
  const [ch, sec, unit] = [701, 702, 703].map(id);
  await db.exec(`insert into public.nodes (id, subject_id, parent_id, position, kind, label) values
    ('${ch}', '${sid}', null, 'a', 'chapter', '7장'), ('${sec}', '${sid}', '${ch}', 'a', 'section', '7.1'), ('${unit}', '${sid}', '${sec}', 'a', 'unit', '7.1.1')`);
  let n = 710;
  const put = (node: string, kind: string) => {
    const [b, r] = [id(n++), id(n++)];
    return db.exec(`begin;
      insert into public.content_blocks (id, node_id, kind, position, current_revision_id) values ('${b}', '${node}', '${kind}', 'a', '${r}');
      insert into public.block_revisions (id, block_id, markdown, source) values ('${r}', '${b}', '보스: 👑 대왕', 'skeleton');
      commit;`).catch(async (e: Error) => { await db.exec("rollback"); throw e; });
  };
  await put(ch, "game");
  await put(unit, "game");
  await assert.rejects(put(ch, "concept"));
  await assert.rejects(put(sec, "game")); // 장 머리만 — 중간 노드에는 안 붙는다
});

test("포스트잇: 글이나 그림 중 하나는 있어야 저장된다 (그림만 붙인 포스트잇)", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '포스트잇 그림') returning id`)).rows[0].id;
  const insert = (markdown: string, media: string[]) =>
    db.query(`insert into public.user_notes (user_id, subject_id, markdown, media_paths) values ($1, $2, $3, $4)`, [U, sid, markdown, media]);
  await insert("", [`${sid}/notes/${U}/a`]);
  await insert("글만", []);
  await assert.rejects(insert("", []));
  await assert.rejects(insert("x".repeat(20001), []));
});

test("▶ 이어서(quiz_resume): 유형마다 한 줄, 브라우저 역할은 표에 못 닿고, 정책도 본인 행만 보인다", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '이어서') returning id`)).rows[0].id;
  const put = (user: string, format: string, run: object | null) =>
    db.query(`insert into public.quiz_resume (user_id, subject_id, format, pick, run, run_at) values ($1, $2, $3, '{"scopeIds":[]}', $4, now())`, [user, sid, format, run === null ? null : JSON.stringify(run)]);
  await put(U, "ox", { order: [id(1)], quizId: id(1) });
  await put(L, "ox", { order: [id(2)], quizId: id(2) });
  await put(L, "mc3", null);
  await assert.rejects(put(U, "ox", null)); // 같은 사람 · 과목 · 유형은 한 줄
  await assert.rejects(put(U, "short", null)); // 유형은 ox · mc3 · mc5만
  await assert.rejects(db.query(`insert into public.quiz_resume (user_id, subject_id, format, run) values ($1, $2, 'mc5', '[1]')`, [U, sid])); // 객체만
  // 1) 브라우저 역할(authenticated)은 권한이 없다 — 표는 서버(service_role)만 읽고 쓴다
  await db.exec(`set role authenticated`);
  try {
    await assert.rejects(db.query(`select * from public.quiz_resume`), /permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
  // 2) 누가 나중에 읽기 권한을 잘못 열어도 정책이 본인 행만 보여 준다
  await db.exec(`begin`);
  try {
    await db.exec(`grant usage on schema auth to authenticated; grant select on public.quiz_resume to authenticated;`);
    await db.exec(`select set_config('request.jwt.claim.sub', '${L}', true); set local role authenticated;`);
    const rows = (await db.query<{ user_id: string; format: string }>(`select user_id, format from public.quiz_resume order by format`)).rows;
    assert.deepEqual(rows.map((r) => [r.user_id, r.format]), [[L, "mc3"], [L, "ox"]]);
  } finally {
    await db.exec(`rollback`);
  }
  // 과목을 지우면 이어서도 같이 지워진다
  await db.query(`delete from public.subjects where id = $1`, [sid]);
  assert.equal((await db.query(`select 1 from public.quiz_resume where subject_id = $1`, [sid])).rows.length, 0);
});

test("✏️ 내 버전: 저장할 때마다 쌓이고, 원래 글로 돌려도 남고, 같은 글은 또 안 쌓이고, 본인만 본다", async () => {
  const texts = async (user: string) => (await db.query<{ text: string }>(`select text from public.user_text_edit_versions where user_id = $1 and block_id = $2 order by created_at desc`, [user, OLD_BLOCK])).rows.map((r) => r.text);
  // 옮기기: 주인이 덮어쓴 예전 공식 글과 이미 고쳐 둔 이름이 첫 버전 (지금 공식 글은 '원래 글'이라 안 옮긴다)
  assert.deepEqual(await texts(L), ["예전 공식"]);
  const label = await db.query<{ text: string }>(`select text from public.user_text_edit_versions where node_id = $1`, [LEGACY_UNIT]);
  assert.deepEqual(label.rows.map((r) => r.text), ["내 이름"]);

  await db.query(`insert into public.user_text_edits (user_id, subject_id, block_id, text) values ($1, $2, $3, 'A')`, [U, LEGACY_SUBJECT, OLD_BLOCK]);
  const set = (text: string) => db.query(`update public.user_text_edits set text = $3 where user_id = $1 and block_id = $2`, [U, OLD_BLOCK, text]);
  await set("B");
  await set("B");
  assert.deepEqual(await texts(U), ["B", "A"]);
  // 원래 글로 = 내 것을 지움. 버전은 남고, 다시 꺼내 저장해도 같은 글이 겹치지 않는다
  await db.query(`delete from public.user_text_edits where user_id = $1 and block_id = $2`, [U, OLD_BLOCK]);
  assert.deepEqual(await texts(U), ["B", "A"]);
  await db.query(`insert into public.user_text_edits (user_id, subject_id, block_id, text) values ($1, $2, $3, 'B')`, [U, LEGACY_SUBJECT, OLD_BLOCK]);
  await set("A");
  assert.deepEqual(await texts(U), ["A", "B", "A"]);
  assert.deepEqual(await texts(L), ["예전 공식"]); // 남의 버전은 그대로
  // 공식 글은 그대로
  assert.equal((await db.query<{ markdown: string }>(`select r.markdown from public.content_blocks b join public.block_revisions r on r.id = b.current_revision_id where b.id = $1`, [OLD_BLOCK])).rows[0].markdown, "지금 공식");
  // 한 자리에 최근 100개만
  for (let i = 0; i < 101; i++) await set(`글 ${i}`);
  const many = await texts(U);
  assert.equal(many.length, 100);
  assert.equal(many[0], "글 100");

  await db.exec(`set role authenticated`);
  try {
    await assert.rejects(db.query(`select * from public.user_text_edit_versions`), /permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
  await db.exec(`begin`);
  try {
    await db.exec(`grant usage on schema auth to authenticated; grant select on public.user_text_edit_versions to authenticated;`);
    await db.exec(`select set_config('request.jwt.claim.sub', '${L}', true); set local role authenticated;`);
    const rows = (await db.query<{ user_id: string }>(`select distinct user_id from public.user_text_edit_versions`)).rows;
    assert.deepEqual(rows.map((r) => r.user_id), [L]);
  } finally {
    await db.exec(`rollback`);
  }
});

test("연습장: 예전 메모가 첫 장이 되고, 예전 화면의 저장도 그 장에 담기고, 별표는 지운 장을 되살리지 않고, 본인 것만 스냅숏에 온다", async () => {
  const texts = async () => (await db.query<{ text: string }>(`select text from public.quiz_memos where user_id = $1 order by created_at`, [L])).rows.map((r) => r.text);
  assert.deepEqual(await texts(), ["예전 메모"]);
  await db.query(`update public.quiz_user_state set feedback_memo = '고친 메모' where user_id = $1 and quiz_id = $2`, [L, LEGACY_QUIZ]);
  assert.deepEqual(await texts(), ["고친 메모"]);
  await db.query(`insert into public.quiz_memos (user_id, quiz_id, text) values ($1, $2, '새 장')`, [L, LEGACY_QUIZ]);
  await db.query(`delete from public.quiz_memos where user_id = $1 and text = '고친 메모'`, [L]);
  await db.query(`update public.quiz_user_state set bookmarked = true, feedback_memo = feedback_memo where user_id = $1`, [L]);
  assert.deepEqual(await texts(), ["새 장"]);
  const memosOf = async (who: string) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [who]);
    const row = (await db.query<{ s: { quiz_memos: { text: string }[]; quiz_states: unknown[]; lectures: unknown[] } }>(`select public.get_snapshot($1) as s`, [LEGACY_SUBJECT])).rows[0];
    return row.s.quiz_memos.map((m) => m.text);
  };
  try {
    assert.deepEqual(await memosOf(L), ["새 장"]);
    assert.deepEqual(await memosOf(U), []);
  } finally {
    await memosOf(U);
  }
  await db.exec(`set role authenticated`);
  try {
    await assert.rejects(db.query(`select * from public.quiz_memos`), /permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
});

test("과목 용량: 한도 기본 250MB, 사용량은 그 과목 폴더 파일만 더하고, 브라우저 역할은 함수를 못 부른다", async () => {
  const limit = (await db.query<{ storage_limit_mb: number }>(`select storage_limit_mb from public.subjects where id = $1`, [LEGACY_SUBJECT])).rows[0];
  assert.equal(limit?.storage_limit_mb, 250);
  await db.query(
    `insert into storage.objects (bucket_id, name, metadata) values
      ('assets', $1 || '/materials/a.1', '{"size": 300}'), ('assets', $1 || '/notes/u/b', '{"size": 20}'),
      ('assets', $2 || '/x', '{"size": 999}'), ('other', $1 || '/y', '{"size": 5}')`,
    [LEGACY_SUBJECT, id(905)],
  );
  const rows = (await db.query<{ subject_id: string; bytes: string }>(`select * from public.subject_storage_bytes($1::uuid[])`, [[LEGACY_SUBJECT, id(906)]])).rows;
  const bytes = Object.fromEntries(rows.map((r) => [r.subject_id, Number(r.bytes)]));
  assert.deepEqual(bytes, { [LEGACY_SUBJECT]: 320, [id(906)]: 0 });
  await assert.rejects(db.query(`update public.subjects set storage_limit_mb = 10 where id = $1`, [LEGACY_SUBJECT]), /check/);
  await db.exec(`set role authenticated`);
  try {
    await assert.rejects(db.query(`select * from public.subject_storage_bytes(array[$1]::uuid[])`, [LEGACY_SUBJECT]), /permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
});

test("🔍 담기(subject_shelf): 사람 · 과목마다 한 줄, 과목을 지우면 같이 지워지고, 브라우저 역할은 표에 못 닿는다 · 공개 신청 칸", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name, published) values ('${U}', '담기', true) returning id`)).rows[0].id;
  await db.query(`insert into public.subject_shelf (user_id, subject_id) values ($1, $2)`, [L, sid]);
  await assert.rejects(db.query(`insert into public.subject_shelf (user_id, subject_id) values ($1, $2)`, [L, sid]));
  const req = (await db.query<{ publish_requested_at: string | null }>(`select publish_requested_at from public.subjects where id = $1`, [sid])).rows[0];
  assert.equal(req?.publish_requested_at, null);
  await db.exec(`set role authenticated`);
  try {
    await assert.rejects(db.query(`select * from public.subject_shelf`), /permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
  await db.query(`delete from public.subjects where id = $1`, [sid]);
  assert.equal((await db.query(`select 1 from public.subject_shelf where subject_id = $1`, [sid])).rows.length, 0);
});

test("역할 층(roles_groups): 함께 만드는 사람은 DB 함수로도 고치고, 그룹 사람은 읽기만, 브라우저 역할은 표에 못 닿는다", async () => {
  const [OWN, ED, GM, NO] = ["55555555-5555-4555-8555-000000000001", "55555555-5555-4555-8555-000000000002", "55555555-5555-4555-8555-000000000003", "55555555-5555-4555-8555-000000000004"];
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
    ('${OWN}', 'own@ajou.ac.kr', '{}'), ('${ED}', 'ed@ajou.ac.kr', '{}'), ('${GM}', 'gm@ajou.ac.kr', '{}'), ('${NO}', 'no@ajou.ac.kr', '{}')`);
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${OWN}', '같이 만드는 과목') returning id`)).rows[0].id;
  const gid = (await db.query<{ id: string }>(`insert into public.study_groups (name, leader_id) values ('스터디', '${OWN}') returning id`)).rows[0].id;
  await db.exec(`insert into public.subject_members (subject_id, user_id, added_by) values ('${sid}', '${ED}', '${OWN}');
    insert into public.study_group_members (group_id, user_id) values ('${gid}', '${OWN}'), ('${gid}', '${GM}');
    update public.subjects set group_id = '${gid}' where id = '${sid}'`);
  const as = (who: string) => db.exec(`select set_config('request.jwt.claim.sub', '${who}', false)`);
  const can = async (fn: string) => (await db.query<{ ok: boolean }>(`select public.${fn}('${sid}') as ok`)).rows[0].ok;
  try {
    await as(ED);
    assert.equal(await can("is_subject_owner"), true);
    assert.equal(await can("can_read_subject"), true);
    await as(GM);
    assert.equal(await can("is_subject_owner"), false);
    assert.equal(await can("can_read_subject"), true);
    await as(NO);
    assert.equal(await can("is_subject_owner"), false);
    assert.equal(await can("can_read_subject"), false);
    // 그룹을 지우면 과목은 남고 그룹 칸만 빈다 → 그룹 사람은 더 못 읽는다
    await as(U);
    await db.query(`delete from public.study_groups where id = $1`, [gid]);
    assert.equal((await db.query<{ group_id: string | null }>(`select group_id from public.subjects where id = $1`, [sid])).rows[0].group_id, null);
    await as(GM);
    assert.equal(await can("can_read_subject"), false);
  } finally {
    await as(U);
  }
  await db.exec(`set role authenticated`);
  try {
    for (const t of ["subject_members", "study_groups", "study_group_members"])
      await assert.rejects(db.query(`select * from public.${t}`), /permission denied/);
  } finally {
    await db.exec(`reset role`);
  }
});

// ── 장 다시 반영 (20261208100000_reapply_keep_ids): 사이트·CLI와 같은 계획 함수(buildMergePlan)로 같은 장을 세 번 반영한다
import { buildMergePlan, buildPlan, readResult, type WfConfig } from "../../src/core/workflow";
import { snapshotFromRaw } from "../../src/data/http/snapshot";
import { toRow } from "../../src/data/http/rows";
import type { ApplyPlan } from "../../src/types/schema";

const WF: WfConfig = { materials: { 교재: { from: 1, through: 20 } }, figures: [], lectureDates: [] };
const OX = (key: string, q: string) => `Q ox | ${key}\n${q}\n- [ ] O | 아니에요\n- [x] X | 맞아요\n`;
function planRows(plan: ApplyPlan) {
  return {
    job: toRow(plan.job), nodes: plan.nodes.map(toRow), summary_updates: [], blocks: plan.blocks.map(toRow), revisions: plan.revisions.map(toRow),
    block_pointers: plan.blockPointers.map(toRow), quizzes: plan.quizzes.map(toRow), retire_quiz_ids: plan.retireQuizIds ?? [],
    node_updates: (plan.nodeUpdates ?? []).map(toRow),
    block_updates: (plan.blockUpdates ?? []).map((u) => ({ ...toRow(u), item_key: u.itemKey ?? null, note: u.note ?? null })),
    remove_block_ids: plan.removeBlockIds ?? [], remove_node_ids: plan.removeNodeIds ?? [],
  };
}

test("장 다시 반영: 같은 키 = 같은 블록·단원, 펜·포스트잇·내 화면 글·문제·풀이가 이어지고, 기록 달린 빠진 항목은 남고, 끊긴 문제는 0", async () => {
  const G = "55555555-5555-5555-5555-555555555555"; // 기록을 남기는 친구
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${G}', 'g@a.a', '{"name":"친구G"}')`);
  await db.exec(`select set_config('request.jwt.claim.sub', '${U}', false)`);
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '다시 반영') returning id`)).rows[0].id;
  const ctx = (n: number) => ({ subjectId: sid, materialIds: { 교재: id(990) }, requestId: `wf:1장:${n}`, now: `2026-12-08T00:00:0${n}Z` });
  const apply = async (plan: ApplyPlan) => (await db.query<{ j: { created_ids: Record<string, unknown> } }>(`select public.apply_plan($1::jsonb) as j`, [JSON.stringify(planRows(plan))])).rows[0].j;
  const snap = async () => snapshotFromRaw((await db.query<{ s: Parameters<typeof snapshotFromRaw>[0] }>(`select public.get_snapshot($1) as s`, [sid])).rows[0].s);
  const count = async (sql: string, args: unknown[] = []) => Number((await db.query<{ n: number }>(sql, args)).rows[0].n);

  // 1) 처음 반영
  const v1 = `# 1장 세포 {교재 1-20}\n## 1.1 세포의 종류\n▸ a1 {교재 2}\n원핵세포는 핵막이 없다.\n▸ a2 {교재 3}\n진핵세포는 핵막이 있다.\n## 1.2 세포막\n▸ b1 {교재 5}\n인지질 이중층\n`;
  const q1 = OX("a1", "원핵세포는 핵막이 있다.") + OX("a2", "진핵세포는 핵막이 없다.") + OX("b1", "세포막은 한 겹이다.");
  const p1 = buildPlan(readResult({ skeleton: v1, quizzes: q1 }, WF).parsed, { ...ctx(1), afterPosition: null });
  const job1 = await apply(p1);
  const [a1, a2, b1] = [p1.keyToBlockId.a1!, p1.keyToBlockId.a2!, p1.keyToBlockId.b1!];
  const root = p1.nodes[0]!.id;
  const unit11 = p1.nodes.find((n) => n.label === "1.1 세포의 종류")!.id;
  const unit12 = p1.nodes.find((n) => n.label === "1.2 세포막")!.id;
  const quizA2 = p1.quizzes.find((q) => q.blockIds![0] === a2)!.id;
  assert.equal(await count(`select count(*)::int n from public.content_blocks where id = $1 and item_key = 'a1'`, [a1]), 1);

  // 친구 G의 기록: a2 펜, b1 포스트잇, a1 내 화면 글, a2 문제 풀이
  await db.exec(`
    insert into public.text_marks (id, user_id, subject_id, block_id, quote, occurrence, style, color) values ('${id(991)}', '${G}', '${sid}', '${a2}', '핵막', 0, 'highlight', 'yellow');
    insert into public.user_notes (user_id, subject_id, node_id, block_id, markdown) values ('${G}', '${sid}', '${unit12}', '${b1}', '두 겹!');
    insert into public.user_text_edits (user_id, subject_id, block_id, text) values ('${G}', '${sid}', '${a1}', '내가 고친 글');
    insert into public.quiz_attempts (user_id, quiz_id, selected_choice, is_correct, content_hash) values ('${G}', '${quizA2}', 1, true, 'h');
  `);

  // 2) 다시 반영: a1 글 고침, a2를 1.2로 옮김, 1.1 이름 바꿈, 새 항목 c1
  const v2 = `# 1장 세포 {교재 1-20}\n## 1.1 세포의 종류와 구조\n▸ a1 {교재 2}\n원핵세포에는 핵막이 없다.\n## 1.2 세포막\n▸ a2 {교재 3}\n진핵세포는 핵막이 있다.\n▸ b1 {교재 5}\n인지질 이중층\n▸ c1 {교재 6}\n막단백질\n`;
  const q2 = q1 + OX("c1", "막단백질은 없다.");
  const p2 = buildMergePlan({ parsed: readResult({ skeleton: v2, quizzes: q2 }, WF).parsed, snap: await snap(), rootId: root, parts: ["개념", "설명", "문제"], ctx: ctx(2) });
  const job2 = await apply(p2);
  assert.equal(job2.created_ids.merged, true);
  const s2 = await snap();
  assert.deepEqual(s2.nodes.filter((n) => n.subjectId === sid).map((n) => n.id).sort(), [root, unit11, unit12].sort(), "단원은 새로 생기지 않는다");
  assert.equal(s2.nodes.find((n) => n.id === unit11)!.label, "1.1 세포의 종류와 구조");
  assert.equal(s2.blocks.find((b) => b.id === a2)!.nodeId, unit12, "a2는 같은 id로 옮겨진다");
  assert.equal(s2.revisions[a1]!.markdown, "원핵세포에는 핵막이 없다.");
  assert.equal(await count(`select count(*)::int n from public.text_marks where block_id = $1`, [a2]), 1, "펜 그대로");
  assert.equal(await count(`select count(*)::int n from public.user_notes where block_id = $1`, [b1]), 1, "포스트잇 그대로");
  assert.equal(await count(`select count(*)::int n from public.user_text_edits where block_id = $1`, [a1]), 1, "내 화면 글 그대로");
  const qa2 = s2.quizzes.find((q) => q.id === quizA2)!;
  assert.equal(qa2.retired, false, "같은 문제는 그대로 (풀이도 그대로)");
  assert.equal(qa2.nodeId, unit12, "옮겨진 항목을 묻는 문제는 새 단원으로 다시 잇는다");
  assert.deepEqual(qa2.coveredNodeIds, [unit12]);
  const c1 = p2.keyToBlockId.c1!;
  // 친구가 c1에 낸 문제 (c1엔 기록 없음 → 다음 반영에서 c1이 빠지면 숨겨져야 한다)
  await db.exec(`insert into public.quizzes (id, subject_id, node_id, format, source, question, choices, answer_index, content_hash, author_id, block_ids)
    values ('${id(992)}', '${sid}', '${unit12}', 'ox', 'ai', '친구 문제', '[]', 0, 'hf', '${G}', array['${c1}']::uuid[])`);

  // 3) 다시 반영: 1.1의 a1만 남김 → a2(펜)·b1(포스트잇)은 남고, c1(기록 없음)만 지워진다
  const v3 = `# 1장 세포 {교재 1-20}\n## 1.1 세포의 종류와 구조\n▸ a1 {교재 2}\n원핵세포에는 핵막이 없다.\n`;
  const p3 = buildMergePlan({ parsed: readResult({ skeleton: v3, quizzes: OX("a1", "원핵세포는 핵막이 있다.") }, WF).parsed, snap: await snap(), rootId: root, parts: ["개념", "설명", "문제"], ctx: ctx(3) });
  assert.deepEqual([...p3.impact.removedItems].sort(), [a2, b1, c1].sort());
  const kept = (await db.query<{ k: { blocks: string[]; nodes: string[] } }>(`select public.kept_on_reapply($1, $2::uuid[], $3::uuid[]) as k`, [sid, p3.removeBlockIds, p3.removeNodeIds])).rows[0].k;
  assert.deepEqual([...kept.blocks].sort(), [a2, b1].sort(), "미리보기: 기록 달린 블록");
  const job3 = await apply(p3);
  assert.deepEqual([...(job3.created_ids.kept as { blocks: string[] }).blocks].sort(), [a2, b1].sort());
  assert.deepEqual((job3.created_ids.kept as { nodes: string[] }).nodes, [unit12], "남긴 블록이 든 단원도 남는다");
  assert.equal(await count(`select count(*)::int n from public.content_blocks where id = any($1::uuid[])`, [[a2, b1]]), 2);
  assert.equal(await count(`select count(*)::int n from public.content_blocks where id = $1`, [c1]), 0, "기록 없는 빠진 항목은 지운다");
  assert.equal(await count(`select count(*)::int n from public.quizzes where id = $1 and retired`, [id(992)]), 1, "지운 항목을 묻는 친구 문제는 숨긴다");
  assert.equal(await count(`select count(*)::int n from public.quiz_attempts where quiz_id = $1`, [quizA2]), 1, "풀이 기록은 남는다");
  assert.equal(await count(`select count(*)::int n from public.text_marks where subject_id = $1`, [sid]), 1);
  assert.equal(await count(`select count(*)::int n from public.user_notes where subject_id = $1`, [sid]), 1);

  // 지킴이: 살아 있는 문제 중 사라진 단원·항목을 가리키는 것 0
  assert.equal(await count(`select count(*)::int n from public.quizzes q where not q.retired and (
    not exists (select 1 from public.nodes n where n.id = q.node_id)
    or exists (select 1 from unnest(q.block_ids) x where not exists (select 1 from public.content_blocks b where b.id = x)))`), 0, "끊긴 문제 0");

  // 되돌리기: 다시 반영한 기록은 안 되고, 처음 반영도 기록이 달려 있으면 안 된다 (펜·포스트잇이 몰래 지워지지 않게)
  const jobId = async (rid: string) => (await db.query<{ id: string }>(`select id from public.ai_apply_jobs where request_id = $1`, [rid])).rows[0].id;
  await assert.rejects(db.query(`select public.undo_apply_job($1)`, [await jobId("wf:1장:3")]), /되돌릴 수 없어요/);
  await assert.rejects(db.query(`select public.undo_apply_job($1)`, [await jobId("wf:1장:1")]), /되돌릴 수 없어요/);
  assert.ok(job1 && job2);
});

// ── 2026-12-11 수업 대조: 검토 기록 · 빈 이름 · 한 번에 저장
const n = async (sql: string, args: unknown[] = []) => Number((await db.query<{ n: number }>(sql, args)).rows[0].n);
const can = async (role: string, what: "table" | "function", name: string, priv: string) =>
  (await db.query<{ ok: boolean }>(`select has_${what}_privilege($1, $2, $3) as ok`, [role, name, priv])).rows[0].ok;

test("빈 이름: 이미 든 빈 이름은 보이는 이름으로 바뀌고(지우지 않는다), 새로는 못 넣는다 — subjects · nodes · exams", async () => {
  const text = async (sql: string) => (await db.query<{ v: string }>(sql)).rows[0].v;
  assert.equal(await text(`select name v from public.subjects where id = '${BLANK_SUBJECT}'`), "이름 없는 과목");
  assert.equal(await text(`select label v from public.nodes where id = '${BLANK_NODE}'`), "(이름 없음)");
  assert.equal(await text(`select name v from public.exams where id = '${BLANK_EXAM}'`), "시험");
  assert.equal(await text(`select label v from public.nodes where id = '${NAMED_NODE}'`), "1.1 세포", "멀쩡한 이름은 그대로");
  await assert.rejects(db.query(`insert into public.subjects (owner_id, name) values ('${U}', '   ')`), /subjects_name_not_blank/);
  await assert.rejects(db.query(`update public.nodes set label = '' where id = '${NAMED_NODE}'`), /nodes_label_not_blank/);
  await assert.rejects(db.query(`insert into public.exams (subject_id, name) values ('${BLANK_SUBJECT}', E'\\n ')`), /exams_name_not_blank/);
  // 앞뒤 공백이 있어도 글자가 있으면 된다 (다듬기는 서버가 한다)
  await db.exec(`update public.nodes set label = ' 1.1 세포 ' where id = '${NAMED_NODE}'`);
  // not valid로 건 뒤 validate까지 끝났다 = 기존 행도 모두 확인됨
  assert.equal(await n(`select count(*)::int n from pg_constraint where conname in ('subjects_name_not_blank', 'nodes_label_not_blank', 'exams_name_not_blank') and convalidated`), 3);
});

test("공개 검토 기록: 승인 · 거절 · 내리기 · 잠금 풀기마다 누가 · 언제 한 줄, 과목 상태와 기록은 함께 바뀐다", async () => {
  const O = "a5a5a5a5-5555-5555-5555-555555555555"; // 과목 주인 (관리자 아님)
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${O}', 'o@ajou.ac.kr', '{"name":"주인"}')`);
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name, publish_requested_at) values ('${O}', '검토 과목', now() - interval '1 day') returning id`)).rows[0].id;
  const review = async (who: string, decision: string, subject = sid) =>
    (await db.query<{ s: { published: boolean; publish_locked: boolean; publish_requested_at: string | null } }>(`select public.review_publish($1, $2, $3) as s`, [subject, who, decision])).rows[0].s;
  const logs = async () => (await db.query<{ decision: string; reviewer_id: string; requested_at: string | null }>(
    `select decision, reviewer_id, requested_at from public.subject_publish_reviews where subject_id = $1 order by created_at`, [sid])).rows;

  // 관리자가 아닌 사람(주인 본인 포함)은 못 한다 — 상태도 기록도 그대로
  await assert.rejects(review(O, "approved"), /REVIEWER_NOT_ADMIN/);
  assert.equal((await logs()).length, 0);
  assert.equal(await n(`select count(*)::int n from public.subjects where id = $1 and not published and publish_requested_at is not null`, [sid]), 1);

  // 거절: 신청만 비우고, 누가 어떤 신청을 거절했는지 남는다
  assert.deepEqual(await review(U, "rejected").then((s) => [s.published, s.publish_requested_at]), [false, null]);
  const first = await logs();
  assert.deepEqual(first.map((r) => [r.decision, r.reviewer_id]), [["rejected", U]]);
  assert.ok(first[0].requested_at, "거절한 신청이 들어온 시각");
  // 기다리는 신청이 아니면(이미 처리 · 취소) 409감 — 기록도 안 남는다
  await assert.rejects(review(U, "approved"), /PUBLISH_NOT_PENDING/);
  assert.equal((await logs()).length, 1);

  // 다시 신청 → 승인 → 관리자가 내림(잠금) → 잠금 풀기
  await db.exec(`update public.subjects set publish_requested_at = now() where id = '${sid}'`);
  assert.equal((await review(U, "approved")).published, true);
  const down = await review(U, "taken_down");
  assert.deepEqual([down.published, down.publish_locked], [false, true]);
  await assert.rejects(review(U, "approved"), /PUBLISH_NOT_PENDING/); // 잠긴 과목은 승인할 신청이 없다
  assert.equal((await review(U, "unlocked")).publish_locked, false);
  assert.deepEqual((await logs()).map((r) => r.decision), ["rejected", "approved", "taken_down", "unlocked"]);

  await assert.rejects(review(U, "approved", id(999999)), /SUBJECT_NOT_FOUND/);
  await assert.rejects(review(U, "whatever"));
  // 브라우저 역할은 표 · 함수에 못 닿고, 서버도 쌓기 · 읽기만 (고치기 · 지우기 없음)
  for (const role of ["anon", "authenticated"]) {
    assert.equal(await can(role, "table", "public.subject_publish_reviews", "select"), false);
    assert.equal(await can(role, "function", "public.review_publish(uuid, uuid, text)", "execute"), false);
  }
  assert.equal(await can("service_role", "table", "public.subject_publish_reviews", "insert"), true);
  assert.equal(await can("service_role", "table", "public.subject_publish_reviews", "update"), false);
  assert.equal(await can("service_role", "table", "public.subject_publish_reviews", "delete"), false);
  // 과목을 지우면 그 과목의 기록도 함께
  await db.exec(`delete from public.subjects where id = '${sid}'`);
  assert.equal(await n(`select count(*)::int n from public.subject_publish_reviews where subject_id = $1`, [sid]), 0);
});

test("새 과목 + 시험은 한 번에: 시험에서 실패하면 과목도 남지 않는다 (create_subject_with_exams)", async () => {
  const O = "a6a6a6a6-6666-6666-6666-666666666666";
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${O}', 'p@ajou.ac.kr', '{"name":"새 주인"}')`);
  const create = (subject: object, exams: object[]) =>
    db.query<{ s: Record<string, unknown> }>(`select public.create_subject_with_exams($1::jsonb, $2::jsonb) as s`, [JSON.stringify(subject), JSON.stringify(exams)]);
  const owned = () => n(`select count(*)::int n from public.subjects where owner_id = $1`, [O]);
  const subject = { owner_id: O, name: "한 번에 과목", published: false, schedule: [{ dayOfWeek: "mon", startTime: "09:00", endTime: "10:15" }] };

  // 둘째 시험 이름이 비었다 → 첫 시험도, 과목도 없던 일
  await assert.rejects(create(subject, [{ name: "중간" }, { name: "  " }]), /exams_name_not_blank/);
  assert.equal(await owned(), 0, "반쪽(시험 없는 과목)이 남지 않는다");
  assert.equal(await n(`select count(*)::int n from public.exams where name = '중간' and subject_id not in (select id from public.subjects)`), 0);
  // 표에 없는 칸은 넣기 전에 걸린다
  await assert.rejects(create({ ...subject, no_such_column: 1 }, []), /없는 칸/);
  await assert.rejects(create({ ...subject, name: "" }, []), /subjects_name_not_blank/);
  assert.equal(await owned(), 0);

  // 성공: 안 보낸 칸은 표의 기본값, 시험의 과목은 방금 만든 과목으로 덮어쓴다
  const made = (await create(subject, [{ name: "중간", exam_type: "open-book", subject_id: LEGACY_SUBJECT }, { name: "기말", scope_node_ids: [] }])).rows[0].s;
  assert.equal(made.name, "한 번에 과목");
  assert.equal(made.visibility, "private");
  assert.equal(made.publish_locked, false);
  assert.ok(made.created_at);
  assert.deepEqual(made.schedule, subject.schedule);
  assert.equal(await n(`select count(*)::int n from public.exams where subject_id = $1`, [made.id]), 2);
  assert.equal(await n(`select count(*)::int n from public.exams where subject_id = $1 and name = '중간' and exam_type = 'open-book'`, [made.id]), 1);
  assert.equal(await n(`select count(*)::int n from public.exams where subject_id = $1 and name = '기말' and exam_type = 'undecided'`, [made.id]), 1);

  // 정해 둔 표에만 넣는다, 브라우저 역할은 못 부른다
  await assert.rejects(db.query(`select public.insert_json_row('profiles', '{"id":"${O}"}'::jsonb)`), /넣을 수 없는 표/);
  for (const fn of ["public.insert_json_row(text, jsonb)", "public.create_subject_with_exams(jsonb, jsonb)", "public.add_my_quizzes(jsonb, jsonb)"]) {
    assert.equal(await can("authenticated", "function", fn, "execute"), false);
    assert.equal(await can("anon", "function", fn, "execute"), false);
    assert.equal(await can("service_role", "function", fn, "execute"), true);
  }
});

test("내 문제 + 단원 연결은 한 번에: 연결에서 실패하면 문제도 남지 않는다 (add_my_quizzes)", async () => {
  const sid = (await db.query<{ id: string }>(`insert into public.subjects (owner_id, name) values ('${U}', '내 문제 한 번에') returning id`)).rows[0].id;
  const [unit, q1, q2] = [1201, 1202, 1203].map(id);
  await db.exec(`insert into public.nodes (id, subject_id, parent_id, position, kind, label) values ('${unit}', '${sid}', null, 'a0', 'unit', '1.1')`);
  const quiz = (qid: string) => ({
    id: qid, subject_id: sid, node_id: unit, format: "ox", source: "ai", question: "막은 두 겹이다", answer_index: 0, explanation: null, content_hash: "h",
    choices: [{ text: "O", explanation: "" }, { text: "X", explanation: "" }], block_ids: [], retired: false, author_id: U, share: "shared",
  });
  const add = (quizzes: object[], links: object[]) =>
    db.query<{ n: number }>(`select public.add_my_quizzes($1::jsonb, $2::jsonb) as n`, [JSON.stringify(quizzes), JSON.stringify(links)]);
  const saved = () => n(`select count(*)::int n from public.quizzes where id = any($1::uuid[])`, [[q1, q2]]);

  // 연결이 겹친다(같은 문제 · 단원 두 줄 = 기본 키) → 앞서 넣은 문제 두 개도 없던 일
  await assert.rejects(add([quiz(q1), quiz(q2)], [{ quiz_id: q1, node_id: unit, ord: 0 }, { quiz_id: q1, node_id: unit, ord: 1 }]));
  assert.equal(await saved(), 0, "단원에 안 달린 문제가 남지 않는다");
  // 없는 문제를 가리키는 연결도 마찬가지
  await assert.rejects(add([quiz(q1)], [{ quiz_id: id(1299), node_id: unit, ord: 0 }]));
  assert.equal(await saved(), 0);

  assert.equal((await add([quiz(q1), quiz(q2)], [{ quiz_id: q1, node_id: unit, ord: 0 }, { quiz_id: q2, node_id: unit, ord: 0 }])).rows[0].n, 2);
  assert.equal(await saved(), 2);
  assert.equal(await n(`select count(*)::int n from public.quiz_nodes where quiz_id = any($1::uuid[])`, [[q1, q2]]), 2);
  const row = (await db.query<{ choices: unknown[]; share: string; author_id: string }>(`select choices, share, author_id from public.quizzes where id = $1`, [q1])).rows[0];
  assert.deepEqual([row.choices.length, row.share, row.author_id], [2, "shared", U]);
});

test("이용권(subscriptions): 유료 요금제만 · 끝이 시작보다 뒤 · 주문 하나에 한 줄, 브라우저 역할은 표에 못 닿고 정책도 본인 줄만", async () => {
  const B = "55555555-5555-5555-5555-555555555555";
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${B}', 'b@ajou.ac.kr', '{"name":"구독"}') on conflict do nothing`);
  await db.query(`insert into public.subscriptions (user_id, plan, ends_at, order_id) values ($1, 'pro', now() + interval '30 days', 'ww_order_1')`, [B]);
  // 무료는 줄이 없다 — 'free'나 모르는 이름은 넣을 수 없다
  await assert.rejects(db.query(`insert into public.subscriptions (user_id, plan, ends_at) values ($1, 'free', now() + interval '30 days')`, [B]), /check/);
  await assert.rejects(db.query(`insert into public.subscriptions (user_id, plan, ends_at) values ($1, 'vip', now() + interval '30 days')`, [B]), /check/);
  // 끝이 시작보다 앞일 수 없다
  await assert.rejects(db.query(`insert into public.subscriptions (user_id, plan, starts_at, ends_at) values ($1, 'plus', now(), now() - interval '1 day')`, [B]), /check/);
  // 같은 주문으로 이용권이 두 번 켜지지 않는다
  await assert.rejects(db.query(`insert into public.subscriptions (user_id, plan, ends_at, order_id) values ($1, 'pro', now() + interval '30 days', 'ww_order_1')`, [B]), /unique|duplicate/);
  // 끝난 이용권도 지우지 않고 남는다 (읽을 때 시각으로 가른다)
  await db.query(`insert into public.subscriptions (user_id, plan, starts_at, ends_at) values ($1, 'plus', now() - interval '60 days', now() - interval '30 days')`, [B]);
  const alive = await db.query<{ plan: string }>(`select plan from public.subscriptions where user_id = $1 and starts_at <= now() and ends_at > now()`, [B]);
  assert.deepEqual(alive.rows.map((r) => r.plan), ["pro"]);
  const rls = await db.query<{ relrowsecurity: boolean }>(`select relrowsecurity from pg_class where oid = 'public.subscriptions'::regclass`);
  assert.equal(rls.rows[0]?.relrowsecurity, true);
  // 쓰기 정책이 없다 — 브라우저가 스스로 이용권을 만들 길이 정책에도 없다
  const policies = await db.query<{ cmd: string }>(`select cmd from pg_policies where schemaname = 'public' and tablename = 'subscriptions'`);
  assert.deepEqual(policies.rows.map((r) => r.cmd), ["SELECT"]);
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    try {
      await assert.rejects(db.query(`select * from public.subscriptions`), /permission denied/);
      await assert.rejects(db.query(`insert into public.subscriptions (user_id, plan, ends_at) values ($1, 'pro', now() + interval '30 days')`, [B]), /permission denied/);
    } finally {
      await db.exec(`reset role`);
    }
  }
});

test("AI 하루 횟수(ai_usage): 한도까지만 세고, 동시에 와도 넘지 않고, 실패하면 돌려주고, 브라우저 역할은 못 닿는다", async () => {
  const A = "66666666-6666-6666-6666-666666666666";
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'ai@ajou.ac.kr', '{"name":"질문"}') on conflict do nothing`);
  const take = async (limit: number) => (await db.query<{ use_day: string; used: number; ok: boolean }>(`select * from public.take_ai_use($1, $2)`, [A, limit])).rows[0]!;
  // 한도 5: 다섯 번은 되고 여섯 번째는 안 된다 (센 값도 그대로 5)
  for (let i = 1; i <= 5; i += 1) assert.deepEqual([(await take(5)).ok, i], [true, i]);
  const full = await take(5);
  assert.deepEqual([full.ok, full.used], [false, 5]);
  // 요금제가 올라 한도가 30이 되면 그날 이어서 센다
  assert.deepEqual([(await take(30)).used, (await take(30)).ok], [6, true]);
  // 동시에 10번: 한도 10까지 남은 3번만 통과한다 (7 → 10)
  const burst = await Promise.all(Array.from({ length: 10 }, () => take(10)));
  assert.equal(burst.filter((r) => r.ok).length, 3);
  assert.equal((await db.query<{ count: number }>(`select count from public.ai_usage where user_id = $1`, [A])).rows[0]?.count, 10);
  // 실패하면 한 번 돌려준다 — 그 날짜의 줄에서. 0 아래로는 안 내려간다
  const day = (await db.query<{ day: string }>(`select day::text from public.ai_usage where user_id = $1`, [A])).rows[0]!.day;
  await db.query(`select public.return_ai_use($1, $2::date)`, [A, day]);
  assert.equal((await take(10)).used, 10);
  for (let i = 0; i < 15; i += 1) await db.query(`select public.return_ai_use($1, $2::date)`, [A, day]);
  assert.equal((await db.query<{ count: number }>(`select count from public.ai_usage where user_id = $1`, [A])).rows[0]?.count, 0);
  // 한도가 0 이하면 한 번도 못 쓴다
  assert.equal((await take(0)).ok, false);
  // 하루의 경계는 한국 시간
  const kst = (await db.query<{ d: string }>(`select ((now() at time zone 'Asia/Seoul')::date)::text as d`)).rows[0]!.d;
  assert.equal(day, kst);
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    try {
      await assert.rejects(db.query(`select * from public.ai_usage`), /permission denied/);
      await assert.rejects(db.query(`select * from public.take_ai_use($1, 999)`, [A]), /permission denied/);
      await assert.rejects(db.query(`select public.return_ai_use($1, current_date)`, [A]), /permission denied/);
    } finally {
      await db.exec(`reset role`);
    }
  }
});

test("결제 주문(payment_orders): 같은 주문으로 두 번 승인해도 이용권은 한 줄, 이어 사면 끝에서 이어지고, 취소되면 끝나고, 브라우저 역할은 못 닿는다", async () => {
  const A = "77777777-7777-7777-7777-777777777777";
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'pay@ajou.ac.kr', '{"name":"결제"}') on conflict do nothing`);
  const order = (id: string, plan: string, amount: number) => db.query(`insert into public.payment_orders (order_id, user_id, plan, amount) values ($1, $2, $3, $4)`, [id, A, plan, amount]);
  const grant = async (id: string, key: string) => (await db.query<{ granted: boolean; pass_plan: string; pass_ends_at: string }>(`select * from public.grant_pass($1, $2, 30)`, [id, key])).rows[0]!;
  const passes = async () => (await db.query<{ order_id: string; days: number; starts_in: number }>(
    `select order_id, round(extract(epoch from ends_at - starts_at) / 86400)::int as days, round(extract(epoch from starts_at - now()) / 86400)::int as starts_in from public.subscriptions where user_id = $1 order by starts_at`, [A])).rows;

  await order("ww_order_000001", "pro", 12900);
  // 주문 번호 모양 · 요금제 · 금액은 표가 한 번 더 막는다
  await assert.rejects(order("짧", "pro", 12900), /check/);
  await assert.rejects(order("ww_order_bad_plan", "free", 12900), /check/);
  await assert.rejects(order("ww_order_zero", "pro", 0), /check/);

  // 동시에 다섯 번 승인해도 켜지는 것은 한 번 (주문 줄을 잠근다)
  const burst = await Promise.all(Array.from({ length: 5 }, () => grant("ww_order_000001", "pk_1")));
  assert.equal(burst.filter((r) => r.granted).length, 1);
  assert.ok(burst.every((r) => r.pass_plan === "pro"));
  assert.deepEqual(await passes(), [{ order_id: "ww_order_000001", days: 30, starts_in: 0 }]);
  assert.equal((await db.query<{ status: string; payment_key: string }>(`select status, payment_key from public.payment_orders where order_id = 'ww_order_000001'`)).rows[0]?.status, "paid");

  // 같은 요금제를 이어 사면 지금 것이 끝나는 날부터 30일 (남은 날을 버리지 않는다)
  await order("ww_order_000002", "pro", 12900);
  assert.equal((await grant("ww_order_000002", "pk_2")).granted, true);
  assert.deepEqual(await passes(), [{ order_id: "ww_order_000001", days: 30, starts_in: 0 }, { order_id: "ww_order_000002", days: 30, starts_in: 30 }]);

  // 한 결제 키는 한 주문에만 · 없는 주문 · 날 수 범위
  await order("ww_order_000003", "plus", 11900);
  await assert.rejects(grant("ww_order_000003", "pk_1"), /unique|duplicate/);
  await assert.rejects(grant("ww_order_none", "pk_9"), /order not found/);
  await assert.rejects(db.query(`select * from public.grant_pass('ww_order_000003', 'pk_3', 0)`), /days out of range/);

  // 취소: 그 주문의 이용권만 지금 끝난다(줄은 남는다). 두 번 불러도 한 번만
  assert.equal((await db.query<{ r: boolean }>(`select public.revoke_pass('ww_order_000001') as r`)).rows[0]?.r, true);
  assert.equal((await db.query<{ r: boolean }>(`select public.revoke_pass('ww_order_000001') as r`)).rows[0]?.r, false);
  const alive = (await db.query<{ order_id: string }>(`select order_id from public.subscriptions where user_id = $1 and ends_at > now() + interval '1 minute'`, [A])).rows;
  assert.deepEqual(alive, [{ order_id: "ww_order_000002" }]);
  assert.equal((await db.query<{ n: number }>(`select count(*)::int as n from public.subscriptions where user_id = $1`, [A])).rows[0]?.n, 2);
  // 취소된 주문은 다시 켜지지 않는다
  await assert.rejects(grant("ww_order_000001", "pk_1"), /not payable/);

  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    try {
      await assert.rejects(db.query(`select * from public.payment_orders`), /permission denied/);
      await assert.rejects(db.query(`insert into public.payment_orders (order_id, user_id, plan, amount) values ('ww_order_hack', $1, 'pro', 1)`, [A]), /permission denied/);
      await assert.rejects(db.query(`select * from public.grant_pass('ww_order_000003', 'pk_x', 30)`), /permission denied/);
      await assert.rejects(db.query(`select public.revoke_pass('ww_order_000002')`), /permission denied/);
    } finally {
      await db.exec(`reset role`);
    }
  }
});
