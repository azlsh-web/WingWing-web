import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createClient } from "@supabase/supabase-js";
import createApp from "../src/app";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

// 실제 Supabase로 끝까지 확인한다: 가입 → 401/403 → 열람 신청 → 승인(두 번) → 열람 성공 → 관리자 쓰기.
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

    // 관리자: 과목 만들기 → 공개 (run_as_user 없이 되는 쓰기 + 공개 칸)
    const subject = await api("POST", "/api/admin/subjects", 201, admin.token, { name: `${run} 검사 과목`, schedule: [] });
    subjectId = String(subject?.id);
    await api("PATCH", `/api/admin/subjects/${subjectId}`, 200, admin.token, { published: true });
    await api("PATCH", `/api/admin/subjects/${subjectId}`, 403, user.token, { published: false });

    // 열람 신청 → 승인 두 번(같은 결과) → 열람
    const request = await api("POST", "/api/access-requests", 201, user.token, { message: "검사" });
    await api("POST", "/api/access-requests", 409, user.token, {});
    await api("POST", `/api/access-requests/${request?.id}/approve`, 403, user.token);
    const first = await api("POST", `/api/access-requests/${request?.id}/approve`, 200, admin.token);
    const again = await api("POST", `/api/access-requests/${request?.id}/approve`, 200, admin.token);
    assert.deepEqual(again, first);
    const list = (await api("GET", "/api/subjects", 200, user.token)) as unknown as { id: string }[];
    assert.ok(list.some((s) => s.id === subjectId));
    // get_snapshot을 run_as_user로 — 열람자는 수업 기록이 비어 있다
    const snap = await api("GET", `/api/subjects/${subjectId}/snapshot`, 200, user.token);
    assert.deepEqual(snap?.lectures, []);
    await api("GET", `/api/subjects/${subjectId}/snapshot`, 200, admin.token);
    await api("DELETE", `/api/admin/subjects/${subjectId}`, 403, user.token);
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
