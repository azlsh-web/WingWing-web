import request from "supertest";
import createApp from "../src/app";
import { createAuthProvidersReader } from "../src/services/auth-providers.service";

const settings = { external: { email: true, google: true } };
const fetchMock = jest.fn();
beforeEach(() => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});
const ok = (body: unknown) => ({ ok: true, json: async () => body });

test("사용 가능 여부만 돌려주고 키를 싣지 않는다 (네이버는 아직 없음)", async () => {
  fetchMock.mockResolvedValueOnce(ok(settings)).mockResolvedValueOnce({ ok: false, json: async () => ({}) });
  const data = await createAuthProvidersReader()();
  expect(data).toEqual({
    email: { provider: "email", enabled: true },
    google: { provider: "google", enabled: true },
    naver: { provider: "custom:naver", enabled: false },
  });
  expect(JSON.stringify(data)).not.toContain("sb_secret");
});
test("60초 동안은 다시 묻지 않고, 동시에 온 요청은 하나로 묶는다", async () => {
  fetchMock.mockImplementation(async (url: string) => (url.endsWith("/settings") ? ok(settings) : ok({ providers: [] })));
  const read = createAuthProvidersReader();
  await Promise.all([read(), read()]);
  await read();
  expect(fetchMock).toHaveBeenCalledTimes(2); // settings + custom-providers 한 번씩
  const now = Date.now();
  jest.spyOn(Date, "now").mockReturnValue(now + 61_000);
  await read();
  expect(fetchMock).toHaveBeenCalledTimes(4);
  jest.restoreAllMocks();
});
test("Auth 설정을 못 읽으면 503 (꺼짐으로 오인하지 않는다)", async () => {
  fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
  await expect(createAuthProvidersReader()()).rejects.toMatchObject({ statusCode: 503 });
});
test("GET /api/auth/providers는 Cache-Control: no-store", async () => {
  fetchMock.mockImplementation(async (url: string) => (url.endsWith("/settings") ? ok(settings) : ok({ providers: [] })));
  const res = await request(createApp()).get("/api/auth/providers");
  expect(res.status).toBe(200);
  expect(res.headers["cache-control"]).toBe("no-store");
  expect(res.body.data.google.enabled).toBe(true);
});
