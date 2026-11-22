import express from "express";
import request from "supertest";
import createApp from "../src/app";
import { rateLimit, securityHeaders } from "../src/middleware/security.middleware";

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
    express().use(rateLimit({ max: 3, windowMs: 1000, now })).get("/x", (_q, r) => void r.send("ok"));

  test("한도 안에서는 통과하고 넘으면 429와 Retry-After", async () => {
    const app = build(() => 0);
    for (let i = 0; i < 3; i++) expect((await request(app).get("/x")).status).toBe(200);
    const blocked = await request(app).get("/x");
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBe("1");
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
