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
});
