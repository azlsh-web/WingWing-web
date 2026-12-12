/**
 * 🪄 만들기 작업대 — 과목마다 하나(magic_workbench). 가공 데이터·쓰기로 한 결과 파일·맡긴 기록을 둔다.
 * 모양은 화면(src/features/subject/make/workbench.ts)이 정한다. 서버는 주인만 확인하고 JSON 객체 그대로 저장한다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { objectBody, uuid } from "../utils/input";
import { requireEdit } from "./access.service";

/** 한 과목 작업대 상한 — 결과 파일(장마다 수백 KB)·쪽 글을 넉넉히 담되 끝없이 커지지 않게 */
const MAX_BYTES = 20 * 1024 * 1024;

export async function getWorkbench(subjectId: string, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("magic_workbench").select("data, updated_at").eq("subject_id", subject.id).maybeSingle();
  // 표가 아직 없으면(마이그레이션 전) 빈 작업대로 — 화면이 500으로 막히지 않게
  if (error && error.code !== "PGRST205") throwDatabaseError(error);
  const row = data as { data: Row; updated_at: string } | null;
  return { data: row?.data ?? {}, updatedAt: row?.updated_at ?? null };
}

/** 통째로 바꾼다. base(마지막으로 읽은 updatedAt)가 다르면 409 — 다른 탭·기기에서 먼저 바꿨다 */
export async function saveWorkbench(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const data = objectBody(input.data);
  if (JSON.stringify(data).length > MAX_BYTES) throw new HttpError(413, "작업대가 너무 커요.");
  const db = getSupabase();
  const now = await db.from("magic_workbench").select("updated_at").eq("subject_id", subject.id).maybeSingle();
  if (now.error) throwDatabaseError(now.error);
  const current = (now.data as { updated_at: string } | null)?.updated_at ?? null;
  // 시각 글자 모양(Z / +00:00)이 달라도 같은 시각이면 같다
  const same = (a: unknown, b: string | null) => (a ?? null) === null ? b === null : b !== null && Date.parse(String(a)) === Date.parse(b);
  if (input.base !== undefined && !same(input.base, current))
    throw new HttpError(409, "다른 곳에서 먼저 바꿨어요. 새로 고친 뒤 다시 해 주세요.");
  const updatedAt = new Date().toISOString();
  const { error } = await db.from("magic_workbench").upsert({ subject_id: subject.id, data, updated_at: updatedAt }, { onConflict: "subject_id" });
  if (error) throwDatabaseError(error);
  return { updatedAt };
}
