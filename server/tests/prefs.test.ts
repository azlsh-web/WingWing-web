import { prefsField } from "../src/services/users.service";

describe("보기 설정(prefs)", () => {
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
