import { getSupabase, throwDatabaseError } from "../config/supabase";
import { profileResponse } from "../types/auth.types";
import { THEMES, WORKBOOK_FORMATS, WORKBOOK_RESULTS, type ProfileRow, type UserPrefs, type WorkbookPickPref } from "../types/database.types";
import HttpError from "../utils/httpError";
import { isAjou } from "../middleware/auth.middleware";
import { objectBody, oneOf, textField, uuid } from "../utils/input";

export async function getAllUsers() {
  const db = getSupabase();
  const { data, error } = await db
    .from("profiles")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  // 관리 화면: 마지막 접속 시각·보던 곳도 함께. 만들기는 볼 수 있는 사람 누구나 (2026-12-08)
  return ((data ?? []) as ProfileRow[]).map((row) => ({ ...profileResponse(row, isAjou(row.email), isAjou(row.email)), lastSeenAt: row.last_seen_at ?? null, lastWhere: row.last_where ?? null }));
}
/** 문제집 id 모양: author:<작성자 uuid 또는 wingwing>:<회차> (src/features/subject/quiz/books.ts) */
const BOOK_ID = /^author:(wingwing|[0-9a-f-]{36}):[1-9]\d{0,3}$/i;
/** 📒 필터 기억: 과목 uuid → 고른 값. 과목 수 · 목록 길이를 묶어 칸이 한없이 커지지 않게 */
function workbookPrefs(value: unknown): Record<string, WorkbookPickPref> {
  const input = objectBody(value);
  const entries = Object.entries(input);
  if (entries.length > 200) throw new HttpError(400, "workbook은 과목 200개까지입니다.");
  const out: Record<string, WorkbookPickPref> = {};
  for (const [subjectId, raw] of entries) {
    const pick = objectBody(raw);
    const list = (v: unknown, field: string, max: number) => {
      if (!Array.isArray(v) || v.length > max) throw new HttpError(400, `workbook.${field}는 ${max}개까지의 배열이어야 합니다.`);
      return v as unknown[];
    };
    out[uuid(subjectId, "과목 ID")] = {
      books: list(pick.books, "books", 100).map((b) => {
        if (typeof b !== "string" || !BOOK_ID.test(b)) throw new HttpError(400, "workbook.books 값이 올바르지 않습니다.");
        return b;
      }),
      formats: list(pick.formats, "formats", WORKBOOK_FORMATS.length).map((f) => oneOf(f, "workbook.formats", WORKBOOK_FORMATS)),
      results: list(pick.results, "results", WORKBOOK_RESULTS.length).map((r) => oneOf(r, "workbook.results", WORKBOOK_RESULTS)),
    };
  }
  return out;
}
/** 보기 설정: 아는 키·값만 통과 (아무 JSON이나 쌓이지 않게) */
export function prefsField(value: unknown): UserPrefs {
  const input = objectBody(value);
  const out: UserPrefs = {};
  for (const [k, v] of Object.entries(input)) {
    if (k === "explanationEditions") {
      const editions = Object.entries(objectBody(v));
      if (editions.length !== 1) throw new HttpError(400, "한 번에 한 과목의 업데이트를 선택해 주세요.");
      const [subjectId, version] = editions[0]!;
      if (version !== 1) throw new HttpError(400, "알 수 없는 설명 판입니다.");
      out.explanationEditions = { [uuid(subjectId, "과목 ID")]: version };
    } else if (k === "voice") {
      if (v !== "ttak" && v !== "dajeong" && v !== "yaya") throw new HttpError(400, "voice는 ttak·dajeong·yaya 중 하나여야 합니다.");
      out.voice = v;
    } else if (k === "showNotes" || k === "showSources") {
      if (typeof v !== "boolean") throw new HttpError(400, `${k}는 true/false여야 합니다.`);
      out[k] = v;
    } else if (k === "theme") {
      // 테마 (⚙️ 맨 위) — 아는 이름만
      if (typeof v !== "string" || !(THEMES as readonly string[]).includes(v)) throw new HttpError(400, `theme는 ${THEMES.join("·")} 중 하나여야 합니다.`);
      out.theme = v as UserPrefs["theme"];
    } else if (k === "workbook") {
      out.workbook = workbookPrefs(v);
    } else throw new HttpError(400, `모르는 설정입니다: ${k}`);
  }
  return out;
}
export async function updateProfile(id: string, body: unknown) {
  const input = objectBody(body);
  const update: { name?: string; avatar?: string; nickname?: string; prefs?: UserPrefs } = {};
  if (input.name !== undefined)
    update.name = textField(input.name, "name", true, 80);
  if (input.avatar !== undefined)
    update.avatar = textField(input.avatar, "avatar");
  if (input.nickname !== undefined) {
    const nick = String(input.nickname ?? "").trim();
    if (nick.length < 2 || nick.length > 16) throw new HttpError(400, "닉네임은 2~16자로 정해 주세요.");
    update.nickname = nick;
  }
  if (input.prefs !== undefined) {
    const patch = prefsField(input.prefs);
    // 두 기기가 서로 다른 과목을 선택하거나 동시에 다른 설정을 저장해도 앞선 선택을 보존한다.
    for (let attempt = 0; attempt < 4; attempt++) {
      const cur = await getSupabase().from("profiles").select("prefs, updated_at").eq("id", id).single();
      if (cur.error) throwDatabaseError(cur.error);
      const row = cur.data as Pick<ProfileRow, "prefs" | "updated_at">;
      update.prefs = { ...row.prefs, ...patch };
      if (patch.explanationEditions) {
        update.prefs.explanationEditions = { ...row.prefs?.explanationEditions, ...patch.explanationEditions };
        if (Object.keys(update.prefs.explanationEditions).length > 200) throw new HttpError(400, "과목은 200개까지 선택할 수 있어요.");
      }
      const saved = await getSupabase().from("profiles").update(update).eq("id", id).eq("updated_at", row.updated_at).select("*").maybeSingle();
      if (saved.error) throwDatabaseError(saved.error);
      if (saved.data) return profileResponse(saved.data as ProfileRow);
    }
    throw new HttpError(409, "다른 기기에서 설정을 바꾸고 있어요. 다시 시도해 주세요.");
  }
  if (!Object.keys(update).length)
    throw new HttpError(400, "수정할 이름·닉네임·아바타·설정을 입력하세요.");
  const { data, error } = await getSupabase()
    .from("profiles")
    .update(update)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throwDatabaseError(error);
  return profileResponse(data as ProfileRow);
}
export async function changeUserType(id: string, value: unknown) {
  const { userType } = objectBody(value);
  if (userType !== "user" && userType !== "admin")
    throw new HttpError(400, "userType은 user 또는 admin이어야 합니다.");
  const { data, error } = await getSupabase().rpc("set_wingwing_user_type", {
    p_user_id: uuid(id, "사용자 ID"),
    p_user_type: userType,
  });
  if (error) throwDatabaseError(error);
  return profileResponse((data as ProfileRow[])[0]!);
}
export async function deactivateAccount(id: string) {
  const { error } = await getSupabase().rpc("deactivate_wingwing_account", {
    p_user_id: id,
  });
  if (error) throwDatabaseError(error);
}

// ── 미리 승인 명단 (access_invites)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function listInvites() {
  const { data, error } = await getSupabase().from("access_invites").select("email, note, created_at").order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return ((data ?? []) as { email: string; note: string; created_at: string }[]).map((r) => ({ email: r.email, note: r.note, createdAt: r.created_at }));
}
/** 이메일 여러 개를 명단에 넣는다 (명단 이름 = 처음 들어올 때 닉네임). 만들기 권한은 2026-12-08부터 누구나라 따로 만들지 않는다 */
export async function addInvites(body: unknown, adminId: string) {
  const raw = objectBody(body).emails;
  if (!Array.isArray(raw) || !raw.length || raw.length > 200) throw new HttpError(400, "이메일을 1~200개 넣어 주세요.");
  // 한 줄이 "이메일 이름"이면 이름은 note에 — 그 사람이 처음 들어올 때 닉네임이 된다
  const pairs = raw.map((e) => String(e).trim().split(/\s+/)).map(([email, ...name]) => ({ email: (email ?? "").toLowerCase(), note: name.join(" ").slice(0, 40) }));
  const emails = [...new Set(pairs.map((x) => x.email))];
  const noteOf = new Map(pairs.filter((x) => x.note).map((x) => [x.email, x.note]));
  const bad = emails.filter((e) => !EMAIL.test(e));
  if (bad.length) throw new HttpError(400, `이메일 형식이 아니에요: ${bad.join(", ")}`);
  const db = getSupabase();
  const up = await db.from("access_invites").upsert(emails.map((email) => ({ email, invited_by: adminId, ...(noteOf.has(email) ? { note: noteOf.get(email) } : {}) })), { onConflict: "email" });
  if (up.error) throwDatabaseError(up.error);
  return listInvites();
}
/** 명단에서만 뺀다 */
export async function removeInvite(email: string) {
  const { error } = await getSupabase().from("access_invites").delete().eq("email", String(email).trim().toLowerCase());
  if (error) throwDatabaseError(error);
}
