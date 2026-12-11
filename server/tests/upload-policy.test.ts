jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import { sniffMatches, UPLOAD_RULES, verifyUploaded } from "../src/utils/uploadPolicy";
import { requireRoom, settleRoom } from "../src/utils/storageQuota";

const bytes = (...b: (number | string)[]) =>
  new Uint8Array(b.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe("앞 바이트로 진짜 종류 보기", () => {
  test("PDF·PNG·JPEG·GIF·WEBP 서명", () => {
    expect(sniffMatches("application/pdf", bytes("%PDF-1.7"))).toBe(true);
    expect(sniffMatches("image/png", bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a))).toBe(true);
    expect(sniffMatches("image/jpeg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(sniffMatches("image/gif", bytes("GIF89a"))).toBe(true);
    expect(sniffMatches("image/webp", bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe(true);
  });
  test("확장자만 바꾼 실행 파일·압축 파일은 걸린다", () => {
    expect(sniffMatches("image/png", bytes("MZ", 0x90, 0))).toBe(false); // Windows exe
    expect(sniffMatches("application/pdf", bytes("PK", 3, 4))).toBe(false); // zip
    expect(sniffMatches("text/plain", bytes("MZ", 0x90, 0))).toBe(false);
    expect(sniffMatches("text/markdown", bytes(0x7f, "ELF"))).toBe(false);
    expect(sniffMatches("text/plain", bytes("hello", 0, "x"))).toBe(false); // NUL = 바이너리
    expect(sniffMatches("text/markdown", bytes("# 제목"))).toBe(true);
  });
  test("SVG·HTML·모르는 형식은 아예 없다", () => {
    expect(UPLOAD_RULES.image.types["image/svg+xml"]).toBeUndefined();
    expect(sniffMatches("image/svg+xml", bytes("<svg"))).toBe(false);
    expect(sniffMatches("text/html", bytes("<html"))).toBe(false);
  });
});

describe("올라간 파일 검사", () => {
  const removed: string[][] = [];
  function fake(info: { contentType?: string; size?: number } | null, head: Uint8Array) {
    removed.length = 0;
    const storage = {
      info: jest.fn(async () => (info ? { data: info, error: null } : { data: null, error: { message: "없음" } })),
      createSignedUrl: jest.fn(async () => ({ data: { signedUrl: "https://x/signed" }, error: null })),
      remove: jest.fn(async (paths: string[]) => { removed.push(paths); return { error: null }; }),
    };
    (getSupabase as jest.Mock).mockReturnValue({ storage: { from: () => storage } });
    global.fetch = jest.fn(async () => new Response(head.slice().buffer, { status: 206 })) as typeof fetch;
    return storage;
  }

  test("규칙에 맞으면 그대로 둔다", async () => {
    fake({ contentType: "image/png", size: 1000 }, bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a));
    await expect(verifyUploaded(["s/n/a"], "image")).resolves.toBeUndefined();
    expect(removed).toEqual([]);
  });
  test("형식이 틀리면 지우고 400", async () => {
    fake({ contentType: "image/svg+xml", size: 10 }, bytes("<svg"));
    await expect(verifyUploaded(["s/n/a"], "image")).rejects.toMatchObject({ statusCode: 400 });
    expect(removed).toEqual([["s/n/a"]]);
  });
  test("크기를 넘으면 지우고 400", async () => {
    fake({ contentType: "application/pdf", size: UPLOAD_RULES.material.maxBytes + 1 }, bytes("%PDF"));
    await expect(verifyUploaded(["s/m/1"], "material")).rejects.toMatchObject({ statusCode: 400 });
    expect(removed).toEqual([["s/m/1"]]);
  });
  // 경계값 (9주차 "테스트 케이스 — 경계값"): 한도 딱 그 값은 되고, 1바이트만 넘어도 안 된다. > 를 >= 로 잘못 쓰면 여기서 걸린다
  test.each([
    ["image", "image/png", bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a)],
    ["material", "application/pdf", bytes("%PDF-1.7")],
  ] as const)("경계값: %s는 최대 크기 딱 그 값이면 통과, 1바이트 넘으면 지우고 400", async (kind, contentType, head) => {
    const max = UPLOAD_RULES[kind].maxBytes;
    fake({ contentType, size: max }, head);
    await expect(verifyUploaded(["s/x"], kind)).resolves.toBeUndefined();
    expect(removed).toEqual([]);
    fake({ contentType, size: max - 1 }, head);
    await expect(verifyUploaded(["s/x"], kind)).resolves.toBeUndefined();
    fake({ contentType, size: max + 1 }, head);
    await expect(verifyUploaded(["s/x"], kind)).rejects.toMatchObject({ statusCode: 400 });
    expect(removed).toEqual([["s/x"]]);
  });
  test("한도 숫자: 자료 45MB · 그림 10MB (docs/SECURITY.md 표와 같다)", () => {
    expect(UPLOAD_RULES.material.maxBytes).toBe(45 * 1024 * 1024);
    expect(UPLOAD_RULES.image.maxBytes).toBe(10 * 1024 * 1024);
  });
  test("png라고 했지만 내용이 실행 파일이면 지우고 400", async () => {
    fake({ contentType: "image/png", size: 10 }, bytes("MZ", 0x90, 0));
    await expect(verifyUploaded(["s/n/a"], "image")).rejects.toMatchObject({ statusCode: 400 });
    expect(removed).toEqual([["s/n/a"]]);
  });
  test("파일이 없으면(안 올리고 행만 저장) 400", async () => {
    fake(null, bytes());
    await expect(verifyUploaded(["s/n/a"], "image")).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("과목 용량 한도", () => {
  const MB = 1024 * 1024;
  const removed: string[][] = [];
  function fake(usedBytes: number) {
    removed.length = 0;
    const storage = { remove: jest.fn(async (paths: string[]) => { removed.push(paths); return { error: null }; }) };
    (getSupabase as jest.Mock).mockReturnValue({
      rpc: jest.fn(async () => ({ data: [{ subject_id: "s", bytes: String(usedBytes) }], error: null })),
      storage: { from: () => storage },
    });
  }
  test("올리기 전: 지금 + 올릴 크기가 한도 안이면 통과, 넘으면 413", async () => {
    fake(200 * MB);
    await expect(requireRoom({ id: "s", storage_limit_mb: 250 }, 40 * MB)).resolves.toBeUndefined();
    await expect(requireRoom({ id: "s", storage_limit_mb: 250 }, 60 * MB)).rejects.toMatchObject({ statusCode: 413 });
    await expect(requireRoom({ id: "s" }, 60 * MB)).rejects.toMatchObject({ statusCode: 413 }); // 한도 칸이 없으면 250
  });
  test("경계값: 과목 한도 딱 그 값까지는 되고, 1바이트 넘으면 413 (올리기 전 · 올린 뒤 모두)", async () => {
    const limit = { id: "s", storage_limit_mb: 250 };
    fake(200 * MB);
    await expect(requireRoom(limit, 50 * MB)).resolves.toBeUndefined(); // 200 + 50 = 250 딱
    await expect(requireRoom(limit, 50 * MB + 1)).rejects.toMatchObject({ statusCode: 413 });
    fake(250 * MB);
    await expect(requireRoom(limit, 0)).resolves.toBeUndefined();
    await expect(settleRoom(limit, ["s/x"])).resolves.toBeUndefined(); // 딱 찬 것은 지우지 않는다
    expect(removed).toEqual([]);
    fake(250 * MB + 1);
    await expect(settleRoom(limit, ["s/x"])).rejects.toMatchObject({ statusCode: 413 });
    expect(removed).toEqual([["s/x"]]);
  });
  test("올린 뒤: 실제로 넘었으면 방금 올린 파일만 지우고 413", async () => {
    fake(251 * MB);
    await expect(settleRoom({ id: "s", storage_limit_mb: 250 }, ["s/materials/a.1", "s/materials/a.2"])).rejects.toMatchObject({ statusCode: 413 });
    expect(removed).toEqual([["s/materials/a.1", "s/materials/a.2"]]);
    fake(249 * MB);
    await expect(settleRoom({ id: "s", storage_limit_mb: 250 }, ["s/x"])).resolves.toBeUndefined();
    expect(removed).toEqual([]);
  });
});
