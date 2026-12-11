import express from "express";
import request from "supertest";
import createApp from "../src/app";
import { failureLock, rateLimit, securityHeaders } from "../src/middleware/security.middleware";
import errorHandler from "../src/middleware/error.middleware";
import { orEq } from "../src/utils/filters";
import HttpError from "../src/utils/httpError";
import requestLog, { safePath } from "../src/middleware/requestLog.middleware";

describe("보안 헤더", () => {
  const app = createApp();
  test("health 응답에 기본 보안 헤더가 붙고 X-Powered-By는 없다", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
  test("production에서만 HSTS가 붙는다", async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prod = express().use(securityHeaders()).get("/x", (_q, r) => void r.send("ok"));
    const res = await request(prod).get("/x");
    process.env.NODE_ENV = before;
    expect(res.headers["strict-transport-security"]).toContain("max-age");
  });
});

describe("요청 제한", () => {
  const build = (now: () => number) =>
    express().use(rateLimit({ max: 3, windowMs: 1000, now })).get("/x", (_q, r) => void r.send("ok")).use(errorHandler);

  test("한도 안에서는 통과하고 넘으면 429와 Retry-After", async () => {
    const app = build(() => 0);
    for (let i = 0; i < 3; i++) expect((await request(app).get("/x")).status).toBe(200);
    const blocked = await request(app).get("/x");
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBe("1");
    expect(blocked.headers["ratelimit-remaining"]).toBe("0");
  });
  test("창이 지나면 다시 통과한다", async () => {
    let t = 0;
    const app = build(() => t);
    for (let i = 0; i < 4; i++) await request(app).get("/x");
    t = 1500;
    expect((await request(app).get("/x")).status).toBe(200);
  });
  test("토큰이 다르면 따로 센다", async () => {
    const app = build(() => 0);
    for (let i = 0; i < 4; i++) await request(app).get("/x").set("Authorization", "Bearer aaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    const other = await request(app).get("/x").set("Authorization", "Bearer bbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    expect(other.status).toBe(200);
  });
});

describe("실패 잠금", () => {
  test("max번 실패하면 잠기고, 시간이 지나거나 성공하면 풀린다", () => {
    let t = 0;
    const lock = failureLock({ max: 3, lockMs: 1000, now: () => t });
    for (let i = 0; i < 3; i++) { expect(() => lock.check("ip:1")).not.toThrow(); lock.fail("ip:1"); }
    expect(() => lock.check("ip:1")).toThrow(expect.objectContaining({ statusCode: 429 }));
    expect(() => lock.check("ip:2")).not.toThrow(); // 다른 IP는 따로
    t = 1500;
    expect(() => lock.check("ip:1")).not.toThrow();
    lock.fail("ip:1"); lock.fail("ip:1"); lock.succeed("ip:1"); lock.fail("ip:1");
    expect(() => lock.check("ip:1")).not.toThrow();
  });
});

describe("필터 문자열 (orEq)", () => {
  test("UUID·참거짓은 그대로, 쉼표·괄호·점이 섞인 값은 400", () => {
    expect(orEq([["owner_id", "11111111-1111-4111-8111-111111111111"], ["published", true]])).toBe("owner_id.eq.11111111-1111-4111-8111-111111111111,published.eq.true");
    expect(() => orEq([["owner_id", "x,published.eq.true"]])).toThrow(expect.objectContaining({ statusCode: 400 }));
    expect(() => orEq([["owner_id", "a)or(b"]])).toThrow();
    expect(() => orEq([["owner_id; drop", "a"]])).toThrow();
  });
});

describe("오류 응답", () => {
  test("404 · 429 · 401 · 400(깨진 JSON)이 모두 같은 틀 { success:false, message, error:{message} }", async () => {
    const app = createApp();
    const shape = (body: unknown) => {
      const b = body as { success?: unknown; message?: unknown; error?: { message?: unknown } };
      expect(Object.keys(b).sort()).toEqual(["error", "message", "success"]);
      expect(b.success).toBe(false);
      expect(typeof b.message).toBe("string");
      expect(b.error).toEqual({ message: b.message });
    };
    shape((await request(app).get("/api/nothing")).body); // 404
    shape((await request(app).get("/api/subjects")).body); // 401
    const broken = await request(app).post("/api/attempts").set("Content-Type", "application/json").send("{깨진");
    expect(broken.status).toBe(400);
    shape(broken.body);
    const limited = express().use(rateLimit({ max: 0, windowMs: 1000 })).use(errorHandler);
    const tooMany = await request(limited).get("/x");
    expect(tooMany.status).toBe(429);
    shape(tooMany.body);
  });
  test("예상 못 한 500은 원문을 숨기고, 우리가 만든 오류 문구는 그대로", async () => {
    const app = express()
      .get("/boom", () => { throw new Error("relation \"secret_table\" does not exist"); })
      .get("/mine", () => { throw new HttpError(409, "이미 있어요."); })
      .use(errorHandler);
    const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const boom = await request(app).get("/boom");
    spy.mockRestore();
    expect(boom.status).toBe(500);
    expect(JSON.stringify(boom.body)).not.toContain("secret_table");
    const mine = await request(app).get("/mine");
    expect(mine.body.message).toBe("이미 있어요.");
  });
});

describe("요청 로그", () => {
  const SUBJECT = "33333333-3333-4333-8333-333333333333";
  const build = (lines: string[]) =>
    express()
      .use(express.json())
      .use(requestLog((line) => lines.push(line)))
      .get("/health", (_q, r) => void r.json({ status: "ok" }))
      .post("/api/subjects/:id/notes", (q, r) => { q.auth = { id: "user-1" } as typeof q.auth; r.status(201).json({ data: {} }); })
      .delete("/api/users/invites/:email", (_q, r) => void r.status(204).send())
      .use((_q, r) => void r.status(404).json({}));
  test("메서드 · 경로 · 상태 · 시간 · 사용자 id 한 줄", async () => {
    const lines: string[] = [];
    await request(build(lines)).post(`/api/subjects/${SUBJECT}/notes`).send({ markdown: "비밀 메모" });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(new RegExp(`^\\[req\\] POST /api/subjects/${SUBJECT}/notes 201 \\d+ms user=user-1$`));
  });
  test("본문 · 로그인 증표 · 쿼리 값 · 경로 속 이메일은 찍지 않는다", async () => {
    const lines: string[] = [];
    const app = build(lines);
    await request(app).post(`/api/subjects/${SUBJECT}/notes?secret=query-value`).set("Authorization", "Bearer very-secret-credential").send({ markdown: "비밀 메모" });
    await request(app).delete("/api/users/invites/friend%40ajou.ac.kr");
    const all = lines.join("\n");
    for (const leak of ["비밀 메모", "very-secret-credential", "query-value", "secret", "friend", "ajou"]) expect(all).not.toContain(leak);
    expect(lines[1]).toMatch(/^\[req\] DELETE \/api\/users\/invites\/:x 204 \d+ms user=-$/);
  });
  test("로그인 전에 끝난 요청은 user=- , 상태 확인(/health)과 사전 요청(OPTIONS)은 적지 않는다", async () => {
    const lines: string[] = [];
    const app = build(lines);
    await request(app).get("/health");
    await request(app).options("/api/nothing");
    await request(app).get("/api/nothing");
    expect(lines).toEqual([expect.stringMatching(/^\[req\] GET \/api\/nothing 404 \d+ms user=-$/)]);
  });
  test("경로 가리기: ID · 짧은 영문만 남긴다", () => {
    expect(safePath("/api/admin/materials/abc_1-2/pages?from=1&to=30")).toBe("/api/admin/materials/abc_1-2/pages");
    expect(safePath("/api/x/" + "a".repeat(41))).toBe("/api/x/:x");
    expect(safePath("/api/x/%EA%B0%80")).toBe("/api/x/:x");
  });
});
