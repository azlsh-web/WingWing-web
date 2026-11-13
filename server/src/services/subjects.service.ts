/** 과목 열람 (승인된 사람) */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { objectBody, textField, uuid } from "../utils/input";
import { requireRead } from "./access.service";

const URL_TTL = 60 * 60; // 서명 URL 유효 시간(초)
/** 주인이 아닌 사람에게는 비우는 칸: 수업 기록(전사본)은 주인 것 */
const OWNER_ONLY_KEYS = ["lectures"];

/** 스냅숏의 문제를 만든 사람들의 닉네임 (실명은 보내지 않는다) — 문제마다 "✍️ 닉네임" */
export async function withAuthors(snapshot: Row): Promise<Row> {
  const ids = [...new Set(((snapshot.quizzes ?? []) as Row[]).map((q) => q.author_id).filter((x): x is string => typeof x === "string"))];
  if (!ids.length) { snapshot.authors = []; return snapshot; }
  const { data, error } = await getSupabase().from("profiles").select("id, nickname").in("id", ids);
  if (error) throwDatabaseError(error);
  snapshot.authors = ((data ?? []) as { id: string; nickname: string | null }[]).map((p) => ({ id: p.id, nickname: p.nickname ?? "익명" }));
  return snapshot;
}

/** 관리자: 내 과목 전부 · 열람자: 공개한 과목 */
export async function listSubjects(user: AppUser) {
  let query = getSupabase().from("subjects").select("*");
  query = user.userType === "admin" ? query.eq("owner_id", user.id) : query.eq("published", true);
  const { data, error } = await query.order("sort_order", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}

/** get_snapshot을 "이 사람으로" 부른다 → 풀이·메모는 이 사람 것만 (DB 함수가 auth.uid()로 거른다) */
export async function getSnapshot(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().rpc("run_as_user", {
    p_user_id: user.id,
    p_fn: "get_snapshot",
    p_args: { p_subject_id: subject.id },
  });
  if (error) throwDatabaseError(error);
  const snapshot = data as Row | null;
  if (!snapshot) throw new HttpError(404, "Subject not found");
  if (subject.owner_id !== user.id) for (const key of OWNER_ONLY_KEYS) snapshot[key] = [];
  return withAuthors(snapshot);
}

/** 그림·원본 파일 받기 — 서버가 secret 키로 만든 서명 URL. 경로 첫 폴더 = 과목 */
export async function signedUrl(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const path = textField(input.path, "path", true, 500);
  const download = input.download === undefined ? undefined : textField(input.download, "download", false, 300);
  if (!path.startsWith(`${subject.id}/`) || path.includes(".."))
    throw new HttpError(403, "이 과목의 파일이 아닙니다.");
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrl(path, URL_TTL, download ? { download } : undefined);
  return error || !data ? "" : data.signedUrl;
}
