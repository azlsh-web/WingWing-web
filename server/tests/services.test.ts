jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
// 올라간 파일 검사는 tests/upload-policy.test.ts가 따로 본다 — 여기서는 "불렀는지"만
jest.mock("../src/utils/uploadPolicy", () => ({ ...jest.requireActual("../src/utils/uploadPolicy"), verifyUploaded: jest.fn(async () => undefined) }));
import { verifyUploaded } from "../src/utils/uploadPolicy";
import { getSupabase } from "../src/config/supabase";
import * as access from "../src/services/access.service";
import * as accessRequests from "../src/services/access-requests.service";
import * as billing from "../src/services/billing.service";
import * as content from "../src/services/content.service";
import * as files from "../src/services/files.service";
import * as mine from "../src/services/my-quizzes.service";
import * as records from "../src/services/records.service";
import * as subjects from "../src/services/subjects.service";
import * as workbench from "../src/services/workbench.service";
import * as people from "../src/services/people.service";
import * as presence from "../src/services/presence.service";
import type { AppUser } from "../src/types/auth.types";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const OTHER = "44444444-4444-4444-8444-444444444444";
const PUB = "33333333-3333-4333-8333-333333333333";
const PRIV = "55555555-5555-4555-8555-555555555555";
const ALIEN = "66666666-6666-4666-8666-666666666666";
const QUIZ = "77777777-7777-4777-8777-777777777777";
const PUB_QUIZ = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PUB_QUIZ2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SOLVE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FRIEND = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"; // 친구(viewer)가 만든 비공개 과목

const user = (id: string, userType: "user" | "admin", canView: boolean, canMake = canView): AppUser => ({
  id, email: `${id.slice(0, 4)}@ajou.ac.kr`, name: "이름", nickname: null, avatar: "", prefs: {}, provider: "email", userType, isActive: true,
  canView: userType === "admin" || canView, canMake: userType === "admin" || (canView && canMake), createdAt: "", updatedAt: "",
});
const admin = user(ADMIN, "admin", true);
const viewer = user(USER, "user", true);
const stranger = user(USER, "user", false);
const reader = user(USER, "user", true, false); // 아주대 열람자, 만들기 승인 전

const DAY = 86_400_000;
/** 이용권 한 줄: 지금 기준 며칠 전에 시작해 며칠 뒤에 끝나는가 */
const pass = (userId: string, plan: "plus" | "pro", fromDays: number, toDays: number, orderId?: string): Record<string, unknown> => ({
  user_id: userId, plan, starts_at: new Date(Date.now() + fromDays * DAY).toISOString(), ends_at: new Date(Date.now() + toDays * DAY).toISOString(), order_id: orderId ?? null,
});

/** 아주 작은 메모리 Supabase 대역 — eq·in 거르기와 insert·update·delete·rpc만 */
type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let rpcCalls: { fn: string; args: Row }[];
let rpcResult: unknown;
let removed: string[] = [];
const DUPLICATE = { code: "23505", message: "duplicate key value violates unique constraint" };
/** 2026-12-11 DB 함수의 흉내 (진짜 SQL은 tests/migrations.postgres.ts가 PGlite에서 본다) — 여기서는 서비스가 무엇을 넘기고 오류를 어떻게 옮기는지 */
const DB_FUNCTIONS: Record<string, (args: Row) => unknown> = {
  review_publish: ({ p_subject_id, p_reviewer_id, p_decision }) => {
    if (!(tables.profiles ?? []).some((p) => p.id === p_reviewer_id && p.user_type === "admin")) throw { code: "42501", message: "REVIEWER_NOT_ADMIN" };
    const s = (tables.subjects ?? []).find((r) => r.id === p_subject_id);
    if (!s) throw { code: "P0001", message: "SUBJECT_NOT_FOUND" };
    if ((p_decision === "approved" || p_decision === "rejected") && (s.publish_requested_at == null || s.published === true || s.publish_locked === true)) throw { code: "P0001", message: "PUBLISH_NOT_PENDING" };
    (tables.subject_publish_reviews ??= []).push({ subject_id: s.id, reviewer_id: p_reviewer_id, decision: p_decision, requested_at: s.publish_requested_at ?? null, created_at: `t${(tables.subject_publish_reviews ?? []).length}` });
    if (p_decision === "approved") s.published = true;
    if (p_decision === "taken_down") { s.published = false; s.publish_locked = true; }
    if (p_decision === "unlocked") s.publish_locked = false; else s.publish_requested_at = null;
    return s;
  },
  create_subject_with_exams: ({ p_subject, p_exams }) => {
    const subject = { id: `id-${(tables.subjects ?? []).length + 1}`, ...(p_subject as Row) };
    (tables.subjects ??= []).push(subject);
    for (const e of p_exams as Row[]) {
      if (e.exam_type === "없는 종류") throw { code: "23514", message: "violates check constraint" };
      (tables.exams ??= []).push({ ...e, subject_id: subject.id });
    }
    return subject;
  },
  add_my_quizzes: ({ p_quizzes, p_links }) => {
    (tables.quizzes ??= []).push(...(p_quizzes as Row[]));
    for (const l of p_links as Row[]) {
      if ((tables.quiz_nodes ?? []).some((old) => old.quiz_id === l.quiz_id && old.node_id === l.node_id)) throw DUPLICATE;
      (tables.quiz_nodes ??= []).push(l);
    }
    return (p_quizzes as Row[]).length;
  },
};
function fakeClient() {
  const from = (table: string) => {
    let rows = () => (tables[table] ??= []);
    const filters: ((r: Row) => boolean)[] = [];
    let action: "select" | "insert" | "update" | "delete" | "upsert" = "select";
    let payload: Row | Row[] = {};
    const sorts: [string, boolean][] = [];
    let slice: [number, number] | null = null; // range(from, to) — 진짜 Supabase처럼 한 번에 1000줄까지만
    const run = () => {
      const match = (r: Row) => filters.every((f) => f(r));
      if (action === "insert" || action === "upsert") {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: r.id ?? `id-${rows().length + 1}`, ...r }));
        // 진짜 DB처럼: 같은 id(기본 키)를 또 넣으면 23505
        if (action === "insert" && list.some((r) => rows().some((old) => old.id === r.id))) throw DUPLICATE;
        rows().push(...list);
        return list;
      }
      if (action === "update") return rows().filter(match).map((r) => Object.assign(r, payload));
      if (action === "delete") {
        const kept = rows().filter((r) => !match(r));
        const gone = rows().filter(match);
        tables[table] = kept;
        rows = () => tables[table]!;
        return gone;
      }
      const found = rows().filter(match);
      // order(): 둘 다 값이 있을 때만 견준다 (칸이 없는 대역 행은 넣은 순서 그대로)
      for (const [c, asc] of [...sorts].reverse()) found.sort((x, y) => (x[c] == null || y[c] == null || x[c] === y[c] ? 0 : (x[c]! < y[c]! ? -1 : 1) * (asc ? 1 : -1)));
      return slice ? found.slice(slice[0], slice[1] + 1) : found.slice(0, 1000);
    };
    const safe = (): { data: Row[]; error: typeof DUPLICATE | null } => {
      try { return { data: run(), error: null }; } catch (e) { if (e === DUPLICATE) return { data: [], error: DUPLICATE }; throw e; }
    };
    const q = {
      select: () => q,
      insert: (p: Row | Row[]) => ((action = "insert"), (payload = p), q),
      upsert: (p: Row | Row[]) => ((action = "upsert"), (payload = p), q),
      update: (p: Row) => ((action = "update"), (payload = p), q),
      delete: () => ((action = "delete"), q),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), q),
      gte: (c: string, v: unknown) => (filters.push((r) => r[c] != null && String(r[c]) >= String(v)), q),
      // not(c, "is", null)만
      not: (c: string, _op: "is", v: unknown) => (filters.push((r) => (r[c] ?? null) !== v), q),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
      is: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? null) === v), q),
      // "a.eq.x,b.eq.true" 꼴만
      or: (expr: string) => (filters.push((r) => expr.split(",").some((part) => { const [c, , v] = part.split("."); return String(r[c!]) === v; })), q),
      order: (c: string, o?: { ascending?: boolean }) => (sorts.push([c, o?.ascending !== false]), q),
      limit: () => q,
      range: (from: number, to: number) => ((slice = [from, Math.min(to, from + 999)]), q),
      maybeSingle: async () => { const r = safe(); return r.error ? { data: null, error: r.error } : { data: r.data[0] ?? null, error: null }; },
      single: async () => { const r = safe(); return r.error ? { data: null, error: r.error } : { data: r.data[0] ?? null, error: null }; },
      then: (resolve: (v: { data: Row[] | null; error: typeof DUPLICATE | null; count: number }) => void) => { const r = safe(); resolve({ data: r.error ? null : r.data, error: r.error, count: r.data.length }); },
    };
    return q;
  };
  return {
    from,
    rpc: async (fn: string, args: Row) => {
      rpcCalls.push({ fn, args });
      const fake = DB_FUNCTIONS[fn];
      if (!fake) return { data: rpcResult, error: null };
      // 진짜 함수처럼: 중간에 실패하면 앞에 넣은 것도 없던 일 (트랜잭션)
      const before = structuredClone(tables);
      try { return { data: fake(args), error: null }; } catch (e) { tables = before; return { data: null, error: e as { code?: string; message: string } }; }
    },
    storage: { from: () => ({
      createSignedUploadUrl: async (path: string) => ({ data: { path, token: `t:${path}` }, error: null }),
      createSignedUrl: async (path: string) => ({ data: { signedUrl: `signed:${path}` }, error: null }),
      createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `signed:${path}`, error: null })), error: null }),
      remove: async (paths: string[]) => (removed.push(...paths), { error: null }),
    }) },
  };
}
beforeEach(() => {
  tables = {
    subjects: [
      { id: PUB, owner_id: ADMIN, published: true, pen_enabled: true },
      { id: PRIV, owner_id: ADMIN, published: false },
      { id: ALIEN, owner_id: OTHER, published: true, publish_locked: false },
      { id: FRIEND, owner_id: USER, published: false, publish_locked: false },
    ],
    nodes: [{ id: "n1", subject_id: PUB }],
    // node = select("kind, node:nodes(subject_id)")로 이어 붙인 것 (가짜 DB는 이어 붙이기를 몰라 미리 넣어 둔다)
    content_blocks: [
      { id: "b1", node_id: "n1" },
      { id: "88888888-8888-4888-8888-888888888888", node_id: "n1", kind: "concept", node: { subject_id: PUB } },
      { id: "77777777-7777-4777-8777-777777777777", node_id: "n1", kind: "supplement", node: { subject_id: PUB } },
    ],
    quizzes: [{ id: QUIZ, subject_id: PRIV }],
    profiles: [{ id: ADMIN, user_type: "admin", is_active: true }],
  };
  rpcCalls = [];
  rpcResult = null;
  removed = [];
  jest.mocked(getSupabase).mockReturnValue(fakeClient() as unknown as ReturnType<typeof getSupabase>);
});

describe("과목 접근 (access.service)", () => {
  test("읽기: 주인이거나 공개+열람 권한", () => {
    expect(access.canRead(viewer, { id: PUB, owner_id: ADMIN, published: true })).toBe(true);
    expect(access.canRead(stranger, { id: PUB, owner_id: ADMIN, published: true })).toBe(false);
    expect(access.canRead(viewer, { id: PRIV, owner_id: ADMIN, published: false })).toBe(false);
    expect(access.canRead(admin, { id: PRIV, owner_id: ADMIN, published: false })).toBe(true);
  });
  test("고치기: 주인이고 만들기 승인됨(관리자 또는 친구). 남의 과목은 관리자도 404", async () => {
    await expect(access.requireOwn(admin, PUB)).resolves.toMatchObject({ id: PUB });
    await expect(access.requireOwn(admin, ALIEN)).rejects.toMatchObject({ statusCode: 404 });
    await expect(access.requireOwn(admin, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    await expect(access.requireOwn(viewer, PUB)).rejects.toMatchObject({ statusCode: 404 });
    await expect(access.requireOwn(viewer, FRIEND)).resolves.toMatchObject({ id: FRIEND });
    // 승인이 없으면(신청 전·취소) 자기 과목이어도 못 고친다
    await expect(access.requireOwn(stranger, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    // 열람만 되는 사람(만들기 승인 전)도 자기 과목을 못 고친다 — 읽기는 된다
    await expect(access.requireOwn(reader, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    expect(access.canRead(reader, { id: FRIEND, owner_id: USER, published: false })).toBe(true);
  });
  test("목록: 내 과목(비공개 포함) 먼저 + 남의 공개 과목 전부(담지 않아도). 친구의 비공개 과목은 관리자에게도 안 보인다", async () => {
    // 공개 과목은 담지 않아도 홈에 뜬다 (2026-12-13 — 12-08엔 담아야 떴다)
    expect((await subjects.listSubjects(viewer)).map((r) => r.id).sort()).toEqual([FRIEND, PUB, ALIEN].sort());
    expect((await subjects.listSubjects(viewer))[0]!.id).toBe(FRIEND);
    // 아주대 계정이 아니면(열람 권한 없음) 남의 공개 과목도 안 뜬다
    expect((await subjects.listSubjects(stranger)).map((r) => r.id)).toEqual([FRIEND]);
    await subjects.addToShelf(ALIEN, viewer);
    expect(tables.subject_shelf).toEqual([expect.objectContaining({ user_id: USER, subject_id: ALIEN })]);
    await subjects.addToShelf(FRIEND, viewer); // 내 과목은 담지 않는다(늘 홈에 있다)
    expect(tables.subject_shelf).toHaveLength(1);
    // 내려진 과목은 빠진다
    tables.subjects!.find((r) => r.id === ALIEN)!.published = false;
    expect((await subjects.listSubjects(viewer)).map((r) => r.id)).not.toContain(ALIEN);
    // 비공개 · 남의 비공개 과목은 담지 못한다(읽을 수 없어 404)
    await expect(subjects.addToShelf(PRIV, viewer)).rejects.toMatchObject({ statusCode: 404 });
    await subjects.removeFromShelf(ALIEN, viewer);
    expect(tables.subject_shelf).toHaveLength(0);
    const adminIds = (await subjects.listSubjects(admin)).map((r) => r.id);
    expect(adminIds).not.toContain(FRIEND);
    expect(adminIds.sort()).toEqual([PUB, PRIV].sort());
  });
  test("🔍 공개 과목 목록: 남의 공개 과목 + 담았는지 + 만든 사람 닉네임", async () => {
    tables.profiles = [{ id: ADMIN, nickname: "관리" }, { id: OTHER, nickname: null }];
    tables.subject_shelf = [{ user_id: USER, subject_id: PUB }];
    const list = await subjects.listPublicSubjects(viewer);
    expect(list.map((r) => [r.id, r.added, r.owner_name]).sort()).toEqual([[ALIEN, false, "익명"], [PUB, true, "관리"]].sort());
    expect(list.map((r) => r.id)).not.toContain(FRIEND); // 내 과목은 담을 것이 아니다
  });
  test("공개: 주인은 직접 못 켜고, 관리자는 남의 과목을 내리기(잠금)·잠금 풀기만", async () => {
    tables.subjects!.find((r) => r.id === FRIEND)!.published = true; // 승인돼 공개된 친구 과목
    await expect(content.updateSubject(FRIEND, { name: "바꿈" }, admin)).rejects.toMatchObject({ statusCode: 403 });
    await expect(content.updateSubject(FRIEND, { published: false }, admin)).resolves.toMatchObject({ published: false, publish_locked: true });
    await expect(content.updateSubject(FRIEND, { published: true }, viewer)).rejects.toMatchObject({ statusCode: 403 });
    // 주인은 잠금 · 신청 칸을 직접 못 바꾼다(서버 칸)
    await content.updateSubject(FRIEND, { publish_locked: false, publish_requested_at: "2026-01-01", name: "생명" }, viewer);
    expect(tables.subjects!.find((r) => r.id === FRIEND)).toMatchObject({ publish_locked: true, name: "생명" });
    expect(tables.subjects!.find((r) => r.id === FRIEND)!.publish_requested_at ?? null).toBeNull();
    // 잠긴 과목은 공개 신청도 못 한다
    await expect(content.requestPublish(FRIEND, viewer)).rejects.toMatchObject({ statusCode: 403 });
    await content.updateSubject(FRIEND, { publish_locked: false }, admin);
    // 잠금을 풀어도 주인이 직접 켜지는 못한다 — 신청 → 승인
    await expect(content.updateSubject(FRIEND, { published: true }, viewer)).rejects.toMatchObject({ statusCode: 403 });
  });
  test("공개 신청 → 관리자 승인 · 거절, 주인은 취소 · 내리기", async () => {
    tables.profiles!.push({ id: USER, name: "친구", nickname: "친" });
    const asked = await content.requestPublish(FRIEND, viewer);
    expect(asked).toMatchObject({ published: false });
    expect(asked.publish_requested_at).toEqual(expect.any(String));
    // 남의 과목은 신청 못 한다
    await expect(content.requestPublish(PRIV, viewer)).rejects.toMatchObject({ statusCode: 404 });
    await expect(content.listPublishRequests()).resolves.toEqual([expect.objectContaining({ id: FRIEND, ownerName: "친구", ownerNickname: "친" })]);
    // 거절 = 신청만 비움 → 다시 신청할 수 있다
    await expect(content.reviewPublish(FRIEND, "reject", admin)).resolves.toMatchObject({ published: false, publish_requested_at: null });
    await expect(content.reviewPublish(FRIEND, "approve", admin)).rejects.toMatchObject({ statusCode: 409 }); // 기다리는 신청이 아님
    await content.requestPublish(FRIEND, viewer);
    await content.cancelPublishRequest(FRIEND, viewer);
    await expect(content.listPublishRequests()).resolves.toEqual([]);
    await content.requestPublish(FRIEND, viewer);
    await expect(content.reviewPublish(FRIEND, "approve", admin)).resolves.toMatchObject({ published: true, publish_requested_at: null });
    // 주인은 내릴 수 있다 — 다시 공개하려면 다시 신청
    await expect(content.updateSubject(FRIEND, { published: false }, viewer)).resolves.toMatchObject({ published: false });
    await expect(content.reviewPublish(ALIEN, "approve", admin)).rejects.toMatchObject({ statusCode: 409 });
    await expect(content.reviewPublish("x", "approve", admin)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("관리자 본인 과목은 신청 = 바로 공개, 새 과목은 본문에 published가 있어도 비공개", async () => {
    await expect(content.requestPublish(PRIV, admin)).resolves.toMatchObject({ published: true, publish_requested_at: null });
    tables.subjects = tables.subjects!.filter((r) => r.id !== FRIEND); // 한 사람 1과목이라 빈손으로 시작
    const made = await content.createSubject({ name: "새 과목", published: true }, viewer);
    expect(made).toMatchObject({ owner_id: USER, published: false });
  });
  test("과목 수: 요금제를 따른다 — 무료 1 · 플러스 2 · 프로 8, 관리자는 제한 없음", async () => {
    // viewer는 이미 FRIEND 1과목 — 무료는 하나 더가 막힌다
    await expect(content.createSubject({ name: "둘" }, viewer)).rejects.toMatchObject({ statusCode: 409, message: "무료 요금제는 과목을 1개까지 만들 수 있어요. 더 만들려면 요금제를 올려 주세요." });
    // 플러스 이용권이 살아 있으면 2개까지
    tables.subscriptions = [pass(USER, "plus", -1, 29)];
    await expect(content.createSubject({ name: "둘" }, viewer)).resolves.toMatchObject({ owner_id: USER });
    await expect(content.createSubject({ name: "셋" }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    // 프로는 8개까지
    tables.subscriptions = [pass(USER, "pro", -1, 29)];
    for (const name of ["셋", "넷", "다섯", "여섯", "일곱", "여덟"]) await content.createSubject({ name }, viewer);
    await expect(content.createSubject({ name: "아홉" }, viewer)).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining("8개까지") });
    // 남의 이용권은 내 한도를 바꾸지 않는다
    tables.subscriptions = [pass(OTHER, "pro", -1, 29)];
    await expect(content.createSubject({ name: "아홉" }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    for (const name of ["가", "나", "다"]) await content.createSubject({ name }, admin);
    expect(tables.subjects!.filter((r) => r.owner_id === ADMIN).length).toBe(5);
  });
  test("이용권이 끝나면 저절로 무료 — 한도를 넘은 과목은 그대로 남고 새로 만들기만 막힌다", async () => {
    tables.subscriptions = [pass(USER, "pro", -40, -10)]; // 열흘 전에 끝남
    await expect(billing.currentPlan(USER)).resolves.toEqual({ plan: "free", endsAt: null });
    tables.subjects!.push({ id: "extra-1", owner_id: USER, published: false }, { id: "extra-2", owner_id: USER, published: false }); // 프로 때 만든 과목들
    await expect(content.createSubject({ name: "더" }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    expect(tables.subjects!.filter((r) => r.owner_id === USER).length).toBe(3); // 지우지 않았다
  });
  test("주인 바꾸기: 아주대 · 관리자 활성 계정만(만들기 신청 없이), 바꾸면 새 주인이 고친다", async () => {
    tables.profiles = [
      { id: USER, email: "user@ajou.ac.kr", user_type: "user", is_active: true },
      { id: OTHER, email: "other@gmail.com", user_type: "user", is_active: true },
      { id: ADMIN, email: "admin@ajou.ac.kr", user_type: "admin", is_active: true },
    ];
    tables.access_grants = [{ user_id: OTHER }]; // 옛 만들기 권한 표는 보지 않는다
    // 아주대 아님(OTHER)·없는 계정은 거절
    await expect(content.setSubjectOwner(PRIV, { owner_id: OTHER })).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.setSubjectOwner(PRIV, { owner_id: SOLVE })).rejects.toMatchObject({ statusCode: 400 });
    // 다른 칸을 끼워 넣지 못한다
    await expect(content.setSubjectOwner(PRIV, { owner_id: ADMIN, published: true })).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.setSubjectOwner(PRIV, { owner_id: USER })).resolves.toMatchObject({ owner_id: USER });
    await expect(access.requireOwn(viewer, PRIV)).resolves.toMatchObject({ id: PRIV });
    await expect(access.requireOwn(admin, PRIV)).rejects.toMatchObject({ statusCode: 404 });
    // 돌려받기 — 관리자도 주인이 될 수 있다
    await expect(content.setSubjectOwner(PRIV, { owner_id: ADMIN })).resolves.toMatchObject({ owner_id: ADMIN });
  });
  test("블록은 목차를 거쳐 과목을 찾는다", async () => {
    await expect(access.subjectOf("content_blocks", "b1")).resolves.toBe(PUB);
  });
});

describe("목차 순서", () => {
  const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "aaaaaaaa-0000-4000-8000-000000000002", C = "aaaaaaaa-0000-4000-8000-000000000003";
  const K = "aaaaaaaa-0000-4000-8000-000000000004";
  beforeEach(() => {
    tables.nodes = [
      { id: A, subject_id: PUB, parent_id: null, position: "a0" },
      { id: B, subject_id: PUB, parent_id: null, position: "a0" }, // 같은 위치값(실제로 있던 일)도 새 순서로 풀린다
      { id: C, subject_id: PUB, parent_id: null, position: "a1" },
      { id: K, subject_id: PUB, parent_id: A, position: "a0" },
    ];
  });
  test("형제 전부를 받은 순서대로 a0·a1·a2", async () => {
    await content.reorderNodes(PUB, { parent_id: null, ids: [C, A, B] }, admin);
    const pos = Object.fromEntries(tables.nodes!.map((n) => [n.id, n.position]));
    expect([pos[C], pos[A], pos[B]]).toEqual(["a0", "a1", "a2"]);
    expect(pos[K]).toBe("a0"); // 다른 부모는 그대로
  });
  test("형제가 빠지거나 남의 노드·다른 부모 노드가 섞이면 400, 남의 과목은 404", async () => {
    await expect(content.reorderNodes(PUB, { parent_id: null, ids: [C, A] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.reorderNodes(PUB, { parent_id: null, ids: [C, A, K] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.reorderNodes(PUB, { parent_id: null, ids: [C, A, A] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.reorderNodes(PUB, { parent_id: null, ids: ["x"] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.reorderNodes(ALIEN, { parent_id: null, ids: [] }, admin)).rejects.toMatchObject({ statusCode: 404 });
    await expect(content.reorderNodes(PUB, { parent_id: null, ids: [C, A, B] }, viewer)).rejects.toMatchObject({ statusCode: 404 });
  });
  test("순서 키는 fractional-indexing 정수 키", () => {
    expect(content.orderKey(0)).toBe("a0");
    expect(content.orderKey(61)).toBe("az");
    expect(content.orderKey(62)).toBe("b10");
    expect(content.orderKey(63) > content.orderKey(62)).toBe(true);
  });
});

describe("🪄 만들기 작업대", () => {
  test("주인만 읽고 쓴다, 마지막으로 읽은 뒤 바뀌었으면 409", async () => {
    await expect(workbench.getWorkbench(FRIEND, viewer)).resolves.toEqual({ data: {}, updatedAt: null });
    await expect(workbench.getWorkbench(FRIEND, admin)).rejects.toMatchObject({ statusCode: 404 });
    const { updatedAt } = await workbench.saveWorkbench(FRIEND, { data: { processed: { chapters: [] } }, base: null }, viewer);
    const got = await workbench.getWorkbench(FRIEND, viewer);
    expect(got.data).toEqual({ processed: { chapters: [] } });
    await expect(workbench.saveWorkbench(FRIEND, { data: {}, base: null }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    await expect(workbench.saveWorkbench(FRIEND, { data: {}, base: updatedAt.replace("Z", "+00:00") }, viewer)).resolves.toHaveProperty("updatedAt");
    await expect(workbench.saveWorkbench(PUB, { data: {} }, viewer)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("열람 신청", () => {
  test("신청자 칸은 검증한 사용자로, 이미 볼 수 있으면 409", async () => {
    const made = await accessRequests.createAccessRequest({ message: " 보고 싶어요 ", requesterId: OTHER }, stranger);
    expect(made).toMatchObject({ requesterId: USER, message: "보고 싶어요", status: "pending" });
    await expect(accessRequests.createAccessRequest({}, viewer)).rejects.toMatchObject({ statusCode: 409 });
  });
  test("거절은 status=rejected만, 대기 중이 아니면 409", async () => {
    tables.access_requests = [{ id: 1, status: "approved" }];
    await expect(accessRequests.rejectAccessRequest("1", { status: "approved" }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(accessRequests.rejectAccessRequest("1", { status: "rejected" }, admin)).rejects.toMatchObject({ statusCode: 409 });
    await expect(accessRequests.rejectAccessRequest("x", { status: "rejected" }, admin)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("승인은 DB 함수 하나 (검토자 = 요청한 관리자)", async () => {
    rpcResult = [{ user_id: USER, source_request_id: 1, granted_by: ADMIN, created_at: "t" }];
    await expect(accessRequests.approveAccessRequest("1", admin)).resolves.toMatchObject({ userId: USER, sourceRequestId: 1 });
    expect(rpcCalls).toEqual([{ fn: "approve_wingwing_access_request", args: { p_request_id: 1, p_reviewer_id: ADMIN } }]);
  });
});

describe("자기 기록", () => {
  test("본문의 user_id는 버리고 검증한 사용자로 저장", async () => {
    const mark = await records.addMark(PUB, { block_id: "88888888-8888-4888-8888-888888888888", quote: "세포", occurrence: 0, style: "highlight", color: "yellow", user_id: OTHER }, viewer);
    expect(mark).toMatchObject({ user_id: USER, subject_id: PUB });
  });
  test("펜 목록은 1000개를 넘어도 다 온다 (한 번에 1000줄 제한 — 넘친 표시가 새로고침하면 사라졌다)", async () => {
    tables.text_marks = Array.from({ length: 2500 }, (_, i) => ({ id: `m${String(i).padStart(4, "0")}`, user_id: USER, subject_id: PUB }));
    tables.text_marks.push({ id: "other", user_id: OTHER, subject_id: PUB });
    const list = await records.listMarks(PUB, viewer);
    expect(list).toHaveLength(2500);
    expect(new Set(list.map((m) => m.id)).size).toBe(2500);
  });
  test("펜: 펫쌤 설명·문제 글에도 쓰고(그 과목 것만), 친구는 관리자가 펜을 켠 과목에서만", async () => {
    const mark = { quote: "세포", occurrence: 0, style: "highlight", color: "yellow" };
    await expect(records.addMark(PUB, { ...mark, block_id: "77777777-7777-4777-8777-777777777777" }, viewer)).resolves.toMatchObject({ user_id: USER });
    tables.quizzes!.push({ id: PUB_QUIZ, subject_id: PUB });
    await expect(records.addMark(PUB, { ...mark, quiz_id: PUB_QUIZ, quiz_part: "c2" }, viewer)).resolves.toMatchObject({ quiz_id: PUB_QUIZ, quiz_part: "c2" });
    await expect(records.addMark(PUB, { ...mark, quiz_id: PUB_QUIZ, quiz_part: "z9" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.addMark(PUB, { ...mark, quiz_id: QUIZ, quiz_part: "q" }, viewer)).rejects.toMatchObject({ statusCode: 404 }); // 다른 과목 문제
    tables.subjects![0]!.pen_enabled = false;
    access.clearSubjectAccess(PUB); // 서버에서 과목 정보를 고치면 하는 일 (content.updateSubject)
    await expect(records.addMark(PUB, { ...mark, block_id: "88888888-8888-4888-8888-888888888888" }, viewer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(records.addMark(PUB, { ...mark, block_id: "88888888-8888-4888-8888-888888888888" }, admin)).resolves.toMatchObject({ user_id: ADMIN });
  });
  test("내 화면 글: 그 과목 블록·노드만, 다시 저장하면 덮어쓰고, 원래대로는 내 것만 지운다", async () => {
    tables.user_text_edits = [];
    tables.nodes![0]!.id = "66666666-6666-4666-8666-666666666666";
    const block = "88888888-8888-4888-8888-888888888888";
    await expect(records.saveTextEdit(PUB, { block_id: block, text: "내 개념", user_id: OTHER }, viewer)).resolves.toMatchObject({ user_id: USER, block_id: block, text: "내 개념" });
    await records.saveTextEdit(PUB, { block_id: block, text: "또 고침" }, viewer);
    expect(tables.user_text_edits.filter((e) => e.block_id === block)).toHaveLength(1);
    expect(tables.user_text_edits[0]).toMatchObject({ text: "또 고침" });
    await expect(records.saveTextEdit(PUB, { node_id: "66666666-6666-4666-8666-666666666666", text: "  " }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.saveTextEdit(PRIV, { block_id: block, text: "x" }, viewer)).rejects.toMatchObject({ statusCode: 404 }); // 못 읽는 과목
    await records.deleteTextEdit(PUB, { block_id: block }, viewer);
    expect(tables.user_text_edits).toHaveLength(0);
  });
  test("🕘 내 버전: 그 자리의 내 것만, 못 읽는 과목은 404, 자리 없이는 400", async () => {
    const block = "88888888-8888-4888-8888-888888888888";
    tables.user_text_edit_versions = [
      { id: "v1", user_id: USER, subject_id: PUB, block_id: block, text: "내 것", created_at: "2026-12-02T01:00:00Z" },
      { id: "v2", user_id: OTHER, subject_id: PUB, block_id: block, text: "남의 것", created_at: "2026-12-02T02:00:00Z" },
    ];
    const rows = await records.listTextEditVersions(PUB, { block_id: block, user_id: OTHER }, viewer);
    expect(rows.map((r) => r.text)).toEqual(["내 것"]);
    await expect(records.listTextEditVersions(PRIV, { block_id: block }, viewer)).rejects.toMatchObject({ statusCode: 404 });
    await expect(records.listTextEditVersions(PUB, {}, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.listTextEditVersions(PUB, { block_id: "x' or 1=1" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("비공개 과목의 문제에는 풀이를 못 남긴다", async () => {
    await expect(records.addAttempt({ quiz_id: QUIZ, solve_id: SOLVE, selected_choice: 1, is_correct: true, content_hash: "h" }, viewer)).rejects.toMatchObject({ statusCode: 404 });
  });
  test("풀이: solve_id는 UUID 필수, peeked는 없으면 false, user_id는 토큰으로", async () => {
    tables.quizzes!.push({ id: PUB_QUIZ, subject_id: PUB });
    const base = { quiz_id: PUB_QUIZ, selected_choice: 1, is_correct: false, content_hash: "h" };
    await expect(records.addAttempt(base, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.addAttempt({ ...base, solve_id: "s1" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.addAttempt({ ...base, solve_id: SOLVE, peeked: "yes" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    const first = await records.addAttempt({ ...base, solve_id: SOLVE, user_id: OTHER }, viewer);
    expect(first).toMatchObject({ solve_id: SOLVE, peeked: false, user_id: USER, is_correct: false });
    // 틀리고 다시 고른 것 — 같은 풀이에 한 줄 더
    const again = await records.addAttempt({ ...base, solve_id: SOLVE, selected_choice: 0, is_correct: true, peeked: true }, viewer);
    expect(again).toMatchObject({ solve_id: SOLVE, peeked: true, is_correct: true });
    expect(tables.quiz_attempts!.filter((r) => r.solve_id === SOLVE)).toHaveLength(2);
  });
  test("풀이: 같은 id로 두 번 보내도 한 줄 (응답을 못 받아 다시 보낸 요청)", async () => {
    tables.quizzes!.push({ id: PUB_QUIZ, subject_id: PUB });
    const ATTEMPT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const body = { id: ATTEMPT, quiz_id: PUB_QUIZ, solve_id: SOLVE, selected_choice: 1, is_correct: false, content_hash: "h" };
    const first = await records.addAttempt(body, viewer);
    const again = await records.addAttempt(body, viewer);
    expect(again).toEqual(first);
    expect(tables.quiz_attempts).toHaveLength(1);
    // id가 다르면 다른 선택 — 고를 때마다 한 줄은 그대로
    await records.addAttempt({ ...body, id: "ffffffff-ffff-4fff-8fff-ffffffffffff", selected_choice: 0, is_correct: true }, viewer);
    expect(tables.quiz_attempts).toHaveLength(2);
    // 남이 그 id를 다시 쓰면: 내용을 주지 않고 409, 줄도 안 늘어난다
    await expect(records.addAttempt({ ...body, solve_id: "12121212-1212-4121-8121-121212121212" }, admin)).rejects.toMatchObject({ statusCode: 409 });
    expect(tables.quiz_attempts).toHaveLength(2);
    await expect(records.addAttempt({ ...body, id: "not-a-uuid" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("포스트잇: 같은 id로 두 번 보내도 한 장, 남의 id는 409", async () => {
    const NOTE = "abababab-abab-4bab-8bab-abababababab";
    const first = await records.createNote(PUB, { id: NOTE, markdown: "메모" }, viewer);
    const again = await records.createNote(PUB, { id: NOTE, markdown: "메모" }, viewer);
    expect(again).toEqual(first);
    expect(tables.user_notes).toHaveLength(1);
    expect(first).toMatchObject({ id: NOTE, user_id: USER, subject_id: PUB });
    await expect(records.createNote(PUB, { id: NOTE, markdown: "남의 것" }, admin)).rejects.toMatchObject({ statusCode: 409 });
    expect(tables.user_notes).toHaveLength(1);
    // id 없이 보내는 옛 화면도 그대로 된다
    await records.createNote(PUB, { markdown: "id 없음" }, viewer);
    expect(tables.user_notes).toHaveLength(2);
  });
  test("풀이: 남의 풀이·다른 문제의 solve_id에는 줄을 못 붙인다", async () => {
    tables.quizzes!.push({ id: PUB_QUIZ, subject_id: PUB }, { id: PUB_QUIZ2, subject_id: PUB });
    tables.quiz_attempts = [{ id: "a1", solve_id: SOLVE, user_id: ADMIN, quiz_id: PUB_QUIZ }];
    const base = { solve_id: SOLVE, selected_choice: 1, is_correct: true, content_hash: "h" };
    await expect(records.addAttempt({ ...base, quiz_id: PUB_QUIZ }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    await expect(records.addAttempt({ ...base, quiz_id: PUB_QUIZ2 }, admin)).rejects.toMatchObject({ statusCode: 409 });
    await expect(records.addAttempt({ ...base, quiz_id: PUB_QUIZ }, admin)).resolves.toMatchObject({ solve_id: SOLVE });
  });
  test("포스트잇 그림: 내 폴더에만 올리고, 남의 경로는 못 붙이고, 뺀 그림·지운 메모의 파일은 지운다", async () => {
    const mine = `${PUB}/notes/${USER}/`;
    const up = await records.noteUploadUrl(PUB, viewer);
    expect(up.path.startsWith(mine)).toBe(true);
    await expect(records.createNote(PUB, { markdown: "", media_paths: [`${PUB}/notes/${ADMIN}/x`] }, viewer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(records.createNote(PUB, { markdown: "", media_paths: [`${PUB}/some-asset`] }, viewer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(records.createNote(PUB, { markdown: "", media_paths: Array.from({ length: 11 }, (_, i) => `${mine}${i}`) }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    tables.user_notes = [{ id: "99999999-9999-4999-8999-999999999999", user_id: USER, subject_id: PUB, markdown: "a", media_paths: [`${mine}a`, `${mine}b`] }];
    const saved = await records.updateNote("99999999-9999-4999-8999-999999999999", { media_paths: [`${mine}a`] }, viewer);
    expect(saved).toMatchObject({ markdown: "a", media_paths: [`${mine}a`] });
    expect(removed).toEqual([`${mine}b`]);
    await records.deleteNote("99999999-9999-4999-8999-999999999999", viewer);
    expect(removed).toEqual([`${mine}b`, `${mine}a`]);
  });
  test("포스트잇 그림 받기: 본인과 과목 관리자만", async () => {
    const path = `${PUB}/notes/${USER}/a`;
    await expect(subjects.signedUrl(PUB, { path }, viewer)).resolves.toBe(`signed:${path}`);
    await expect(subjects.signedUrl(PUB, { path }, admin)).resolves.toBe(`signed:${path}`);
    await expect(subjects.signedUrl(PUB, { path: `${PUB}/notes/${ADMIN}/a` }, viewer)).rejects.toMatchObject({ statusCode: 403 });
  });
  test("그림 여러 장 한 번에: 볼 수 없는 경로(남의 포스트잇 · 다른 과목)는 빠진다", async () => {
    const mine = `${PUB}/fig1`, note = `${PUB}/notes/${USER}/a`, other = `${PUB}/notes/${ADMIN}/a`, outside = `x/${PUB}/fig1`;
    await expect(subjects.signedUrls(PUB, { paths: [mine, note, other, outside] }, viewer))
      .resolves.toEqual({ [mine]: `signed:${mine}`, [note]: `signed:${note}` });
    await expect(subjects.signedUrls(PUB, { paths: "x" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("포스트잇 색: 4가지만, 색만 바꿔도 된다", async () => {
    tables.user_notes = [{ id: "99999999-9999-4999-8999-999999999999", user_id: USER, subject_id: PUB, markdown: "a" }];
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { color: "pink" }, viewer)).resolves.toMatchObject({ markdown: "a", color: "pink" });
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { color: "red" }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.createNote(PUB, { markdown: "b", color: "blue" }, viewer)).resolves.toMatchObject({ color: "blue" });
  });
  test("포스트잇 자리: 단원 ID와 비율만, 자리만 바꿔도 된다", async () => {
    tables.user_notes = [{ id: "99999999-9999-4999-8999-999999999999", user_id: USER, subject_id: PUB, markdown: "a" }];
    const place = { node: "11111111-1111-4111-8111-111111111111", x: -0.12345678, y: 0.5, block: "22222222-2222-4222-8222-222222222222", by: 1.2, extra: "버림" };
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { place }, viewer))
      .resolves.toMatchObject({ markdown: "a", place: { node: place.node, x: -0.123457, y: 0.5, block: place.block, by: 1.2 } });
    expect((tables.user_notes[0] as { place: object }).place).not.toHaveProperty("extra");
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { place: { ...place, x: 1e9 } }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { place: { ...place, node: "x" } }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    // 손으로 늘린 종이 크기: 정수 px로, 터무니없는 값은 거절. 안 보내면 자동(칸이 없다)
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { place: { ...place, w: 420.4, h: 200 } }, viewer)).resolves.toMatchObject({ place: { w: 420, h: 200 } });
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { place: { ...place, w: 1e9 } }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    await records.updateNote("99999999-9999-4999-8999-999999999999", { place }, viewer);
    expect((tables.user_notes[0] as { place: object }).place).not.toHaveProperty("w");
    await expect(records.createNote(PUB, { markdown: "b", place: { node: place.node, x: 0.1, y: 0.2 } }, viewer)).resolves.toMatchObject({ place: { node: place.node, x: 0.1, y: 0.2 } });
  });
  test("연습장: 같은 id는 덮어쓰고 user_id는 토큰의 사람, 빈 글 · 남의 과목은 거절, 남의 것은 못 지운다", async () => {
    tables.quizzes!.push({ id: PUB_QUIZ, subject_id: PUB });
    const memo = "99999999-9999-4999-8999-999999999998", theirs = "99999999-9999-4999-8999-999999999997";
    await expect(records.saveQuizMemo(memo, { quiz_id: PUB_QUIZ, text: "a", user_id: OTHER }, viewer)).resolves.toMatchObject({ id: memo, user_id: USER, text: "a" });
    await expect(records.saveQuizMemo(memo, { quiz_id: PUB_QUIZ, text: "b" }, viewer)).resolves.toMatchObject({ text: "b" });
    expect(tables.quiz_memos).toHaveLength(1);
    await expect(records.saveQuizMemo(memo, { quiz_id: PUB_QUIZ, text: "  " }, viewer)).rejects.toMatchObject({ statusCode: 400 });
    tables.quiz_memos!.push({ id: theirs, user_id: ADMIN, quiz_id: PUB_QUIZ, text: "남의 것" });
    await records.deleteQuizMemo(theirs, viewer);
    expect(tables.quiz_memos).toHaveLength(2);
    await records.deleteQuizMemo(memo, viewer);
    expect(tables.quiz_memos!.map((r) => r.id)).toEqual([theirs]);
  });
  test("남의 포스트잇은 못 고친다", async () => {
    tables.user_notes = [{ id: "99999999-9999-4999-8999-999999999999", user_id: ADMIN, markdown: "a" }];
    await expect(records.updateNote("99999999-9999-4999-8999-999999999999", { markdown: "b" }, viewer)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("관리자 쓰기", () => {
  test("과목 주인은 토큰 주인, 본문의 owner_id는 버린다. 시험도 같이", async () => {
    const subject = await content.createSubject({ name: "오픈소스", owner_id: OTHER, exams: [{ name: "중간", subject_id: ALIEN }] }, admin);
    expect(subject).toMatchObject({ owner_id: ADMIN, name: "오픈소스" });
    expect(tables.exams?.[0]).toMatchObject({ name: "중간", subject_id: subject.id });
  });
  test("새 과목 + 시험은 DB 함수 하나로 넘긴다 — 시험에서 실패하면 과목도 남지 않는다", async () => {
    const before = tables.subjects!.length;
    await expect(content.createSubject({ name: "반쪽", exams: [{ name: "중간" }, { name: "기말", exam_type: "없는 종류" }] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    expect(tables.subjects).toHaveLength(before);
    expect(tables.exams ?? []).toHaveLength(0);
    const made = await content.createSubject({ name: "온전", exams: [{ name: "중간", owner_id: OTHER }] }, admin);
    expect(rpcCalls.at(-1)).toMatchObject({ fn: "create_subject_with_exams", args: { p_subject: { name: "온전", owner_id: ADMIN, published: false }, p_exams: [{ name: "중간" }] } });
    expect((rpcCalls.at(-1)!.args.p_exams as Row[])[0]).not.toHaveProperty("owner_id"); // 서버가 정하는 칸은 시험에서도 버린다
    expect(tables.exams).toEqual([{ name: "중간", subject_id: made.id }]);
  });
  test("빈 이름은 받지 않는다: 과목 · 시험 (만들 때 · 고칠 때) — DB에 가기 전에 문구로 알려 준다", async () => {
    const calls = () => rpcCalls.filter((c) => c.fn === "create_subject_with_exams").length;
    for (const name of ["", "   ", undefined, 3]) await expect(content.createSubject({ name }, admin)).rejects.toMatchObject({ statusCode: 400, message: "과목 이름을 적어 주세요." });
    await expect(content.createSubject({ name: "과목", exams: [{ name: "중간" }, { name: " " }] }, admin)).rejects.toMatchObject({ statusCode: 400, message: "시험 이름을 적어 주세요." });
    expect(calls()).toBe(0);
    await expect(content.updateSubject(PUB, { name: "  " }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.updateSubject(PUB, { professor: "오" }, admin)).resolves.toMatchObject({ professor: "오" }); // 이름을 안 보내면 그대로
    await expect(content.saveChild("exams", PUB, { name: "" }, admin)).rejects.toMatchObject({ statusCode: 400, message: "시험 이름을 적어 주세요." });
    await expect(content.saveChild("exams", PUB, { date: "2026-12-21" }, admin)).rejects.toMatchObject({ statusCode: 400 });
    const exam = (await content.saveChild("exams", PUB, { name: "기말" }, admin)).row;
    await expect(content.saveChild("exams", PUB, { id: exam.id, name: "\t" }, admin)).rejects.toMatchObject({ statusCode: 400 });
    // 달력 · 수업 기록은 이름 칸이 없다 — 그대로 된다
    await expect(content.saveChild("class-events", PUB, { date: "2026-12-14" }, admin)).resolves.toMatchObject({ created: true });
  });
  test("공개 검토 기록: 승인 · 거절 · 내리기 · 잠금 풀기마다 검토자(토큰 주인)와 결정이 한 줄씩 남고, 관리 목록에 마지막 검토가 보인다", async () => {
    const log = () => (tables.subject_publish_reviews ?? []).filter((r) => r.subject_id === FRIEND).map((r) => [r.decision, r.reviewer_id]);
    await content.requestPublish(FRIEND, viewer);
    await content.reviewPublish(FRIEND, "reject", admin);
    await content.requestPublish(FRIEND, viewer);
    await content.reviewPublish(FRIEND, "approve", admin);
    expect(rpcCalls.at(-1)).toEqual({ fn: "review_publish", args: { p_subject_id: FRIEND, p_reviewer_id: ADMIN, p_decision: "approved" } });
    await content.updateSubject(FRIEND, { published: false }, admin); // 관리자가 내림
    await content.updateSubject(FRIEND, { publish_locked: false }, admin); // 잠금 풀기
    expect(log()).toEqual([["rejected", ADMIN], ["approved", ADMIN], ["taken_down", ADMIN], ["unlocked", ADMIN]]);
    // 기다리는 신청이 아니면 409이고 기록도 안 늘어난다, 없는 과목은 404
    await expect(content.reviewPublish(FRIEND, "approve", admin)).rejects.toMatchObject({ statusCode: 409 });
    await expect(content.reviewPublish(QUIZ, "approve", admin)).rejects.toMatchObject({ statusCode: 404 });
    expect(log()).toHaveLength(4);
    // 관리자가 아닌 사람이 검토자로 넘어오면(라우트가 뚫려도) DB 함수가 막는다 — 두 번째 겹
    await content.requestPublish(FRIEND, viewer);
    await expect(content.reviewPublish(FRIEND, "approve", viewer)).rejects.toMatchObject({ statusCode: 403 });
    expect(tables.subjects!.find((r) => r.id === FRIEND)).toMatchObject({ published: false });
    // 주인이 스스로 내리는 것 · 신청 · 취소는 검토가 아니다 → 기록 없음
    await content.cancelPublishRequest(FRIEND, viewer);
    expect(log()).toHaveLength(4);
    const listed = await content.listAllSubjects();
    expect(listed.find((r) => r.id === FRIEND)!.lastReview).toMatchObject({ decision: "unlocked", reviewerId: ADMIN });
    expect(listed.find((r) => r.id === PUB)!.lastReview).toBeNull();
  });
  test("내 문제 + 단원 연결은 DB 함수 하나로 넘긴다 — 연결에서 실패하면 문제도 남지 않는다", async () => {
    const UNIT = "10101010-1010-4010-8010-101010101010";
    const ITEM = "20202020-2020-4020-8020-202020202020";
    tables.nodes!.push({ id: UNIT, subject_id: PUB, kind: "unit" });
    tables.content_blocks!.push({ id: ITEM, node_id: UNIT, kind: "concept" });
    const quiz = { format: "ox", question: "막은 두 겹이다", choices: [{ text: "O", explanation: "" }, { text: "X", explanation: "" }], answer_index: 0, content_hash: "h", block_ids: [ITEM] };
    const before = tables.quizzes!.length;
    const { ids } = await mine.addMyQuizzes(PUB, { quizzes: [quiz, quiz] }, viewer);
    const call = rpcCalls.at(-1)!;
    expect(call.fn).toBe("add_my_quizzes");
    expect((call.args.p_quizzes as Row[]).map((q) => [q.id, q.author_id, q.subject_id, q.share])).toEqual(ids.map((id) => [id, USER, PUB, "shared"]));
    expect(call.args.p_links).toEqual(ids.map((id) => ({ quiz_id: id, node_id: UNIT, ord: 0 })));
    expect(tables.quizzes).toHaveLength(before + 2);
    // 연결이 걸리면(DB가 거절) 문제도 없던 일 — 예전엔 서버가 손으로 지웠다
    const spy = jest.spyOn(crypto, "randomUUID").mockReturnValue(ids[0] as ReturnType<typeof crypto.randomUUID>);
    await expect(mine.addMyQuizzes(PUB, { quizzes: [quiz] }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    spy.mockRestore();
    expect(tables.quizzes).toHaveLength(before + 2);
    expect(tables.quiz_nodes).toHaveLength(2);
  });
  test("칸 이름이 아닌 키는 400", async () => {
    await expect(content.updateSubject(PUB, { "name; drop": "x" }, admin)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("🪄 반영은 과목이 맞아야 하고, 계획은 그대로 DB 함수에 (그 관리자로)", async () => {
    const p = { job: { id: "j", subject_id: PUB }, nodes: [{ temp_id: "new_1", anything: { deep: true } }] };
    await content.applyPlan(PUB, { p }, admin);
    expect(rpcCalls[0]).toEqual({ fn: "run_as_user", args: { p_user_id: ADMIN, p_fn: "apply_plan", p_args: { p } } });
    await expect(content.applyPlan(PUB, { p: { job: { subject_id: PRIV } } }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(content.applyPlan(ALIEN, { p: { job: { subject_id: ALIEN } } }, admin)).rejects.toMatchObject({ statusCode: 404 });
  });
  test("자료: 조각 수만큼 업로드 주소, 원본 경로는 서버가 정한다", async () => {
    const up = await files.materialUploadUrls(PUB, { parts: 2 }, admin);
    expect(up.uploads.map((u) => u.path)).toEqual([`${PUB}/materials/${up.id}.1`, `${PUB}/materials/${up.id}.2`]);
    const saved = await files.createMaterial(PUB, { id: up.id, name: "교재.pdf", has_file: true, storage_path: "evil" }, admin);
    expect(saved).toMatchObject({ storage_path: `${PUB}/materials/${up.id}`, subject_id: PUB });
    // 행을 넣기 전에 올라간 원본을 자료 규칙으로 검사한다
    expect(verifyUploaded).toHaveBeenCalledWith([`${PUB}/materials/${up.id}`], "material");
  });
  test("글자 인식 쪽 글: 같은 쪽은 바꾸고 나머지는 그대로, 남의 자료·틀린 값은 막는다", async () => {
    const MAT = "99999999-9999-4999-8999-999999999999";
    const ALIEN_MAT = "98989898-9898-4898-8898-989898989898";
    tables.materials = [
      { id: MAT, subject_id: PUB, page_count: 3, pages: [{ page: 1, text: "" }, { page: 2, text: "" }] },
      { id: ALIEN_MAT, subject_id: ALIEN, page_count: 3, pages: [] },
    ];
    await files.saveMaterialPages(MAT, { pages: [{ page: 2, text: "12장 263", ocr: "strip" }, { page: 3, text: "본문", ocr: "full", low: [[0, 0, "본문"]], noise: [1] }] }, admin);
    expect(tables.materials[0]!.pages).toEqual([{ page: 1, text: "" }, { page: 2, text: "12장 263", ocr: "strip" }, { page: 3, text: "본문", ocr: "full", low: [[0, 0, "본문"]], noise: [1] }]);
    await expect(files.saveMaterialPages(ALIEN_MAT, { pages: [{ page: 1, text: "x", ocr: "full" }] }, admin)).rejects.toMatchObject({ statusCode: 404 });
    await expect(files.saveMaterialPages(MAT, { pages: [{ page: 4, text: "x", ocr: "full" }] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(files.saveMaterialPages(MAT, { pages: [{ page: 1, text: "x", ocr: "html" }] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(files.saveMaterialPages(MAT, { pages: [{ page: 1, text: "x", ocr: "full", low: [[0, 0]] }] }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(files.saveMaterialPages(MAT, { pages: [] }, admin)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("남의 과목 폴더 파일은 못 지운다", async () => {
    await expect(files.removeSubjectFiles(PUB, { paths: [`${ALIEN}/x`] }, admin)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("요금제 (billing.service · config/plans)", () => {
  test("요금제 표: 무료 0원 · 플러스 11,900원 · 프로 12,900원, 혜택은 위로 갈수록 커진다", async () => {
    const { plans, passDays, current } = await billing.getBilling(viewer);
    expect(plans.map((p) => [p.id, p.price, p.aiPerDay, p.storageMb, p.subjects])).toEqual([
      ["free", 0, 5, 250, 1],
      ["plus", 11900, 30, 500, 2],
      ["pro", 12900, 500, 2000, 8],
    ]);
    expect(passDays).toBe(30);
    expect(current).toEqual({ plan: "free", endsAt: null }); // 이용권 줄이 없으면 무료
  });
  test("내 요금제: 살아 있는 이용권 중 높은 쪽, 끝은 같은 요금제를 이어 산 것까지", () => {
    const now = Date.parse("2026-12-11T00:00:00Z");
    const row = (plan: string, from: string, to: string) => ({ plan, starts_at: `${from}T00:00:00Z`, ends_at: `${to}T00:00:00Z` });
    expect(billing.pickPlan([], now)).toEqual({ plan: "free", endsAt: null });
    expect(billing.pickPlan([row("plus", "2026-12-01", "2026-12-31")], now)).toEqual({ plan: "plus", endsAt: "2026-12-31T00:00:00.000Z" });
    // 플러스와 프로가 겹치면 프로
    expect(billing.pickPlan([row("plus", "2026-12-01", "2026-12-31"), row("pro", "2026-12-05", "2027-01-04")], now).plan).toBe("pro");
    // 끝난 것 · 아직 시작 안 한 것은 지금 요금제가 아니다
    expect(billing.pickPlan([row("pro", "2026-11-01", "2026-12-01")], now).plan).toBe("free");
    expect(billing.pickPlan([row("pro", "2026-12-20", "2027-01-19")], now).plan).toBe("free");
    // 끝나는 그 순간부터 무료 (끝 시각은 포함하지 않는다)
    expect(billing.pickPlan([row("pro", "2026-11-11", "2026-12-11")], now).plan).toBe("free");
    // 같은 요금제를 미리 이어 사면 끝이 뒤로 늘어난다
    expect(billing.pickPlan([row("pro", "2026-12-01", "2026-12-31"), row("pro", "2026-12-31", "2027-01-30")], now)).toEqual({ plan: "pro", endsAt: "2027-01-30T00:00:00.000Z" });
    // 모르는 요금제 이름은 무시한다
    expect(billing.pickPlan([row("vip", "2026-12-01", "2026-12-31")], now).plan).toBe("free");
  });
  test("과목 용량: 주인의 요금제 용량과 관리자가 늘려 준 값 중 큰 쪽", async () => {
    rpcResult = [{ subject_id: FRIEND, bytes: "0" }];
    await expect(content.getSubjectStorage(FRIEND, viewer)).resolves.toMatchObject({ limitMb: 250 });
    tables.subscriptions = [pass(USER, "plus", -1, 29)];
    await expect(content.getSubjectStorage(FRIEND, viewer)).resolves.toMatchObject({ limitMb: 500 });
    tables.subscriptions = [pass(USER, "pro", -1, 29)];
    await expect(content.getSubjectStorage(FRIEND, viewer)).resolves.toMatchObject({ limitMb: 2000 });
    // 관리자가 이 과목에 800MB를 줬다 — 플러스(500)보다 크면 그 값, 프로(2000)보다 작으면 프로
    tables.subjects!.find((r) => r.id === FRIEND)!.storage_limit_mb = 800;
    await expect(content.getSubjectStorage(FRIEND, viewer)).resolves.toMatchObject({ limitMb: 2000 });
    tables.subscriptions = [pass(USER, "plus", -1, 29)];
    await expect(content.getSubjectStorage(FRIEND, viewer)).resolves.toMatchObject({ limitMb: 800 });
    // 이용권이 끝나면 다시 과목에 정해 둔 값
    tables.subscriptions = [pass(USER, "pro", -40, -10)];
    await expect(content.getSubjectStorage(FRIEND, viewer)).resolves.toMatchObject({ limitMb: 800 });
  });
  test("이용권 표가 아직 없으면(migration 전) 무료로 본다 — 과목 만들기가 500으로 막히지 않는다", async () => {
    const real = getSupabase();
    jest.mocked(getSupabase).mockReturnValue({ ...real, from: (table: string) => table === "subscriptions"
      ? { select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: null, error: { code: "PGRST205", message: "no table" } }) }) }) }) }
      : real.from(table) } as unknown as ReturnType<typeof getSupabase>);
    await expect(billing.currentPlan(USER)).resolves.toEqual({ plan: "free", endsAt: null });
  });
});

// 역할 층 (2026-12-12): 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생
describe("함께 만드는 사람 · 자유 그룹 (people.service)", () => {
  const other = user(OTHER, "user", true);
  /** 가짜 DB는 id를 "id-N"으로 매긴다 — 진짜처럼 UUID로 바꿔 둔다 */
  const GROUP = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const makeGroup = async (name: string, by: AppUser) => {
    const made = await people.createGroup({ name }, by);
    const fake = made.id; // 가짜 DB가 돌려준 행은 표의 행과 같은 객체라 먼저 적어 둔다
    for (const r of tables.study_groups!) if (r.id === fake) r.id = GROUP;
    for (const r of tables.study_group_members!) if (r.group_id === fake) r.group_id = GROUP;
    return { ...made, id: GROUP };
  };
  beforeEach(() => {
    access.clearSubjectAccess();
    access.clearMemberRoles();
    tables.profiles!.push(
      { id: USER, email: "2222@ajou.ac.kr", nickname: "주인", user_type: "user", is_active: true },
      { id: OTHER, email: "4444@ajou.ac.kr", nickname: "친구", user_type: "user", is_active: true },
      { id: "99999999-9999-4999-8999-999999999999", email: "out@gmail.com", nickname: "바깥", user_type: "user", is_active: true },
    );
  });

  test("함께 만드는 사람: 주인이 이메일로 넣으면 고치기는 되고 주인 일은 404", async () => {
    // 넣기 전: 친구는 비공개 과목을 못 읽고, 스스로 들어올 수도 없다
    await expect(access.requireRead(other, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    await expect(people.addSubjectMember(FRIEND, { email: "4444@ajou.ac.kr" }, other)).rejects.toMatchObject({ statusCode: 404 });
    // 아주대 계정이 아니거나 없는 사람은 못 넣는다
    await expect(people.addSubjectMember(FRIEND, { email: "out@gmail.com" }, viewer)).rejects.toMatchObject({ statusCode: 404 });
    await expect(people.addSubjectMember(FRIEND, { email: "nobody@ajou.ac.kr" }, viewer)).rejects.toMatchObject({ statusCode: 404 });
    await expect(people.addSubjectMember(FRIEND, { email: "2222@ajou.ac.kr" }, viewer)).rejects.toMatchObject({ statusCode: 400 });

    await expect(people.addSubjectMember(FRIEND, { email: "4444@ajou.ac.kr" }, viewer)).resolves.toMatchObject({ user_id: OTHER, nickname: "친구", role: "editor" });
    await expect(access.requireRead(other, FRIEND)).resolves.toMatchObject({ role: "editor" });
    await expect(access.requireEdit(other, FRIEND)).resolves.toMatchObject({ id: FRIEND });
    // 주인 일: 지우기 · 공개 신청 · 사람 넣기는 못 한다
    await expect(access.requireOwn(other, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    await expect(content.deleteSubject(FRIEND, other)).rejects.toMatchObject({ statusCode: 404 });
    await expect(content.requestPublish(FRIEND, other)).rejects.toMatchObject({ statusCode: 404 });
    await expect(people.addSubjectMember(FRIEND, { email: "2222@ajou.ac.kr" }, other)).rejects.toMatchObject({ statusCode: 404 });
    // 홈에 담지 않아도 뜬다
    expect((await subjects.listSubjects(other)).find((r) => r.id === FRIEND)).toMatchObject({ my_role: "editor" });
    expect((await subjects.listSubjects(viewer)).find((r) => r.id === FRIEND)).toMatchObject({ my_role: "owner" });
    // 목록: 주인이 맨 앞
    expect((await people.listSubjectMembers(FRIEND, other)).map((m) => m.role)).toEqual(["owner", "editor"]);
    // 스스로 나가면 바로 못 고치고 못 읽는다
    await people.removeSubjectMember(FRIEND, OTHER, other);
    await expect(access.requireEdit(other, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    await expect(access.requireRead(other, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
  });

  test("함께 만드는 사람은 남을 빼지 못한다 — 주인은 뺀다", async () => {
    await people.addSubjectMember(FRIEND, { email: "4444@ajou.ac.kr" }, viewer);
    await expect(people.removeSubjectMember(FRIEND, USER, other)).rejects.toMatchObject({ statusCode: 404 });
    await people.removeSubjectMember(FRIEND, OTHER, viewer);
    expect(tables.subject_members).toEqual([]);
  });

  test("그룹: 담당이 사람을 넣고, 주인이 과목을 넣으면 그룹 사람은 읽기만", async () => {
    const group = await makeGroup("생명과학 스터디", viewer);
    expect(tables.study_group_members).toEqual([expect.objectContaining({ group_id: group.id, user_id: USER })]);
    // 그룹 사람이 아니면 그룹에 과목을 못 넣는다 · 담당이 아니면 사람을 못 넣는다
    await expect(people.setSubjectGroup(ALIEN, { group_id: group.id }, other)).rejects.toMatchObject({ statusCode: 404 });
    await expect(people.addGroupMember(group.id, { email: "4444@ajou.ac.kr" }, other)).rejects.toMatchObject({ statusCode: 404 });

    await people.addGroupMember(group.id, { email: "4444@ajou.ac.kr" }, viewer);
    await people.setSubjectGroup(FRIEND, { group_id: group.id }, viewer);
    await expect(access.requireRead(other, FRIEND)).resolves.toMatchObject({ role: "group" });
    await expect(access.requireEdit(other, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
    expect((await subjects.listSubjects(other)).find((r) => r.id === FRIEND)).toMatchObject({ my_role: "group" });
    const [g] = await people.listGroups(other);
    expect(g).toMatchObject({ name: "생명과학 스터디", is_leader: false, subjects: [expect.objectContaining({ id: FRIEND, owner_name: "주인" })] });
    expect(g!.members.map((m) => m.nickname)).toEqual(["주인", "친구"]);
    // 그룹 사람이 아닌 사람은 그룹을 지우지 못한다 · 담당은 나갈 수 없다
    await expect(people.deleteGroup(group.id, other)).rejects.toMatchObject({ statusCode: 404 });
    await expect(people.removeGroupMember(group.id, USER, viewer)).rejects.toMatchObject({ statusCode: 400 });
    // 나가면 바로 못 본다
    await people.removeGroupMember(group.id, OTHER, other);
    await expect(access.requireRead(other, FRIEND)).rejects.toMatchObject({ statusCode: 404 });
  });

  test("그룹에서 나간 사람의 과목은 그룹에서 같이 빠진다 · 담당은 과목을 뺄 수 있다", async () => {
    const group = await makeGroup("스터디", viewer);
    await people.addGroupMember(group.id, { email: "4444@ajou.ac.kr" }, viewer);
    await people.setSubjectGroup(ALIEN, { group_id: group.id }, other);
    expect(tables.subjects!.find((s) => s.id === ALIEN)!.group_id).toBe(group.id);
    await people.removeGroupMember(group.id, OTHER, viewer);
    expect(tables.subjects!.find((s) => s.id === ALIEN)!.group_id).toBeNull();
    await people.setSubjectGroup(FRIEND, { group_id: group.id }, viewer);
    await people.removeGroupSubject(group.id, FRIEND, viewer);
    expect(tables.subjects!.find((s) => s.id === FRIEND)!.group_id).toBeNull();
  });

  test("그룹은 한 사람이 3개까지 (관리자는 없음)", async () => {
    for (const n of ["a", "b", "c"]) await people.createGroup({ name: n }, viewer);
    await expect(people.createGroup({ name: "d" }, viewer)).rejects.toMatchObject({ statusCode: 409 });
    for (const n of ["a", "b", "c", "d"]) await people.createGroup({ name: n }, admin);
  });

  test("과목 정보(PATCH)로는 그룹 칸을 바꾸지 못한다 — 서버가 정하는 칸", async () => {
    await content.updateSubject(FRIEND, { name: "이름", group_id: PUB }, viewer);
    expect(tables.subjects!.find((s) => s.id === FRIEND)!.group_id).toBeUndefined();
  });
});

describe("접속 현황 (presence.service online)", () => {
  const N1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const N2 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  beforeEach(() => {
    access.clearSubjectAccess();
    tables.subjects = [
      { id: PUB, owner_id: ADMIN, published: true, name: "생명과학 NEW" },
      { id: PRIV, owner_id: ADMIN, published: false, name: "숨긴 과목" },
    ];
    tables.nodes = [{ id: N1, subject_id: PUB, label: "1.1 세포" }, { id: N2, subject_id: PRIV, label: "비밀 단원" }];
    tables.profiles = [
      { id: USER, nickname: "나", last_seen_at: ago(10_000), last_where: { view: "홈" } },
      { id: OTHER, nickname: "친구", last_seen_at: ago(30_000), last_where: { subjectId: PUB, subjectName: "가짜 이름", nodeId: N1, nodeLabel: "가짜 단원" } },
      { id: ADMIN, nickname: "관리", last_seen_at: ago(20_000), last_where: { subjectId: PRIV, nodeId: N2 } },
      { id: QUIZ, nickname: "오래전", last_seen_at: ago(presence.ONLINE_MS + 5_000), last_where: { subjectId: PUB } },
      { id: SOLVE, nickname: null, last_seen_at: ago(1_000), last_where: null },
    ];
  });
  test("2분 30초 안에 알린 사람만, 닉네임 · 과목 · 단원은 DB에서 다시 읽는다 (화면이 보낸 이름은 믿지 않는다)", async () => {
    const list = await presence.online(viewer);
    expect(list).toEqual(expect.arrayContaining([
      { nickname: "나", subject: null, unit: null, me: true },
      { nickname: "친구", subject: "생명과학 NEW", unit: "1.1 세포", me: false },
    ]));
    expect(list.map((p) => p.nickname)).not.toContain("오래전");
    expect(list).toHaveLength(3); // 닉네임 없는 계정도 뺀다
    expect(JSON.stringify(list)).not.toMatch(/ajou|@|2222|4444/); // 이메일 · id를 보내지 않는다
  });
  test("내가 못 보는 과목은 이름 · 단원을 숨긴다 — 과목 밖에 있는 사람처럼", async () => {
    expect((await presence.online(viewer)).find((p) => p.nickname === "관리")).toEqual({ nickname: "관리", subject: null, unit: null, me: false });
  });
  test("다른 과목의 단원 id를 보내도 섞이지 않는다", async () => {
    tables.profiles![1]!.last_where = { subjectId: PUB, nodeId: N2 };
    expect((await presence.online(viewer)).find((p) => p.nickname === "친구")).toMatchObject({ subject: "생명과학 NEW", unit: null });
  });
  test("알릴 때 단원 id도 남긴다(글자 길이는 자른다)", async () => {
    await presence.touch({ where: { subjectId: PUB, nodeId: N1, nodeLabel: "x".repeat(300) } }, viewer);
    const me = tables.profiles!.find((p) => p.id === USER)!;
    expect(me.last_where).toMatchObject({ subjectId: PUB, nodeId: N1 });
    expect(String((me.last_where as { nodeLabel: string }).nodeLabel)).toHaveLength(120);
  });
});
