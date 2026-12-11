import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createClient } from "@supabase/supabase-js";
import createApp from "../src/app";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

// 실제 Supabase로 끝까지 확인한다: 가입 → 401/403 → 관리자 과목 만들기 · 공개 → 아주대가 아닌 계정은 막힘 → 로그아웃한 토큰 거부.
// 이 실행에서 만든 계정·과목만 만들고 지운다(관리자 계정 둘·과목 하나). 기존 데이터는 건드리지 않는다.
// 주의: 검사용 계정을 비밀번호로 로그인시키므로 Supabase Email 로그인이 켜져 있어야 돈다. 운영은 구글만 쓰므로 꺼 두었다(docs/SECURITY.md) —
//      이 검사가 꼭 필요할 때만 잠깐 켜고 끝나면 다시 끈다.
async function main() {
  const db = getSupabase();
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key || key.includes("replace_with"))
    throw new Error("실제 인증 검사에는 서버 .env의 SUPABASE_PUBLISHABLE_KEY가 필요합니다.");
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const run = `wingwing-${Date.now()}-${randomBytes(3).toString("hex")}`;
  const password = `Ww!${randomBytes(18).toString("base64url")}`;
  const emails = { admin: `${run}-admin@example.com`, user: `${run}-user@example.com` };
  const created: string[] = [];
  const report: string[] = [];

  const server = createApp().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  async function api(method: string, path: string, expected: number, token?: string, body?: unknown) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = res.status === 204 ? null : ((await res.json().catch(() => null)) as { data?: unknown } | null);
    assert.equal(res.status, expected, `${method} ${path}: ${res.status} (기대 ${expected}) ${JSON.stringify(json)}`);
    report.push(`${method} ${path} → ${res.status}`);
    return json?.data as Record<string, unknown> | undefined;
  }
  async function signIn(email: string) {
    // 이메일 확인 없이 바로 쓰도록 서버 키로 계정을 만든다(검사용)
    const made = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: email.split("@")[0] } });
    if (made.error || !made.data.user) throw new Error(`계정 만들기 실패: ${made.error?.message}`);
    created.push(made.data.user.id);
    const client = createClient(url, key!, options);
    const session = await client.auth.signInWithPassword({ email, password });
    if (session.error || !session.data.session) throw new Error(`로그인 실패: ${session.error?.message}`);
    return { id: made.data.user.id, token: session.data.session.access_token };
  }

  let subjectId: string | undefined;
  try {
    const admin = await signIn(emails.admin);
    const user = await signIn(emails.user);
    const promote = await db.rpc("set_wingwing_user_type", { p_user_id: admin.id, p_user_type: "admin" });
    if (promote.error) throwDatabaseError(promote.error);

    await api("GET", "/api/subjects", 401);
    const me = await api("GET", "/api/auth/me", 200, user.token);
    assert.equal((me?.user as { canView: boolean }).canView, false);
    await api("GET", "/api/subjects", 403, user.token);

    // 관리자: 과목 만들기 → 공개
    const subject = await api("POST", "/api/admin/subjects", 201, admin.token, { name: `${run} 검사 과목`, schedule: [] });
    subjectId = String(subject?.id);
    // 공개는 PATCH로 직접 켜지 못한다 (2026-12-08: 공개 신청 → 관리자 승인). 관리자 본인 과목은 신청 = 바로 공개
    await api("PATCH", `/api/admin/subjects/${subjectId}`, 403, admin.token, { published: true });
    const opened = await api("POST", `/api/admin/subjects/${subjectId}/publish-request`, 200, admin.token);
    assert.equal(opened?.published, true);
    await api("PATCH", `/api/admin/subjects/${subjectId}`, 403, user.token, { published: false });

    // 아주대가 아닌 계정: 열람·만들기 신청·주인 쓰기 모두 막힌다 (2026-11-23: 열람은 아주대 계정이면 승인 없이, 신청은 🪄 만들기 권한용)
    // 아주대 계정은 Google 로그인으로만 만들 수 있어 이 검사에서는 만들지 않는다 — 열람·만들기 경계는 server/tests/api.test.ts가 본다
    assert.equal((me?.user as { canMake: boolean }).canMake, false);
    await api("POST", "/api/access-requests", 403, user.token, { message: "검사" });
    await api("GET", `/api/subjects/${subjectId}/snapshot`, 403, user.token);
    await api("GET", `/api/subjects/${subjectId}/snapshot`, 200, admin.token);
    await api("DELETE", `/api/admin/subjects/${subjectId}`, 403, user.token);
    // 로그아웃한 토큰은 만료 전이라도 바로 거부 (2026-12-11)
    await api("POST", "/api/auth/logout", 204, admin.token);
    await api("GET", "/api/auth/me", 401, admin.token);
    console.log(JSON.stringify({ ok: true, report }, null, 2));
  } finally {
    if (subjectId) await db.from("subjects").delete().eq("id", subjectId);
    // 신청자(열람자)를 먼저 지운다: 신청·권한이 함께 지워져야 검토자(관리자) 행을 지울 수 있다
    for (const id of created.reverse()) await db.auth.admin.deleteUser(id);
    server.close();
  }
}
main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
