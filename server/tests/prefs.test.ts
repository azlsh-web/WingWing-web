import * as database from "../src/config/supabase";
import { prefsField, updateProfile } from "../src/services/users.service";
import { profileResponse } from "../src/types/auth.types";
import type { ProfileRow, UserPrefs } from "../src/types/database.types";

describe("보기 설정(prefs)", () => {
  const row: ProfileRow = { id: "student", email: "student@example.com", name: "학생", nickname: "학생", avatar: "", provider: "google", user_type: "user", is_active: true, created_at: "", updated_at: "1" };
  it("다른 관리자의 화면도 과목마다 선택을 기다린다", () => {
    expect(profileResponse({ ...row, user_type: "admin" }).prefs.explanationPreview).toBe(false);
  });
  it("다른 기기에서 먼저 저장하면 새 설정을 다시 읽어 두 과목 선택을 보존한다", async () => {
    const a = "11111111-2222-3333-4444-555555555555";
    const b = "22222222-2222-3333-4444-555555555555";
    const current = { ...row, prefs: { theme: "paper" } as UserPrefs };
    const select = () => ({ eq: () => ({ single: async () => ({ data: { ...current } }) }) });
    const update = (patch: { prefs: UserPrefs }) => {
      const where: Record<string, string> = {};
      const query = {
        eq(field: string, value: string) { where[field] = value; return query; },
        select() { return query; },
        async maybeSingle() {
          expect(where.id).toBe(row.id);
          if (where.updated_at === "1") {
            current.updated_at = "2";
            current.prefs = { ...current.prefs, explanationEditions: { [b]: 1 } };
            return { data: null };
          }
          expect(where.updated_at).toBe("2");
          return { data: { ...current, ...patch } };
        },
      };
      return query;
    };
    const mock = jest.spyOn(database, "getSupabase").mockReturnValue({ from: () => ({ select, update }) } as unknown as ReturnType<typeof database.getSupabase>);
    try {
      const saved = await updateProfile(row.id, { prefs: { explanationEditions: { [a]: 1 } } });
      expect(saved.prefs).toMatchObject({ theme: "paper", explanationEditions: { [a]: 1, [b]: 1 }, explanationPreview: false });
    } finally { mock.mockRestore(); }
  });
  it("설명 업데이트는 한번에 본인이 고른 한 과목의 지원 버전만 저장한다", () => {
    const id = "11111111-2222-3333-4444-555555555555";
    const other = "22222222-2222-3333-4444-555555555555";
    const choice = { explanationEditions: { [id]: 1 } };
    expect(prefsField(choice)).toEqual(choice);
    for (const editions of [{}, { [id]: 0 }, { [id]: 2 }, { bad: 1 }, { [id]: 1, [other]: 1 }]) {
      expect(() => prefsField({ explanationEditions: editions })).toThrow();
    }
    expect(() => prefsField({ explanationPreview: true })).toThrow();
  });
  it("아는 키·값만 통과한다", () => {
    expect(prefsField({ voice: "ttak", showNotes: true, showSources: false })).toEqual({ voice: "ttak", showNotes: true, showSources: false });
    expect(prefsField({ showSources: true })).toEqual({ showSources: true });
  });
  it("모르는 키나 틀린 값은 400", () => {
    expect(() => prefsField({ voice: "loud" })).toThrow();
    expect(() => prefsField({ showNotes: "yes" })).toThrow();
    expect(() => prefsField({ fontFamily: "serif" })).toThrow();
    expect(() => prefsField({ theme: "neon" })).toThrow();
    expect(prefsField({ theme: "winter" })).toEqual({ theme: "winter" });
    expect(() => prefsField(["x"])).toThrow();
  });
  it("문제집 필터 기억은 과목 uuid · 아는 유형 · 상태 · 문제집 id만", () => {
    const subject = "11111111-2222-3333-4444-555555555555";
    const pick = { books: ["author:wingwing:1", "author:aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:2"], formats: ["ox"], results: ["unsolved", "o"] };
    expect(prefsField({ workbook: { [subject]: pick } })).toEqual({ workbook: { [subject]: pick } });
    expect(prefsField({ workbook: { [subject]: { books: [], formats: [], results: [] } } })).toEqual({ workbook: { [subject]: { books: [], formats: [], results: [] } } });
    expect(() => prefsField({ workbook: { "not-a-uuid": pick } })).toThrow();
    expect(() => prefsField({ workbook: { [subject]: { ...pick, formats: ["essay"] } } })).toThrow();
    expect(() => prefsField({ workbook: { [subject]: { ...pick, formats: ["short"] } } })).toThrow();
    expect(() => prefsField({ workbook: { [subject]: { ...pick, results: ["all"] } } })).toThrow();
    expect(() => prefsField({ workbook: { [subject]: { ...pick, books: ["<script>"] } } })).toThrow();
    expect(() => prefsField({ workbook: { [subject]: { ...pick, results: Array(6).fill("o") } } })).toThrow();
    expect(() => prefsField({ workbook: [] })).toThrow();
  });
});
