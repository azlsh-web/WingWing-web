jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import { homeStats } from "../src/services/home.service";
import type { AppUser } from "../src/types/auth.types";

// 홈 요약 (GET /api/subjects/home-stats): 내 풀이만, 볼 수 있는 과목만, 지금 쓰는 보이는 문제만
const ME = "22222222-2222-4222-8222-222222222222";
const OTHER = "44444444-4444-4444-8444-444444444444";
const MINE = "11111111-1111-4111-8111-111111111111"; // 내 과목
const SHELF = "33333333-3333-4333-8333-333333333333"; // 남의 공개 과목 (담지 않아도 뜬다, 2026-12-13)
const PRIV = "55555555-5555-4555-8555-555555555555"; // 남의 비공개 과목
const q = (n: number) => `bbbbbbbb-0000-4000-8000-00000000000${n}`;
const node = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;

const me: AppUser = {
  id: ME, email: "me@ajou.ac.kr", name: "이름", nickname: null, avatar: "", prefs: {}, provider: "email", userType: "user", isActive: true,
  canView: true, canMake: true, createdAt: "", updatedAt: "",
};

/** 아주 작은 Supabase 대역 — eq · neq · in 거르기, order(여러 칸), range */
type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let selected: Record<string, string[]>;
function fakeClient() {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    const orders: string[] = [];
    let span: [number, number] | null = null;
    const run = () => {
      let rows = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
      for (const c of [...orders].reverse()) rows = [...rows].sort((a, b) => String(a[c]).localeCompare(String(b[c])));
      return span ? rows.slice(span[0], span[1] + 1) : rows;
    };
    const chain = {
      select: (cols: string) => ((selected[table] ??= []).push(cols), chain),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), chain),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), chain),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), chain),
      order: (c: string) => (orders.push(c), chain),
      range: (a: number, b: number) => ((span = [a, b]), chain),
      limit: () => chain,
      then: (resolve: (v: { data: Row[]; error: null }) => void) => resolve({ data: run(), error: null }),
    };
    return chain;
  };
  return { from };
}

const attempt = (id: string, user: string, quiz: string, at: string, ok = true): Row =>
  ({ id, user_id: user, quiz_id: quiz, solve_id: id, is_correct: ok, peeked: false, at, content_hash: "h" });

beforeEach(() => {
  selected = {};
  tables = {
    subjects: [
      { id: MINE, owner_id: ME, published: false, sort_order: 0, created_at: "2026-09-01" },
      { id: SHELF, owner_id: OTHER, published: true, created_at: "2026-09-02" },
      { id: PRIV, owner_id: OTHER, published: false, created_at: "2026-09-03" },
    ],
    subject_shelf: [{ user_id: ME, subject_id: SHELF }],
    profiles: [{ id: OTHER, nickname: "친구" }],
    quizzes: [
      { id: q(1), subject_id: MINE, content_hash: "h1", retired: false, author_id: null, share: "shared" },
      { id: q(2), subject_id: MINE, content_hash: "h2", retired: true, author_id: null, share: "shared" }, // 은퇴
      { id: q(3), subject_id: SHELF, content_hash: "h3", retired: false, author_id: OTHER, share: "private" }, // 친구만 보는 문제
      { id: q(4), subject_id: SHELF, content_hash: "h4", retired: false, author_id: ME, share: "private" }, // 내가 만든 문제
      { id: q(5), subject_id: SHELF, content_hash: "h5", retired: false, author_id: OTHER, share: "shared" },
      { id: q(6), subject_id: PRIV, content_hash: "h6", retired: false, author_id: null, share: "shared" },
    ],
    quiz_attempts: [
      attempt("c0000000-0000-4000-8000-000000000002", ME, q(1), "2026-12-10T03:00:00Z", false),
      attempt("c0000000-0000-4000-8000-000000000001", ME, q(1), "2026-12-09T03:00:00Z"),
      attempt("c0000000-0000-4000-8000-000000000003", ME, q(2), "2026-12-10T04:00:00Z"), // 은퇴한 문제의 풀이도 그 과목 것
      attempt("c0000000-0000-4000-8000-000000000004", ME, q(5), "2026-12-10T05:00:00Z"),
      attempt("c0000000-0000-4000-8000-000000000005", ME, q(6), "2026-12-10T06:00:00Z"), // 이제 못 보는 과목
      attempt("c0000000-0000-4000-8000-000000000006", OTHER, q(1), "2026-12-10T07:00:00Z"), // 남의 풀이
    ],
    nodes: [
      { id: node(1), subject_id: MINE, label: "1장 세포", parent_id: null },
      { id: node(2), subject_id: MINE, label: "세포막", parent_id: node(1) },
      { id: node(3), subject_id: PRIV, label: "비공개 단원", parent_id: null },
    ],
  };
  jest.mocked(getSupabase).mockReturnValue(fakeClient() as unknown as ReturnType<typeof getSupabase>);
});

describe("홈 요약 (home.service)", () => {
  test("볼 수 있는 과목만: 내 과목 + 남의 공개 과목. 남의 비공개 과목은 없다", async () => {
    const out = await homeStats(me, {});
    expect(out.subjects.map((s) => s.subject_id)).toEqual([MINE, SHELF]);
  });

  test("문제는 지금 쓰는 것 · 내게 보이는 것만 (은퇴 · 친구만 보는 문제 뺌), id와 해시만", async () => {
    const out = await homeStats(me, {});
    expect(out.subjects[0]!.quizzes).toEqual([{ id: q(1), content_hash: "h1" }]);
    expect(out.subjects[1]!.quizzes).toEqual([{ id: q(4), content_hash: "h4" }, { id: q(5), content_hash: "h5" }]);
  });

  test("풀이는 내 것만, 시각 순서로, 과목마다. 은퇴한 문제의 풀이는 그 과목에 남고 못 보는 과목 풀이는 빠진다", async () => {
    const out = await homeStats(me, {});
    expect(out.subjects[0]!.attempts.map((a) => a.id)).toEqual([
      "c0000000-0000-4000-8000-000000000001", "c0000000-0000-4000-8000-000000000002", "c0000000-0000-4000-8000-000000000003",
    ]);
    expect(out.subjects[1]!.attempts.map((a) => a.quiz_id)).toEqual([q(5)]);
    const all = out.subjects.flatMap((s) => s.attempts);
    expect(all.some((a) => a.user_id === OTHER || a.quiz_id === q(6))).toBe(false);
  });

  test("문제 글 · 정답은 읽지 않는다 (계산에 드는 칸만)", async () => {
    await homeStats(me, {});
    expect(selected.quizzes).toEqual(["id, subject_id, content_hash, retired, author_id, share"]);
    expect(selected.quiz_attempts).toEqual(["id, quiz_id, solve_id, is_correct, peeked, at, content_hash"]);
  });

  test("단원 이름: 볼 수 있는 과목의 단원만, 윗단원 이름과 함께", async () => {
    const out = await homeStats(me, { units: `${node(2)},${node(3)}` });
    expect(out.units).toEqual([{ id: node(2), subject_id: MINE, label: "세포막", parent_label: "1장 세포" }]);
  });

  test("units가 UUID 목록이 아니면 400", async () => {
    await expect(homeStats(me, { units: "abc" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(homeStats(me, { units: ["x"] })).rejects.toMatchObject({ statusCode: 400 });
    await expect(homeStats(me, { units: `${node(1)},or(1.eq.1)` })).rejects.toMatchObject({ statusCode: 400 });
  });

  test("과목이 없으면 빈 값", async () => {
    tables.subjects = [];
    expect(await homeStats(me, {})).toEqual({ subjects: [], units: [] });
  });
});
