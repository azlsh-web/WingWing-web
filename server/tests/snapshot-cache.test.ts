// 과목 열기 사본 (2026-12-14 과목 무한 로딩) — DB는 과목마다 한 번만, 사람마다 다른 칸은 따로
jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/access.service", () => ({
  ...jest.requireActual("../src/services/access.service"),
  requireRead: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import { requireRead } from "../src/services/access.service";
import { clearSnapshotCache, getQuizBodies, getSnapshot, getStudySnapshot } from "../src/services/subjects.service";
import type { AppUser } from "../src/types/auth.types";
import { createSnapshotCache } from "../src/utils/snapshotCache";

type Row = Record<string, unknown>;
const SUBJECT = "33333333-3333-4333-8333-333333333333";
const ME = "22222222-2222-4222-8222-222222222222";
const FRIEND = "44444444-4444-4444-8444-444444444444";
const OWNER = "11111111-1111-4111-8111-111111111111";
const NOBODY = "00000000-0000-0000-0000-000000000000";

const person = (id: string): AppUser => ({
  id, email: `${id.slice(0, 4)}@ajou.ac.kr`, name: "이름", nickname: null, avatar: "", prefs: {}, provider: "google", userType: "user", isActive: true,
  canView: true, canMake: true, createdAt: "", updatedAt: "",
});

describe("createSnapshotCache", () => {
  let clock = 0;
  const now = () => clock;
  beforeEach(() => { clock = 0; });

  test("같은 과목을 동시에 열면 만들기는 한 번, 그 뒤는 들고 있는 것", async () => {
    const build = jest.fn(async (id: string) => ({ id }));
    const cache = createSnapshotCache(build, { now });
    const [a, b] = await Promise.all([cache.get("s1"), cache.get("s1")]);
    expect(a).toBe(b);
    expect(await cache.get("s1")).toBe(a);
    expect(build).toHaveBeenCalledTimes(1);
  });

  test("freshMs가 지나면 갖고 있던 것을 주고 뒤에서 새로 만든다, staleMs보다 오래되면 새것을 기다린다", async () => {
    let n = 0;
    const cache = createSnapshotCache(async () => ({ n: ++n }), { freshMs: 10, staleMs: 100, now });
    expect(await cache.get("s1")).toEqual({ n: 1 });
    clock = 50;
    expect(await cache.get("s1")).toEqual({ n: 1 }); // 옛것을 바로 주고
    await Promise.resolve();
    expect(await cache.get("s1")).toEqual({ n: 2 }); // 다음은 뒤에서 만든 새것
    clock = 500;
    expect(await cache.get("s1")).toEqual({ n: 3 }); // 너무 오래됐으면 기다린다
  });

  test("clear 뒤에는 새로 만들고, clear 전에 시작한 만들기 결과는 담지 않는다", async () => {
    let n = 0;
    let release: () => void = () => undefined;
    const cache = createSnapshotCache(async () => {
      const mine = ++n;
      if (mine === 1) await new Promise<void>((r) => { release = r; });
      return { n: mine };
    }, { now });
    const before = cache.get("s1");
    cache.clear(); // 그사이 관리자가 글을 고쳤다
    const after = cache.get("s1");
    release();
    expect(await before).toEqual({ n: 1 });
    expect(await after).toEqual({ n: 2 });
    expect(await cache.get("s1")).toEqual({ n: 2 }); // 고치기 전 것(n: 1)이 남지 않는다
  });

  test("만들기가 실패하거나 과목이 없으면 담지 않고 다음에 다시 만든다", async () => {
    const build = jest.fn<Promise<Row | null>, [string]>()
      .mockRejectedValueOnce(new Error("57014"))
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ ok: true });
    const cache = createSnapshotCache(build, { now });
    await expect(cache.get("s1")).rejects.toThrow("57014");
    expect(await cache.get("s1")).toBeNull();
    expect(await cache.get("s1")).toEqual({ ok: true });
    expect(build).toHaveBeenCalledTimes(3);
  });

  test("과목이 max를 넘으면 오래 안 연 과목부터 뺀다", async () => {
    const build = jest.fn(async (id: string) => ({ id }));
    const cache = createSnapshotCache(build, { max: 2, now });
    await cache.get("a");
    await cache.get("b");
    await cache.get("a"); // a를 다시 열었다 → b가 가장 오래 안 연 과목
    await cache.get("c");
    await cache.get("a");
    expect(build).toHaveBeenCalledTimes(3);
    await cache.get("b");
    expect(build).toHaveBeenCalledTimes(4);
  });
});

describe("getSnapshot — 들고 있는 공통 부분 + 이 사람 칸", () => {
  // DB 함수 get_snapshot을 "아무 기록도 없는 사람"으로 부른 결과: 공식 · 공유 문제만, 내 칸은 빈 것
  const shared = (): Row => ({
    subject: { id: SUBJECT, name: "생명과학" },
    nodes: [{ id: "n1" }],
    quizzes: [
      { id: "q-official", created_at: "2026-12-01T00:00:00+00:00", author_id: null },
      { id: "q-shared-mine", created_at: "2026-12-02T00:00:00+00:00", author_id: ME, share: "shared" },
      { id: "q-shared-friend", created_at: "2026-12-04T00:00:00+00:00", author_id: FRIEND, share: "shared" },
    ],
    attempts: [], quiz_states: [], quiz_memos: [],
    lectures: [{ id: "lecture" }],
  });
  let tables: Record<string, Row[]>;
  let rpc: jest.Mock;
  const fake = () => ({
    rpc,
    from: (table: string) => {
      const filters: [string, unknown][] = [];
      const pick = (r: Row, path: string) => path.split(".").reduce<unknown>((v, k) => (v as Row | undefined)?.[k], r);
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => (filters.push([c, v]), q),
        in: () => q,
        order: () => q,
        range: () => q,
        then: (resolve: (v: { data: Row[]; error: null }) => void) =>
          resolve({ data: structuredClone((tables[table] ?? []).filter((r) => filters.every(([c, v]) => pick(r, c) === v))), error: null }),
      };
      return q;
    },
  });

  beforeEach(() => {
    clearSnapshotCache();
    rpc = jest.fn(async () => ({ data: shared(), error: null }));
    tables = {
      // 내가 만든 문제: 공유한 것 + 나만 보는 것 (친구의 비공개 문제는 친구 것)
      quizzes: [
        { id: "q-shared-mine", subject_id: SUBJECT, created_at: "2026-12-02T00:00:00+00:00", author_id: ME, share: "shared", quiz_nodes: [{ node_id: "n2", ord: 1 }, { node_id: "n1", ord: 0 }] },
        { id: "q-private-mine", subject_id: SUBJECT, created_at: "2026-12-03T00:00:00+00:00", author_id: ME, share: "private", quiz_nodes: [] },
        { id: "q-private-friend", subject_id: SUBJECT, created_at: "2026-12-03T00:00:00+00:00", author_id: FRIEND, share: "private", quiz_nodes: [] },
        { id: "q-shared-friend", subject_id: SUBJECT, created_at: "2026-12-04T00:00:00+00:00", author_id: FRIEND, share: "shared", quiz_nodes: [] },
      ],
      quiz_attempts: [
        { id: "a-me", user_id: ME, quiz_id: "q-official", quizzes: { subject_id: SUBJECT } },
        { id: "a-friend", user_id: FRIEND, quiz_id: "q-official", quizzes: { subject_id: SUBJECT } },
        { id: "a-me-other-subject", user_id: ME, quiz_id: "q-x", quizzes: { subject_id: "other" } },
      ],
      quiz_user_state: [{ quiz_id: "q-official", user_id: ME, starred: true, quizzes: { subject_id: SUBJECT } }],
      quiz_memos: [{ id: "m-friend", user_id: FRIEND, quiz_id: "q-official", quizzes: { subject_id: SUBJECT } }],
      profiles: [{ id: ME, nickname: "나" }, { id: FRIEND, nickname: "친구" }],
    };
    jest.mocked(getSupabase).mockImplementation(() => fake() as unknown as ReturnType<typeof getSupabase>);
    jest.mocked(requireRead).mockImplementation(async (user) => ({
      id: SUBJECT, owner_id: OWNER, role: user.id === OWNER ? "owner" : "public",
    }) as unknown as Awaited<ReturnType<typeof requireRead>>);
  });

  test("두 사람이 열어도 DB 함수는 한 번(아무 기록도 없는 사람으로), 풀이 · 메모 · 내 문제는 각자 것", async () => {
    const [mine, friends] = await Promise.all([getSnapshot(SUBJECT, person(ME)), getSnapshot(SUBJECT, person(FRIEND))]);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("run_as_user", { p_user_id: NOBODY, p_fn: "get_snapshot", p_args: { p_subject_id: SUBJECT } });

    // 만든 시각 순서, 내가 공유한 문제는 한 번만, 친구의 비공개 문제는 없음, 칸 이름은 get_snapshot과 같다
    expect((mine.quizzes as Row[]).map((q) => q.id)).toEqual(["q-official", "q-shared-mine", "q-private-mine", "q-shared-friend"]);
    expect((mine.quizzes as Row[]).filter((q) => q.id === "q-shared-mine")).toHaveLength(1);
    expect((mine.quizzes as Row[])[1]).toMatchObject({ covered_node_ids: ["n1", "n2"] });
    expect((mine.quizzes as Row[])[1]).not.toHaveProperty("quiz_nodes");
    expect(mine.attempts).toEqual([{ id: "a-me", user_id: ME, quiz_id: "q-official" }]);
    expect(mine.quiz_states).toEqual([{ quiz_id: "q-official", user_id: ME, starred: true }]);
    expect(mine.quiz_memos).toEqual([]);

    expect((friends.quizzes as Row[]).map((q) => q.id)).toEqual(["q-official", "q-shared-mine", "q-private-friend", "q-shared-friend"]);
    expect(friends.attempts).toEqual([{ id: "a-friend", user_id: FRIEND, quiz_id: "q-official" }]);
    expect(friends.quiz_memos).toEqual([{ id: "m-friend", user_id: FRIEND, quiz_id: "q-official" }]);
    expect(friends.authors).toEqual(expect.arrayContaining([{ id: ME, nickname: "나" }, { id: FRIEND, nickname: "친구" }]));
  });

  test("사람마다 바꾸는 칸(수업 기록 · my_role)이 들고 있는 사본에 남지 않는다", async () => {
    const student = await getSnapshot(SUBJECT, person(ME));
    expect(student.lectures).toEqual([]);
    expect(student.subject).toMatchObject({ my_role: "public" });
    const owner = await getSnapshot(SUBJECT, person(OWNER));
    expect(owner.lectures).toEqual([{ id: "lecture" }]);
    expect(owner.subject).toMatchObject({ my_role: "owner" });
    expect((await getSnapshot(SUBJECT, person(ME))).subject).toMatchObject({ my_role: "public" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  test("나눠 받기도 같은 사본을 쓴다: 가벼운 것 + 문제 본문 = 전체, DB 함수는 한 번", async () => {
    const BODY = ["question", "asset_key", "choices", "answer_index", "accepted_answers", "explanation"];
    const filled = (q: Row): Row => ({ ...q, content_hash: `h-${String(q.id)}`, question: `${String(q.id)}의 지문`, asset_key: null, choices: [], answer_index: 0, accepted_answers: null, explanation: "해설" });
    const base = shared();
    rpc.mockResolvedValue({ data: { ...base, quizzes: (base.quizzes as Row[]).map(filled) }, error: null });
    tables.quizzes = tables.quizzes!.map(filled);

    const [study, bodies] = await Promise.all([getStudySnapshot(SUBJECT, person(ME)), getQuizBodies(SUBJECT, person(ME))]);
    const full = await getSnapshot(SUBJECT, person(ME));
    expect(rpc).toHaveBeenCalledTimes(1);

    const summaries = study.quizzes;
    expect(summaries.map((q) => q.id)).toEqual(["q-official", "q-shared-mine", "q-private-mine", "q-shared-friend"]); // 친구의 비공개 문제는 없다
    for (const q of summaries) for (const key of BODY) expect(q).not.toHaveProperty(key);
    expect(study.lectures).toEqual([]);
    expect(summaries.map((q) => ({ ...q, ...bodies.find((b) => b.id === q.id) }))).toEqual(full.quizzes);
    expect({ ...study, quizzes: [] }).toEqual({ ...full, quizzes: [], lectures: [] });
    // 가볍게 만들어도 들고 있는 사본의 본문은 남는다
    expect((await getSnapshot(SUBJECT, person(FRIEND))).quizzes).toEqual(expect.arrayContaining([expect.objectContaining({ id: "q-official", question: "q-official의 지문" })]));
  });

  test("clearSnapshotCache 뒤에 여는 사람은 새로 만든 것을 받는다", async () => {
    await getSnapshot(SUBJECT, person(ME));
    clearSnapshotCache();
    rpc.mockResolvedValueOnce({ data: { ...shared(), nodes: [{ id: "n1" }, { id: "n-new" }] }, error: null });
    expect((await getSnapshot(SUBJECT, person(ME))).nodes).toEqual([{ id: "n1" }, { id: "n-new" }]);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  test("DB 함수가 과목을 못 찾으면 404", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(getSnapshot(SUBJECT, person(ME))).rejects.toMatchObject({ statusCode: 404 });
  });
});
