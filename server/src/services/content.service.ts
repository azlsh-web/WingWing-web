/**
 * 관리자 콘텐츠 쓰기 — 과목·시험·달력·목차·블록·문제·수업 기록·🪄 반영.
 * 순서는 늘 같다: requireAdmin(라우트) → "내 과목인가"(access.service) → DB. 주인·과목 칸은 서버가 채운다.
 * 여러 행을 한 번에 바꾸는 일은 원래 DB 함수를 "그 관리자로"(run_as_user) 부른다 — 함수 안의 auth.uid()·주인 확인이 그대로 걸린다.
 */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { columns, objectBody, oneOf, rawText, stringList, textField, uuid, uuidList } from "../utils/input";
import { requireOwn, requireOwnRow } from "./access.service";

function first(rows: unknown, what: string): Row {
  const row = (rows as Row[] | null)?.[0];
  if (!row) throw new HttpError(404, `${what} not found`);
  return row;
}

/** DB 함수를 그 사용자로 (supabase/migrations/20261112020000_server_run_as.sql) */
export async function runAs(user: AppUser, fn: string, args: Row): Promise<unknown> {
  const { data, error } = await getSupabase().rpc("run_as_user", { p_user_id: user.id, p_fn: fn, p_args: args });
  if (error) throwDatabaseError(error);
  return data;
}

async function removeFiles(paths: string[]) {
  const files = paths.filter((p) => p && !p.startsWith("data:"));
  if (!files.length) return;
  const { error } = await getSupabase().storage.from(BUCKET).remove(files);
  if (error) console.error("[Storage] 파일 지우기 실패", error.message); // 행은 이미 지웠다 — 고아 파일은 남아도 된다
}

// ── 과목
export async function createSubject(body: unknown, user: AppUser) {
  const { exams, ...rest } = columns(body);
  const db = getSupabase();
  const { data, error } = await db.from("subjects").insert({ ...rest, owner_id: user.id }).select("*");
  if (error) throwDatabaseError(error);
  const subject = first(data, "Subject");
  const examRows = exams === undefined ? [] : Array.isArray(exams) ? exams : [];
  if (examRows.length) {
    const result = await db.from("exams").insert(examRows.map((e) => ({ ...columns(e), subject_id: subject.id })));
    if (result.error) throwDatabaseError(result.error);
  }
  return subject;
}
export async function updateSubject(id: string, body: unknown, user: AppUser) {
  const subject = await requireOwn(user, uuid(id, "과목 ID"));
  const { data, error } = await getSupabase().from("subjects").update(columns(body)).eq("id", subject.id).select("*");
  if (error) throwDatabaseError(error);
  return first(data, "Subject");
}
export async function deleteSubject(id: string, user: AppUser) {
  const subject = await requireOwn(user, uuid(id, "과목 ID"));
  const db = getSupabase();
  const assets = await db.from("assets").select("storage_path").eq("subject_id", subject.id);
  if (assets.error) throwDatabaseError(assets.error);
  const { error } = await db.from("subjects").delete().eq("id", subject.id);
  if (error) throwDatabaseError(error);
  await removeFiles(((assets.data ?? []) as Row[]).map((a) => String(a.storage_path ?? "")));
}
export async function reorderSubjects(body: unknown, user: AppUser) {
  const ids = uuidList(objectBody(body).ids, "ids", 200);
  for (const id of ids) await requireOwn(user, id);
  const db = getSupabase();
  for (const [i, id] of ids.entries()) {
    const { error } = await db.from("subjects").update({ sort_order: i }).eq("id", id);
    if (error) throwDatabaseError(error);
  }
}

// ── 시험 · 달력 · 수업 기록 — 과목에 달린 행 하나 (id가 있으면 고치기)
const CHILD_TABLES = { exams: "exams", "class-events": "class_events", lectures: "lecture_sessions" } as const;
export type ChildKind = keyof typeof CHILD_TABLES;

export async function saveChild(kind: ChildKind, subjectId: string, body: unknown, user: AppUser) {
  const table = CHILD_TABLES[kind];
  const subject = await requireOwn(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const row = columns(input);
  const db = getSupabase();
  if (input.id !== undefined) {
    const id = uuid(input.id, "ID");
    if ((await requireOwnRow(user, table, id)) !== subject.id) throw new HttpError(400, "다른 과목의 항목입니다.");
    const { data, error } = await db.from(table).update(row).eq("id", id).select("*");
    if (error) throwDatabaseError(error);
    return { created: false, row: first(data, table) };
  }
  const { data, error } = await db.from(table).insert({ ...row, subject_id: subject.id }).select("*");
  if (error) throwDatabaseError(error);
  return { created: true, row: first(data, table) };
}
export async function deleteChild(kind: ChildKind, id: string, user: AppUser) {
  const table = CHILD_TABLES[kind];
  const rowId = uuid(id, "ID");
  await requireOwnRow(user, table, rowId);
  const { error } = await getSupabase().from(table).delete().eq("id", rowId);
  if (error) throwDatabaseError(error);
}

// ── 목차
export async function renameNode(id: string, body: unknown, user: AppUser) {
  const nodeId = uuid(id, "목차 ID");
  await requireOwnRow(user, "nodes", nodeId);
  const label = textField(objectBody(body).label, "label", true, 300);
  const { error } = await getSupabase().from("nodes").update({ label }).eq("id", nodeId);
  if (error) throwDatabaseError(error);
}
/** 아래 노드·블록까지. 기록이 달린 문제는 지우지 않고 retired (delete_node) */
export async function deleteNode(id: string, user: AppUser) {
  const nodeId = uuid(id, "목차 ID");
  await requireOwnRow(user, "nodes", nodeId);
  await runAs(user, "delete_node", { p_node_id: nodeId });
}

// ── 블록: 직접 고치기·되돌리기(리비전), 버전 기록, 포스트잇, 지우기
export async function listRevisions(blockId: string, user: AppUser) {
  const id = uuid(blockId, "블록 ID");
  await requireOwnRow(user, "content_blocks", id);
  const { data, error } = await getSupabase().from("block_revisions").select("*").eq("block_id", id).order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
export async function saveRevision(blockId: string, body: unknown, user: AppUser) {
  const id = uuid(blockId, "블록 ID");
  await requireOwnRow(user, "content_blocks", id);
  const input = objectBody(body);
  return runAs(user, "save_revision", {
    p_block_id: id,
    p_markdown: rawText(input.markdown, "markdown", 200_000),
    p_media_keys: stringList(input.media_keys, "media_keys"),
    p_source: oneOf(input.source, "source", ["user-edit", "restore"] as const),
    p_base_revision_id: uuid(input.base_revision_id, "기준 버전 ID"),
  });
}
export async function createPostit(nodeId: string, body: unknown, user: AppUser) {
  const id = uuid(nodeId, "목차 ID");
  await requireOwnRow(user, "nodes", id);
  const input = objectBody(body);
  return runAs(user, "create_postit", {
    p_node_id: id,
    p_markdown: rawText(input.markdown, "markdown", 200_000),
    p_media_keys: stringList(input.media_keys, "media_keys"),
  });
}
export async function deleteBlock(blockId: string, user: AppUser) {
  const id = uuid(blockId, "블록 ID");
  await requireOwnRow(user, "content_blocks", id);
  const { error } = await getSupabase().from("content_blocks").delete().eq("id", id);
  if (error) throwDatabaseError(error);
}

// ── 문제: 지우는 대신 retired (기록이 달린 문제는 지우지 않는다)
export async function retireQuiz(quizId: string, user: AppUser) {
  const id = uuid(quizId, "문제 ID");
  await requireOwnRow(user, "quizzes", id);
  const { error } = await getSupabase().from("quizzes").update({ retired: true }).eq("id", id);
  if (error) throwDatabaseError(error);
}

// ── 🪄 반영 · 되돌리기 · 기록
/** ApplyPlan 모양은 src/core(planApply)와 apply_plan DB 함수가 정한다. 서버는 과목 주인만 확인하고 그대로 넘긴다 */
export async function applyPlan(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireOwn(user, uuid(subjectId, "과목 ID"));
  const p = objectBody(objectBody(body).p);
  const job = objectBody(p.job);
  if (job.subject_id !== subject.id) throw new HttpError(400, "다른 과목의 반영 계획입니다.");
  return runAs(user, "apply_plan", { p });
}
export async function undoApplyJob(jobId: string, user: AppUser) {
  const id = uuid(jobId, "반영 ID");
  await requireOwnRow(user, "ai_apply_jobs", id);
  const paths = ((await runAs(user, "undo_apply_job", { p_job_id: id })) as string[] | null) ?? [];
  await removeFiles(paths); // 그 반영이 만든 그림 파일. 빈 그림 자리는 파일이 없다
}
export async function listApplyJobs(subjectId: string, user: AppUser) {
  const subject = await requireOwn(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("ai_apply_jobs").select("*").eq("subject_id", subject.id).order("applied_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
