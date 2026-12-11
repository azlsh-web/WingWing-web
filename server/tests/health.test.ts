jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";

// /health/db: 깨우기 예약이 하루 한 번 눌러 Supabase(무료)가 1주 무활동으로 멈추지 않게 한다 (7주차 "비활성 일시 정지")
const limit = jest.fn();
const select = jest.fn(() => ({ limit }));
const from = jest.fn((table: string) => { void table; return { select }; });
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSupabase).mockReturnValue({ from } as unknown as ReturnType<typeof getSupabase>);
});
afterEach(() => jest.restoreAllMocks());

test("/health는 DB에 닿지 않고, /health/db는 DB에 진짜 요청을 한 번 보낸다 (로그인 없이)", async () => {
  limit.mockResolvedValue({ data: [], error: null });
  const app = createApp();
  expect((await request(app).get("/health")).body).toEqual({ status: "ok" });
  expect(from).not.toHaveBeenCalled();
  const res = await request(app).get("/health/db");
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: "ok", db: "ok" });
  expect(from).toHaveBeenCalledWith("subjects");
  expect(limit).toHaveBeenCalledWith(1);
});
test("1분 안에 다시 와도 DB에는 한 번만 묻는다 (누가 마구 눌러도 DB를 두드리지 못하게), 1분이 지나면 다시 묻는다", async () => {
  limit.mockResolvedValue({ data: [], error: null });
  let t = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => t);
  const app = createApp();
  for (let i = 0; i < 5; i++) expect((await request(app).get("/health/db")).status).toBe(200);
  expect(limit).toHaveBeenCalledTimes(1);
  t += 59_999;
  await request(app).get("/health/db");
  expect(limit).toHaveBeenCalledTimes(1);
  t += 1;
  await request(app).get("/health/db");
  expect(limit).toHaveBeenCalledTimes(2);
});
test("DB가 멈췄으면 503 — 다른 오류와 같은 틀이고 DB 오류 원문은 싣지 않는다", async () => {
  limit.mockResolvedValue({ data: null, error: { code: "PGRST000", message: "connection to secret-host refused" } });
  const res = await request(createApp()).get("/health/db");
  expect(res.status).toBe(503);
  expect(res.body).toEqual({ success: false, message: "DB에 닿지 못했습니다.", error: { message: "DB에 닿지 못했습니다." } });
  expect(JSON.stringify(res.body)).not.toContain("secret-host");
});
