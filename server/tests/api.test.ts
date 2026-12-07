jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/users.service");
jest.mock("../src/services/access-requests.service");
jest.mock("../src/services/subjects.service");
jest.mock("../src/services/records.service");
jest.mock("../src/services/content.service");
jest.mock("../src/services/files.service");
jest.mock("../src/services/my-quizzes.service");
jest.mock("../src/services/presence.service");
jest.mock("../src/services/resume.service");
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";
import { defaultNickname } from "../src/middleware/auth.middleware";
import { clearAuthCache } from "../src/middleware/auth-cache";
import * as accessRequests from "../src/services/access-requests.service";
import * as records from "../src/services/records.service";
import * as subjects from "../src/services/subjects.service";
import * as content from "../src/services/content.service";
import * as users from "../src/services/users.service";
import type { ProfileRow } from "../src/types/database.types";

const profile: ProfileRow = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "user@ajou.ac.kr",
  name: "사용자",
  avatar: "",
  provider: "email",
  user_type: "user",
  is_active: true,
  created_at: "2026-11-12",
  updated_at: "2026-11-12",
};
const SUBJECT = "33333333-3333-4333-8333-333333333333";
// profiles·access_grants 조회 대역: 표 이름마다 maybeSingle 결과를 따로 정한다
const results: Record<string, jest.Mock> = { profiles: jest.fn(), access_grants: jest.fn(), access_invites: jest.fn() };
const upserts = jest.fn();
type Query = { select: () => Query; eq: () => Query; maybeSingle: () => unknown; upsert: (row: unknown) => unknown; update: () => unknown };
const query = (table: string): Query => {
  const q: Query = { select: () => q, eq: () => q, maybeSingle: () => results[table]!(), upsert: (row) => { upserts(table, row); return Promise.resolve({ error: null }); },
    update: () => ({ eq: () => ({ is: () => Promise.resolve({ error: null }) }) }) };
  return q;
};
const client = { auth: { getUser: jest.fn() }, from: jest.fn(query) };
const app = createApp();
// 아주대 계정은 늘 열람. canMake = 만들기 승인(access_grants 행)이 있는가 (2026-11-23)
const asUser = (canMake: boolean, userType: "user" | "admin" = "user", email = profile.email) => {
  results.profiles!.mockResolvedValue({ data: { ...profile, user_type: userType, email }, error: null });
  results.access_grants!.mockResolvedValue({ data: canMake ? { user_id: profile.id } : null, error: null });
  results.access_invites!.mockResolvedValue({ data: null, error: null });
};
beforeEach(() => {
  jest.clearAllMocks();
  clearAuthCache(); // 테스트마다 다른 사람으로 들어오므로 기억을 비운다
  jest.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);
  client.auth.getUser.mockResolvedValue({ data: { user: { id: profile.id } }, error: null });
  asUser(false);
});

const adminRoutes: [string, string][] = [
  ["get", "/api/users/all"],
  ["get", "/api/users/invites"],
  ["get", `/api/admin/users/${SUBJECT}/subjects/${SUBJECT}/snapshot`],
  ["get", `/api/admin/users/${SUBJECT}/subjects/${SUBJECT}/notes`],
  ["put", `/api/admin/subjects/${SUBJECT}/storage-limit`],
  ["post", "/api/users/invites"],
  ["delete", "/api/users/invites/a%40b.c"],
  ["put", `/api/users/${profile.id}/type`],
  ["get", "/api/access-requests"],
  ["get", "/api/access-requests/1"],
  ["put", "/api/access-requests/1"],
  ["post", "/api/access-requests/1/approve"],
  ["delete", "/api/access-requests/1"],
];
// 과목 주인 쓰기: 만들기 승인된 사람이면 누구나 컨트롤러까지 간다 — "내 과목인가"는 서비스(requireOwn)가 본다 (🪄 v2)
const ownerRoutes: [string, string][] = [
  ["get", "/api/admin/quiz-requests"],
  ["get", "/api/admin/quiz-reports"],
  ["post", `/api/admin/quiz-reports/${SUBJECT}/resolve`],
  ["post", "/api/admin/quizzes/33333333-3333-4333-8333-333333333333/review"],
  ["post", "/api/admin/subjects"],
  ["patch", `/api/admin/subjects/${SUBJECT}`],
  ["delete", `/api/admin/subjects/${SUBJECT}`],
  ["put", "/api/admin/subjects/order"],
  ["post", `/api/admin/subjects/${SUBJECT}/exams`],
  ["patch", `/api/admin/nodes/${SUBJECT}`],
  ["post", `/api/admin/blocks/${SUBJECT}/revisions`],
  ["post", `/api/admin/subjects/${SUBJECT}/apply`],
  ["post", `/api/admin/apply-jobs/${SUBJECT}/undo`],
  ["post", `/api/admin/subjects/${SUBJECT}/assets/upload-url`],
  ["post", `/api/admin/subjects/${SUBJECT}/materials/upload-urls`],
  ["get", `/api/admin/subjects/${SUBJECT}/storage`],
];
const viewerRoutes: [string, string][] = [
  ["get", "/api/subjects"],
  ["get", `/api/subjects/${SUBJECT}/snapshot`],
  ["post", `/api/subjects/${SUBJECT}/signed-url`],
  ["get", `/api/subjects/${SUBJECT}/marks`],
  ["post", "/api/attempts"],
  ["put", `/api/quiz-states/${SUBJECT}`],
  ["put", `/api/quiz-memos/${SUBJECT}`],
  ["delete", `/api/quiz-memos/${SUBJECT}`],
  ["delete", "/api/marks"],
  ["patch", `/api/notes/${SUBJECT}`],
  ["post", `/api/subjects/${SUBJECT}/my-quizzes`],
  ["put", `/api/my-quizzes/${SUBJECT}/share`],
  ["post", `/api/my-quizzes/${SUBJECT}/retire`],
  ["post", `/api/my-quizzes/${SUBJECT}/report`],
  ["get", `/api/subjects/${SUBJECT}/resume`],
  ["put", `/api/subjects/${SUBJECT}/resume/ox`],
];

test.each([...adminRoutes, ...ownerRoutes, ...viewerRoutes])("비로그인 %s %s 요청은 401", async (method, url) => {
  const result = await request(app)[method as "get"](url);
  expect(result.status).toBe(401);
  expect(getSupabase).not.toHaveBeenCalled();
});
test.each(adminRoutes)("일반 사용자(만들기 승인됨) %s %s 요청은 403", async (method, url) => {
  asUser(true);
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer user-token");
  expect(result.status).toBe(403);
});
test.each(ownerRoutes)("만들기 승인 전(아주대 열람자) %s %s 요청은 403", async (method, url) => {
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer user-token");
  expect(result.status).toBe(403);
  expect(result.body.message).toContain("승인");
});
test.each(viewerRoutes)("아주대 계정은 승인 없이 %s %s 요청이 컨트롤러로 전달", async (method, url) => {
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer user-token").send({});
  expect([200, 201, 204]).toContain(result.status);
});
test.each([...ownerRoutes, ...viewerRoutes])("아주대가 아닌 계정은 %s %s 요청이 403", async (method, url) => {
  asUser(true, "user", "someone@gmail.com");
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer user-token");
  expect(result.status).toBe(403);
});
test.each([...ownerRoutes, ...viewerRoutes])("만들기 승인 후 %s %s 요청은 컨트롤러로 전달", async (method, url) => {
  asUser(true);
  jest.mocked(content.saveChild).mockResolvedValue({ created: true, row: {} });
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer user-token").send({});
  expect([200, 201, 204]).toContain(result.status);
});
test.each([...adminRoutes, ...ownerRoutes])("관리자 %s %s 요청은 컨트롤러로 전달", async (method, url) => {
  asUser(false, "admin");
  jest.mocked(content.saveChild).mockResolvedValue({ created: true, row: {} });
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer admin-token").send({ status: "rejected", userType: "user" });
  expect([200, 201, 204]).toContain(result.status);
});

test("health와 공급자 상태는 인증을 요구하지 않는다", async () => {
  expect((await request(app).get("/health")).body).toEqual({ status: "ok" });
  expect(client.auth.getUser).not.toHaveBeenCalled();
});
// [이론: JWT 검증] 아래 대역은 Auth의 검증 실패를 가정해 HTTP 처리를 확인합니다.
test("만료·위조 토큰, 비활성 계정, 누락 프로필을 거절한다", async () => {
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 401 } });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer invalid")).status).toBe(401);
  results.profiles!.mockResolvedValueOnce({ data: { ...profile, is_active: false }, error: null });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer token")).status).toBe(403);
  results.profiles!.mockResolvedValueOnce({ data: null, error: null });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer token")).status).toBe(403);
  expect((await request(app).get("/api/auth/me").set("Authorization", "Basic abc")).status).toBe(401);
});
test("미리 승인 명단에 있으면 첫 로그인 때 만들기 권한이 생긴다", async () => {
  results.access_invites!.mockResolvedValueOnce({ data: null, error: null }); // 닉네임용 이름 찾기
  results.access_invites!.mockResolvedValueOnce({ data: { invited_by: "admin-id" }, error: null });
  const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer token");
  expect(res.status).toBe(200);
  expect(res.body.data.user).toMatchObject({ canView: true, canMake: true });
  expect(upserts).toHaveBeenCalledWith("access_grants", { user_id: profile.id, granted_by: "admin-id" });
});
test("아주대 계정이 아니면(옛 익명·다른 이메일) 승인돼 있어도 열람·만들기 403", async () => {
  for (const email of ["", "someone@gmail.com"]) {
    results.profiles!.mockResolvedValue({ data: { ...profile, email }, error: null });
    results.access_grants!.mockResolvedValue({ data: { user_id: profile.id }, error: null });
    const me = await request(app).get("/api/auth/me").set("Authorization", "Bearer token");
    expect(me.body.data.user).toMatchObject({ canView: false, canMake: false });
    expect((await request(app).get("/api/subjects").set("Authorization", "Bearer token")).status).toBe(403);
  }
});
test("닉네임이 없으면 아주대 아이디로 채운다", async () => {
  const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer token");
  expect(res.body.data.user.nickname).toBe("user");
  expect(defaultNickname("tkddn2887@ajou.ac.kr", "심상우", "사용자")).toBe("심상우");
  expect(defaultNickname("rhkrekrud04@ajou.ac.kr", null, "곽다경")).toBe("곽다경");
  expect(defaultNickname("ab@ajou.ac.kr", "", "사용자")).toBe("ab");
});
test("인증 서버 장애는 로그인 오류와 구별한다 (503)", async () => {
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 503 } });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer token")).status).toBe(503);
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: "AuthRetryableFetchError", status: 0 } });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer token")).status).toBe(503);
});
test("프로필 응답에는 UUID와 camelCase 역할·열람·만들기 권한이 있다", async () => {
  const response = await request(app).get("/api/auth/me").set("Authorization", "Bearer token");
  expect(response.body.data.user).toMatchObject({ id: profile.id, userType: "user", isActive: true, canView: true, canMake: false });
  expect(response.body.data.user).not.toHaveProperty("password");
  expect(client.auth.getUser).toHaveBeenCalledWith("token");
  asUser(true);
  // 서버 밖에서 생긴 권한은 기억을 비우기 전(토큰 만료 전)에는 옛 값 — 서버 API로 바꾸면 비운다
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer token")).body.data.user.canMake).toBe(false);
  clearAuthCache();
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer token")).body.data.user.canMake).toBe(true);
});
test("승인 전에도 만들기 신청과 내 신청 보기는 된다", async () => {
  jest.mocked(accessRequests.createAccessRequest).mockResolvedValue({ id: 1 } as never);
  expect((await request(app).post("/api/access-requests").set("Authorization", "Bearer token").send({ message: "보고 싶어요" })).status).toBe(201);
  expect((await request(app).get("/api/access-requests/mine").set("Authorization", "Bearer token")).status).toBe(200);
});
test("신청·기록·프로필 수정은 검증한 사용자로 서비스를 호출한다 (본문의 id를 믿지 않음)", async () => {
  await request(app).post("/api/access-requests").set("Authorization", "Bearer token").send({ requesterId: "forged" });
  expect(accessRequests.createAccessRequest).toHaveBeenCalledWith({ requesterId: "forged" }, expect.objectContaining({ id: profile.id }));
  asUser(true);
  await request(app).post("/api/attempts").set("Authorization", "Bearer token").send({ user_id: "forged" });
  expect(records.addAttempt).toHaveBeenCalledWith({ user_id: "forged" }, expect.objectContaining({ id: profile.id }));
  await request(app).get(`/api/subjects/${SUBJECT}/snapshot`).set("Authorization", "Bearer token");
  expect(subjects.getSnapshot).toHaveBeenCalledWith(SUBJECT, expect.objectContaining({ id: profile.id, canView: true }));
  await request(app).put("/api/users/profile").set("Authorization", "Bearer token").send({ name: "이름" });
  expect(users.updateProfile).toHaveBeenCalledWith(profile.id, { name: "이름" });
});
test("CORS는 허용한 클라이언트(127.0.0.1:5173)의 Authorization 사전 요청을 허용한다", async () => {
  const response = await request(app)
    .options("/api/users/all")
    .set("Origin", "http://127.0.0.1:5173")
    .set("Access-Control-Request-Method", "GET")
    .set("Access-Control-Request-Headers", "authorization");
  expect(response.status).toBe(204);
  expect(response.headers["access-control-allow-headers"]).toContain("Authorization");
  expect(response.headers["access-control-allow-credentials"]).toBeUndefined();
  const other = await request(app).options("/api/users/all").set("Origin", "http://localhost:5173").set("Access-Control-Request-Method", "GET");
  expect(other.headers["access-control-allow-origin"]).toBeUndefined();
});
test("없는 경로·서버가 다루지 않는 일은 404", async () => {
  expect((await request(app).post("/api/auth/login")).status).toBe(404);
  expect((await request(app).get("/api/nothing")).body).toEqual({ error: { message: "Resource not found" } });
});
test("오류 응답 모양은 실습과 같다", async () => {
  const result = await request(app).get("/api/subjects");
  expect(result.body).toEqual({ success: false, message: "로그인이 필요합니다.", error: { message: "로그인이 필요합니다." } });
});

// ── 로그인 확인 기억 (auth-cache.ts, 2026-11-23)
test("같은 토큰은 두 번째 요청부터 Supabase에 다시 묻지 않는다", async () => {
  asUser(true);
  jest.mocked(subjects.listSubjects).mockResolvedValue([]);
  const first = await request(app).get("/api/subjects").set("Authorization", "Bearer cached-token");
  const second = await request(app).get("/api/subjects").set("Authorization", "Bearer cached-token");
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(client.auth.getUser).toHaveBeenCalledTimes(1);
  expect(first.headers["server-timing"]).toContain('desc="miss"');
  expect(second.headers["server-timing"]).toContain('desc="hit"');
});
test("다른 토큰은 따로 확인한다", async () => {
  asUser(true);
  jest.mocked(subjects.listSubjects).mockResolvedValue([]);
  await request(app).get("/api/subjects").set("Authorization", "Bearer token-a");
  await request(app).get("/api/subjects").set("Authorization", "Bearer token-b");
  expect(client.auth.getUser).toHaveBeenCalledTimes(2);
});
test("실패한 확인은 기억하지 않는다", async () => {
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 401 } });
  expect((await request(app).get("/api/subjects").set("Authorization", "Bearer bad-then-good")).status).toBe(401);
  asUser(true);
  jest.mocked(subjects.listSubjects).mockResolvedValue([]);
  expect((await request(app).get("/api/subjects").set("Authorization", "Bearer bad-then-good")).status).toBe(200);
});
test("만들기 신청을 승인하면 기억을 비워 다시 확인한다", async () => {
  asUser(false);
  expect((await request(app).get("/api/admin/quiz-requests").set("Authorization", "Bearer friend")).status).toBe(403);
  asUser(true, "admin");
  jest.mocked(accessRequests.approveAccessRequest).mockResolvedValue({} as never);
  await request(app).post("/api/access-requests/1/approve").set("Authorization", "Bearer admin");
  asUser(true);
  expect((await request(app).get("/api/admin/quiz-requests").set("Authorization", "Bearer friend")).status).toBe(200);
});
test("관리자 권한을 거두면 바로 반영된다", async () => {
  asUser(true, "admin");
  jest.mocked(users.getAllUsers).mockResolvedValue([] as never);
  expect((await request(app).get("/api/users/all").set("Authorization", "Bearer was-admin")).status).toBe(200);
  jest.mocked(users.changeUserType).mockResolvedValue({} as never);
  await request(app).put("/api/users/22222222-2222-4222-8222-222222222222/type").set("Authorization", "Bearer was-admin").send({ userType: "user" });
  asUser(true, "user");
  expect((await request(app).get("/api/users/all").set("Authorization", "Bearer was-admin")).status).toBe(403);
});
