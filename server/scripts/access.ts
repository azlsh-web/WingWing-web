import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

/**
 * 관리자 터미널 명령 (서버 키 필요, 공개 HTTP 라우트 아님)
 *   npm run access -- invite <이메일> [이메일 …]   미리 승인 명단에 넣기 (가입한 사람이면 바로 🪄 만들기 권한)
 *   npm run access -- list                         명단과 권한 보기
 *   npm run access -- publish <과목 이름>          관리자 과목을 공개로 (unpublish로 되돌림)
 */
async function admin() {
  const { data, error } = await getSupabase().from("profiles").select("id").eq("user_type", "admin").eq("is_active", true);
  if (error) throwDatabaseError(error);
  if (!data || data.length !== 1) throw new Error("관리자 계정이 정확히 하나여야 해요");
  return String((data[0] as { id: string }).id);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const db = getSupabase();
  if (cmd === "invite" && args.length) {
    const by = await admin();
    const emails = args.map((e) => e.trim().toLowerCase());
    const up = await db.from("access_invites").upsert(emails.map((email) => ({ email, invited_by: by })), { onConflict: "email" });
    if (up.error) throwDatabaseError(up.error);
    // 이미 가입한 사람은 지금 바로 권한을 만든다
    const p = await db.from("profiles").select("id, email").in("email", emails);
    if (p.error) throwDatabaseError(p.error);
    for (const row of (p.data ?? []) as { id: string; email: string }[]) {
      const g = await db.from("access_grants").upsert({ user_id: row.id, granted_by: by }, { onConflict: "user_id", ignoreDuplicates: true });
      if (g.error) throwDatabaseError(g.error);
    }
    console.log(`명단에 ${emails.length}명 (이미 가입해 바로 권한을 준 사람 ${p.data?.length ?? 0}명)`);
  } else if (cmd === "list") {
    const inv = await db.from("access_invites").select("email, created_at").order("created_at");
    if (inv.error) throwDatabaseError(inv.error);
    const prof = await db.from("profiles").select("id, email");
    const grants = await db.from("access_grants").select("user_id");
    const granted = new Set(((grants.data ?? []) as { user_id: string }[]).map((g) => g.user_id));
    const byEmail = new Map(((prof.data ?? []) as { id: string; email: string }[]).map((x) => [x.email, x.id]));
    for (const i of (inv.data ?? []) as { email: string }[]) {
      const id = byEmail.get(i.email);
      console.log(`${i.email}  ${!id ? "아직 가입 전" : granted.has(id) ? "만들기 가능" : "가입함(다음 로그인 때 만들기 권한)"}`);
    }
  } else if ((cmd === "publish" || cmd === "unpublish") && args.length) {
    const by = await admin();
    const name = args.join(" ");
    const r = await db.from("subjects").update({ published: cmd === "publish" }).eq("owner_id", by).eq("name", name).select("name, published");
    if (r.error) throwDatabaseError(r.error);
    if (!r.data?.length) throw new Error(`관리자 과목 "${name}"을 못 찾았어요`);
    console.log(`"${name}" ${cmd === "publish" ? "공개" : "비공개"}로 바꿨어요`);
  } else {
    throw new Error("사용법: npm run access -- invite <이메일…> | list | publish <과목> | unpublish <과목>");
  }
}
main().catch((e: Error) => {
  console.error(e.message);
  process.exitCode = 1;
});
