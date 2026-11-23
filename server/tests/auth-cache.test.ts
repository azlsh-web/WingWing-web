import { cachedAuth, clearAuthCache } from "../src/middleware/auth-cache";
import type { AppUser } from "../src/types/auth.types";

const user = { id: "u1", canView: true } as AppUser;
// exp(초)만 담은 가짜 JWT. 서명은 Supabase가 확인하므로 여기서는 보지 않는다
const jwt = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;

beforeEach(() => clearAuthCache());

test("토큰 만료 시각까지 기억하고, 지나면 다시 확인한다", async () => {
  const now = 1_000_000_000_000;
  const token = jwt(now / 1000 + 600); // 10분 뒤 만료
  const load = jest.fn().mockResolvedValue(user);
  await cachedAuth(token, load, now);
  expect((await cachedAuth(token, load, now + 9 * 60_000)).hit).toBe(true);
  expect((await cachedAuth(token, load, now + 11 * 60_000)).hit).toBe(false);
  expect(load).toHaveBeenCalledTimes(2);
});
test("만료가 아주 멀어도 1시간보다 오래 기억하지 않는다", async () => {
  const now = 1_000_000_000_000;
  const token = jwt(now / 1000 + 24 * 3600);
  const load = jest.fn().mockResolvedValue(user);
  await cachedAuth(token, load, now);
  expect((await cachedAuth(token, load, now + 61 * 60_000)).hit).toBe(false);
});
test("동시에 온 같은 토큰은 확인을 한 번만 한다", async () => {
  const load = jest.fn().mockResolvedValue(user);
  await Promise.all([cachedAuth("t", load), cachedAuth("t", load), cachedAuth("t", load)]);
  expect(load).toHaveBeenCalledTimes(1);
});
test("요청마다 복사본을 준다 (한 요청이 고쳐도 다른 요청에 번지지 않게)", async () => {
  const load = jest.fn().mockResolvedValue(user);
  const a = await cachedAuth("t", load);
  a.user.nickname = "바뀜";
  const b = await cachedAuth("t", load);
  expect(b.user.nickname).toBeUndefined();
});
