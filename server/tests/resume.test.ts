jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import * as resume from "../src/services/resume.service";
import type { AppUser } from "../src/types/auth.types";

// ▶ 이어서 (quiz_resume): 내 행만 읽고 쓰고, 읽을 수 있는 과목에만, 모양이 틀리면 400
const ME = "22222222-2222-4222-8222-222222222222";
const OTHER = "44444444-4444-4444-8444-444444444444";
const PUB = "33333333-3333-4333-8333-333333333333";
const PRIV = "55555555-5555-4555-8555-555555555555";
const UNIT = "aaaaaaaa-0000-4000-8000-000000000001";
const Q1 = "bbbbbbbb-0000-4000-8000-000000000001";
const Q2 = "bbbbbbbb-0000-4000-8000-000000000002";

const user = (id: string): AppUser => ({
  id, email: `${id.slice(0, 4)}@ajou.ac.kr`, name: "이름", nickname: null, avatar: "", prefs: {}, provider: "email", userType: "user", isActive: true,
  canView: true, canMake: true, createdAt: "", updatedAt: "",
});
const me = user(ME);
const other = user(OTHER);

/** 아주 작은 Supabase 대역 — eq 거르기, upsert(onConflict 칸이 같으면 보낸 칸만 덮기) */
type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
function fakeClient() {
  const from = (table: string) => {
    const rows = () => (tables[table] ??= []);
    const filters: ((r: Row) => boolean)[] = [];
    let upsert: { row: Row; keys: string[] } | null = null;
    const run = () => {
      if (upsert) {
        const { row, keys } = upsert;
        const found = rows().find((r) => keys.every((k) => r[k] === row[k]));
        if (found) return [Object.assign(found, row)];
        const made = { pick: null, run: null, run_at: null, ...row };
        rows().push(made);
        return [made];
      }
      return rows().filter((r) => filters.every((f) => f(r)));
    };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      upsert: (row: Row, opts: { onConflict: string }) => ((upsert = { row, keys: opts.onConflict.split(",") }), q),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      single: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (v: { data: Row[]; error: null }) => void) => resolve({ data: run(), error: null }),
    };
    return q;
  };
  return { from };
}
beforeEach(() => {
  tables = {
    subjects: [
      { id: PUB, owner_id: OTHER, published: true },
      { id: PRIV, owner_id: OTHER, published: false },
    ],
    quiz_resume: [],
  };
  jest.mocked(getSupabase).mockReturnValue(fakeClient() as unknown as ReturnType<typeof getSupabase>);
});

const run = { scopeIds: [UNIT], book: "official", bucket: "unsolved", openBook: false, order: [Q1, Q2], quizId: Q2 };

describe("▶ 이어서 (resume.service)", () => {
  test("저장은 내 행으로(본문의 user_id는 버림), 고른 값 · 풀던 자리 중 보낸 것만 바뀐다", async () => {
    await resume.saveResume(PUB, "ox", { pick: { scopeIds: [UNIT], book: "mine" }, user_id: OTHER }, me);
    await resume.saveResume(PUB, "ox", { run }, me);
    expect(tables.quiz_resume).toHaveLength(1);
    expect(tables.quiz_resume![0]).toMatchObject({ user_id: ME, subject_id: PUB, format: "ox", pick: { scopeIds: [UNIT], book: "mine" }, run });
    expect(tables.quiz_resume![0]!.run_at).toEqual(expect.any(String));
    // 다 풀면 run만 비운다 — 고른 값은 그대로
    await resume.saveResume(PUB, "ox", { run: null }, me);
    expect(tables.quiz_resume![0]).toMatchObject({ pick: { scopeIds: [UNIT], book: "mine" }, run: null });
  });

  test("권한: 남의 행은 못 읽고, 남의 행을 덮어쓰지도 못한다", async () => {
    tables.quiz_resume = [{ user_id: OTHER, subject_id: PUB, format: "ox", pick: { scopeIds: [UNIT] }, run, run_at: "t", updated_at: "t" }];
    await expect(resume.listResume(PUB, me)).resolves.toEqual([]);
    await expect(resume.listResume(PUB, other)).resolves.toHaveLength(1);
    // 같은 과목 · 유형으로 저장해도 내 줄이 새로 생길 뿐 남의 줄은 그대로
    await resume.saveResume(PUB, "ox", { run: null }, me);
    expect(tables.quiz_resume!.find((r) => r.user_id === OTHER)).toMatchObject({ run });
    expect(tables.quiz_resume!.find((r) => r.user_id === ME)).toMatchObject({ run: null });
  });

  test("읽을 수 없는 과목(남의 비공개)은 읽기 · 쓰기 모두 404", async () => {
    await expect(resume.listResume(PRIV, me)).rejects.toMatchObject({ statusCode: 404 });
    await expect(resume.saveResume(PRIV, "ox", { run }, me)).rejects.toMatchObject({ statusCode: 404 });
    expect(tables.quiz_resume).toEqual([]);
  });

  test("모양이 틀리면 400 — 유형 · ID · 문제집 · 묶음 · 지금 문제", async () => {
    const bad: [string, unknown][] = [
      ["all", { run }],
      ["ox", {}],
      ["ox", { pick: { scopeIds: ["x"] } }],
      ["ox", { pick: { scopeIds: [UNIT], book: "everyone" } }],
      ["ox", { pick: { scopeIds: [UNIT], openBook: "yes" } }],
      ["ox", { run: { ...run, bucket: "drop table" } }],
      ["ox", { run: { ...run, quizId: UNIT } }],
      ["ox", { run: { ...run, order: [] } }],
      ["ox", { run: { ...run, order: Array.from({ length: 3001 }, () => Q1) } }],
      ["ox", { run: "그냥 글자" }],
    ];
    for (const [format, body] of bad) await expect(resume.saveResume(PUB, format, body, me)).rejects.toMatchObject({ statusCode: 400 });
    await expect(resume.listResume("not-a-uuid", me)).rejects.toMatchObject({ statusCode: 400 });
    expect(tables.quiz_resume).toEqual([]);
  });

  test("표가 아직 없으면(마이그레이션 전) 읽기는 빈 목록", async () => {
    jest.mocked(getSupabase).mockReturnValue({
      from: (table: string) => {
        if (table === "subjects") return fakeClient().from(table);
        const q = { select: () => q, eq: () => q, then: (resolve: (v: unknown) => void) => resolve({ data: null, error: { code: "PGRST205", message: "no table" } }) };
        return q;
      },
    } as unknown as ReturnType<typeof getSupabase>);
    await expect(resume.listResume(PUB, me)).resolves.toEqual([]);
  });
});
