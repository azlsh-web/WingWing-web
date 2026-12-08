/**
 * 접속 상태와 "이 사람으로 보기"(관리자).
 * - 접속: 화면이 1분마다·보는 곳이 바뀔 때 알린다 → profiles.last_seen_at·last_where. 관리 화면이 "지금 접속 중 / N분 전"으로 보여 준다.
 * - 이 사람으로 보기: 관리자가 자기 과목에서 그 사람의 스냅숏(풀이·별표·그 사람이 만든 문제)과 펜·포스트잇을 읽기만 한다.
 *   친구 화면에는 "나와 관리자만 보여요"라고 알린다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import { allRows } from "../utils/allRows";
import HttpError from "../utils/httpError";
import { objectBody, uuid } from "../utils/input";
import { requireOwn } from "./access.service";
import { withAuthors } from "./subjects.service";

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);

export async function touch(body: unknown, user: AppUser) {
  const w = objectBody(body ?? {}).where;
  const where = w && typeof w === "object" ? (() => {
    const o = w as Record<string, unknown>;
    const out = { subjectId: clip(o.subjectId, 40), subjectName: clip(o.subjectName, 80), nodeLabel: clip(o.nodeLabel, 120), view: clip(o.view, 20) };
    return Object.values(out).some(Boolean) ? out : null;
  })() : null;
  const { error } = await getSupabase().from("profiles").update({ last_seen_at: new Date().toISOString(), last_where: where }).eq("id", user.id);
  if (error) throwDatabaseError(error);
}

async function target(userId: string) {
  const { data, error } = await getSupabase().from("profiles").select("id").eq("id", uuid(userId, "사용자 ID")).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "User not found");
  return String((data as Row).id);
}

/** 관리자: 그 사람이 내 과목을 볼 때의 스냅숏 (그 사람의 풀이·별표·만든 문제, 주인 전용 칸은 비움) */
export async function snapshotAs(userId: string, subjectId: string, admin: AppUser) {
  const subject = await requireOwn(admin, uuid(subjectId, "과목 ID"));
  const who = await target(userId);
  const { data, error } = await getSupabase().rpc("run_as_user", { p_user_id: who, p_fn: "get_snapshot", p_args: { p_subject_id: subject.id } });
  if (error) throwDatabaseError(error);
  const snap = data as Row | null;
  if (!snap) throw new HttpError(404, "Subject not found");
  if (who !== admin.id) snap.lectures = [];
  return withAuthors(snap);
}

/** 관리자: 그 사람의 펜 표시·포스트잇·내 화면 글 (내 과목만) */
export async function recordsAs(kind: "marks" | "notes" | "edits", userId: string, subjectId: string, admin: AppUser) {
  const subject = await requireOwn(admin, uuid(subjectId, "과목 ID"));
  const who = await target(userId);
  const table = kind === "marks" ? "text_marks" : kind === "edits" ? "user_text_edits" : "user_notes";
  return allRows((from, to) => getSupabase().from(table).select("*").eq("user_id", who).eq("subject_id", subject.id).order("id").range(from, to));
}
