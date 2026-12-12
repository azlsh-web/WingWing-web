/**
 * 🎧 쌤 목소리 (POST /api/tts) — 로그인 → 입력 → 서버 기억 · Storage → Gemini TTS(fetch 대역) → audio/wav.
 * 진짜 Gemini · Storage는 부르지 않는다.
 */
jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";
import { clearAuthCache } from "../src/middleware/auth-cache";
import { TEACHER_VOICES, clearTtsMemory, ttsKey } from "../src/services/tts.service";
import { DEFAULT_TTS_MODEL, pcmToWav } from "../src/utils/tts";

type Row = Record<string, unknown>;
const ME = "11111111-1111-4111-8111-111111111111";
const GMAIL = "99999999-9999-4999-8999-999999999999";
const KEY = "test-gemini-key-do-not-log";

let tokens: Record<string, string>;
let stored: Map<string, Buffer>;
let uploads: string[];
let storageBroken: boolean;

function fakeDb() {
  const profile = (id: string, email: string) => ({ id, email, name: "이름", nickname: "닉네임", avatar: "", provider: "google", user_type: "user", is_active: true, created_at: "", updated_at: "" });
  const profiles = [profile(ME, "me@ajou.ac.kr"), profile(GMAIL, "someone@gmail.com")];
  const from = () => {
    const filters: ((r: Row) => boolean)[] = [];
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      in: () => q,
      is: () => q,
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: profiles.find((r) => filters.every((f) => f(r))) ?? null, error: null }),
      then: (resolve: (v: { data: Row[]; error: null }) => void) => resolve({ data: profiles.filter((r) => filters.every((f) => f(r))), error: null }),
    };
    return q;
  };
  return {
    from,
    auth: { getUser: async (token: string) => (tokens[token] ? { data: { user: { id: tokens[token] } }, error: null } : { data: { user: null }, error: { status: 401 } }) },
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          if (storageBroken) return { data: null, error: { message: "Bucket not found" } };
          const hit = stored.get(`${bucket}/${path}`);
          return hit ? { data: new Blob([new Uint8Array(hit)]), error: null } : { data: null, error: { message: "Object not found" } };
        },
        upload: async (path: string, body: Buffer) => {
          if (storageBroken) return { data: null, error: { message: "Bucket not found" } };
          uploads.push(`${bucket}/${path}`);
          stored.set(`${bucket}/${path}`, body);
          return { data: { path }, error: null };
        },
      }),
    },
  };
}

const PCM = Buffer.alloc(4800, 7); // 0.1초 분량의 소리 (머리 없는 L16)
const geminiAudio = (mimeType = "audio/L16;codec=pcm;rate=24000", data: Buffer = PCM) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType, data: data.toString("base64") } }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });

let fetchMock: jest.SpiedFunction<typeof fetch>;
const sent = (call = 0) => JSON.parse(String((fetchMock.mock.calls[call]![1] as RequestInit).body)) as {
  contents: { parts: { text: string; speech_metadata: { style: string } }[] }[];
  generationConfig: { responseModalities: string[]; speechConfig: { voiceConfig: { voice: string } } };
};

const app = createApp();
let testNo = 0;
const me = () => `me-${testNo}`;
const speak = (body: unknown, token = me()) =>
  request(app).post("/api/tts").set("Authorization", `Bearer ${token}`).send(body as object).buffer(true).parse((res, done) => {
    const parts: Buffer[] = [];
    res.on("data", (c: Buffer) => parts.push(c));
    res.on("end", () => done(null, Buffer.concat(parts)));
  });

let logs: jest.SpiedFunction<typeof console.error>;
beforeEach(() => {
  process.env.GEMINI_API_KEY = KEY;
  delete process.env.GEMINI_TTS_MODEL;
  clearAuthCache();
  clearTtsMemory();
  testNo += 1;
  tokens = { [me()]: ME, [`gmail-${testNo}`]: GMAIL };
  stored = new Map();
  uploads = [];
  storageBroken = false;
  jest.mocked(getSupabase).mockReturnValue(fakeDb() as unknown as ReturnType<typeof getSupabase>);
  fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async () => geminiAudio());
  logs = jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => { delete process.env.GEMINI_API_KEY; });

describe("부르기 전에 거절한다", () => {
  test("로그인 없이는 401, 아주대 계정이 아니면 403 — Gemini를 부르지 않는다", async () => {
    expect((await request(app).post("/api/tts").send({ text: "안녕", voice: "ttak" })).status).toBe(401);
    expect((await speak({ text: "안녕", voice: "ttak" }, `gmail-${testNo}`)).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  test("입력: 글이 없거나 · 400자를 넘거나 · 모르는 쌤이거나 · 다른 칸이 있으면 400", async () => {
    for (const body of [{}, { voice: "ttak" }, { text: "  ", voice: "ttak" }, { text: "가".repeat(401), voice: "ttak" }, { text: "안녕", voice: "Kore" }, { text: "안녕" }, { text: "안녕", voice: "ttak", style: "속삭이듯" }, [], "글자"]) {
      expect([body, (await speak(body)).status]).toEqual([body, 400]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  test("키가 없으면 503 '준비 중' — Storage도 보지 않는다", async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await speak({ text: "안녕", voice: "ttak" });
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(uploads).toEqual([]);
  });
});

describe("만들기 · 같은 소리 주기", () => {
  test("쌤마다 고정 목소리와 말투로 부르고, 머리 없는 PCM에는 WAV 머리를 붙여 audio/wav로 준다", async () => {
    const res = await speak({ text: "미토콘드리아는  ATP를 만들어요.", voice: "yaya" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("audio/wav");
    expect(res.headers["x-tts-cache"]).toBe("miss");
    const body = res.body as Buffer;
    expect(body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(body.length).toBe(44 + PCM.length);
    const url = String(fetchMock.mock.calls[0]![0]);
    expect(url).toContain(`/models/${DEFAULT_TTS_MODEL}:generateContent`);
    expect(url).not.toContain(KEY); // 키는 주소가 아니라 헤더로
    const out = sent();
    expect(out.contents[0]!.parts[0]!.text).toBe("미토콘드리아는 ATP를 만들어요."); // 공백은 하나로
    expect(out.contents[0]!.parts[0]!.speech_metadata.style).toBe(TEACHER_VOICES.yaya.style);
    expect(out.generationConfig.responseModalities).toEqual(["AUDIO"]);
    expect(out.generationConfig.speechConfig.voiceConfig.voice).toBe("Puck");
    expect(uploads).toEqual([`tts/${ttsKey("미토콘드리아는 ATP를 만들어요.", "yaya")}`]);
  });
  test("세 쌤은 서로 다른 목소리다", () => {
    const voices = new Set(Object.values(TEACHER_VOICES).map((v) => v.voice));
    expect(voices.size).toBe(3);
  });
  test("⚙️에서 고른 목소리(speaker)가 쌤 목소리보다 먼저다 — 말투는 그 쌤 것, 파일도 따로", async () => {
    await speak({ text: "고른 목소리", voice: "yaya", speaker: "Charon" });
    expect(sent().generationConfig.speechConfig.voiceConfig.voice).toBe("Charon");
    expect(sent().contents[0]!.parts[0]!.speech_metadata.style).toBe(TEACHER_VOICES.yaya.style);
    await speak({ text: "고른 목소리", voice: "yaya" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Set(uploads).size).toBe(2);
  });
  test("목록 밖 목소리 이름은 400 — 제공사로 보내지 않는다", async () => {
    for (const speaker of ["Zephyr", "kore", "", 3, "../x"]) expect((await speak({ text: "안녕", voice: "ttak", speaker })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  test("같은 쌤 · 같은 글은 두 번째부터 다시 만들지 않는다 (서버 기억)", async () => {
    await speak({ text: "안녕하세요.", voice: "ttak" });
    const again = await speak({ text: "안녕하세요.", voice: "ttak" });
    expect(again.status).toBe(200);
    expect(again.headers["x-tts-cache"]).toBe("hit");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // 다른 쌤이면 새로
    await speak({ text: "안녕하세요.", voice: "dajeong" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  test("서버를 다시 켜도(기억이 비어도) Storage에 있던 파일을 그대로 준다 — 누구나 같은 소리", async () => {
    const first = await speak({ text: "안녕하세요.", voice: "ttak" });
    clearTtsMemory();
    const second = await speak({ text: "안녕하세요.", voice: "ttak" });
    expect(second.headers["x-tts-cache"]).toBe("hit");
    expect(Buffer.compare(first.body as Buffer, second.body as Buffer)).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  test("동시에 같은 문장을 부탁해도 한 번만 만든다", async () => {
    const [a, b] = await Promise.all([speak({ text: "동시에", voice: "ttak" }), speak({ text: "동시에", voice: "ttak" })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  test("WAV(RIFF)로 오면 그대로 준다", async () => {
    const wav = pcmToWav(PCM);
    fetchMock.mockImplementation(async () => geminiAudio("audio/wav", wav));
    const res = await speak({ text: "그대로", voice: "ttak" });
    expect(Buffer.compare(res.body as Buffer, wav)).toBe(0);
  });
  test("Storage 버킷이 없어도 소리는 준다 (저장만 못 한다)", async () => {
    storageBroken = true;
    const res = await speak({ text: "버킷 없음", voice: "ttak" });
    expect(res.status).toBe(200);
    expect(logs.mock.calls.flat().join(" ")).toContain("[TTS] 저장 실패");
  });
});

describe("제공사 실패는 쉬운 안내로 (화면은 브라우저 목소리로 읽는다)", () => {
  test.each([[429, 503], [503, 503], [400, 503], [500, 502]])("제공사 %i → %i, 원문 · 키는 내보내지 않는다", async (from, to) => {
    fetchMock.mockImplementation(async () => new Response(`{"error":{"message":"secret detail ${KEY}"}}`, { status: from }));
    const res = await speak({ text: "실패", voice: "ttak" });
    expect(res.status).toBe(to);
    expect(String(res.body)).not.toContain("secret detail");
    expect(logs.mock.calls.flat().join(" ")).not.toContain(KEY);
    expect(uploads).toEqual([]);
  });
  test("소리가 비어 있으면 502", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "음성 대신 글" }] } }] }), { status: 200 }));
    expect((await speak({ text: "빈 소리", voice: "ttak" })).status).toBe(502);
  });
  test("막힌 글이면 422", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 }));
    expect((await speak({ text: "막힘", voice: "ttak" })).status).toBe(422);
  });
});
