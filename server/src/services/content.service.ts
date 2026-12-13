/**
 * 과목 주인의 콘텐츠 쓰기 — 과목·시험·달력·목차·블록·문제·수업 기록·🪄 반영 · 공개 신청. 아주대 계정이면 누구나 자기 과목의 주인(2026-12-08).
 * 순서는 늘 같다: requireApproved(라우트) → "내 과목인가"(access.service) → DB. 주인·과목 칸은 서버가 채운다.
 * 여러 행을 한 번에 바꾸는 일은 원래 DB 함수를 "그 관리자로"(run_as_user) 부른다 — 함수 안의 auth.uid()·주인 확인이 그대로 걸린다.
 */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import { allRows } from "../utils/allRows";
import HttpError from "../utils/httpError";
import { removeFolder } from "../utils/storageFolder";
import { subjectStorage, subjectUsage } from "../utils/storageQuota";
import { isAjou } from "../middleware/auth.middleware";
import { columns, intField, objectBody, oneOf, rawText, stringList, textField, uuid, uuidList } from "../utils/input";
import { planOf } from "./billing.service";
import { clearSubjectAccess, loadSubject, requireEdit, requireOwn, requireEditRow, type SubjectAccess } from "./access.service";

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
/** 한 사람이 가질 수 있는 과목 수는 요금제를 따른다 (관리자는 없음) — 무료 1 · 플러스 2 · 프로 8 (config/plans.ts).
 *  "한 사람 1과목, 더 만드는 건 나중에 유료 구독으로"(사용자 2026-12-08)의 그 구독이다. 무료 저장 공간이 전체 1GB라 과목 수 = 비용이다 */
/** 이름 칸: 공백 아닌 글자가 있어야 한다 — DB의 CHECK(…_not_blank)와 같은 규칙을 먼저 봐서 무엇이 틀렸는지 알려 준다 */
function requireName(value: unknown, what: string) {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `${what}을 적어 주세요.`);
}
export async function createSubject(body: unknown, user: AppUser) {
  const { exams, ...rest } = columns(body);
  requireName(rest.name, "과목 이름");
  const examRows = Array.isArray(exams) ? exams.map((e) => columns(e)) : [];
  for (const e of examRows) requireName(e.name, "시험 이름");
  const db = getSupabase();
  if (user.userType !== "admin") {
    const owned = await db.from("subjects").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
    if (owned.error) throwDatabaseError(owned.error);
    // 이용권이 끝나 이미 한도보다 많이 갖고 있어도 지우지 않는다 — 새로 만드는 것만 막는다
    const plan = await planOf(user.id);
    if ((owned.count ?? 0) >= plan.subjects)
      throw new HttpError(409, `${plan.name} 요금제는 과목을 ${plan.subjects}개까지 만들 수 있어요. 더 만들려면 요금제를 올려 주세요.`);
  }
  // 새 과목은 처음엔 나만 본다 — 공개는 신청 → 승인 (본문의 published는 받지 않는다)
  // 과목과 시험은 DB 함수 하나(= 트랜잭션 하나)로 넣는다: 시험에서 실패하면 과목도 남지 않는다.
  // 따로 넣던 때는 시험 없는 과목만 남았고, 한 사람 1과목 제한 때문에 다시 만들지도 못했다 (20261211120000_atomic_saves.sql)
  const { data, error } = await db.rpc("create_subject_with_exams", { p_subject: { ...rest, published: false, owner_id: user.id }, p_exams: examRows });
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Subject not found");
  return data as Row;
}
/** 🛠 개발자: 모든 과목과 주인 (비공개 포함) — 누가 어떤 과목을 갖고 있는지 보기. 내용은 주지 않는다 */
export async function listAllSubjects() {
  const db = getSupabase();
  const { data, error } = await db.from("subjects").select("id, name, owner_id, published, publish_locked, publish_requested_at, storage_limit_mb, created_at").order("created_at");
  if (error) throwDatabaseError(error);
  const quizzes = await allRows((from, to) => db.from("quizzes").select("subject_id").eq("retired", false).order("id").range(from, to));
  const count = new Map<string, number>();
  for (const q of quizzes) count.set(String(q.subject_id), (count.get(String(q.subject_id)) ?? 0) + 1);
  const rows = (data ?? []) as Row[];
  const used = await subjectUsage(rows.map((s) => String(s.id)));
  // 과목마다 마지막 검토 (누가 · 언제 · 무엇을) — 최신부터 읽어 처음 만난 줄만 남긴다
  const reviews = await db.from("subject_publish_reviews").select("subject_id, decision, reviewer_id, created_at").order("created_at", { ascending: false }).limit(1000);
  if (reviews.error) throwDatabaseError(reviews.error);
  const last = new Map<string, Row>();
  for (const r of (reviews.data ?? []) as Row[]) if (!last.has(String(r.subject_id))) last.set(String(r.subject_id), r);
  return rows.map((s) => {
    const review = last.get(String(s.id));
    return {
      id: s.id, name: s.name, ownerId: s.owner_id, published: s.published === true, publishLocked: s.publish_locked === true, createdAt: s.created_at,
      publishRequestedAt: s.published === true ? null : (s.publish_requested_at ?? null),
      quizCount: count.get(String(s.id)) ?? 0, usedBytes: used.get(String(s.id)) ?? 0, storageLimitMb: Number(s.storage_limit_mb ?? 250),
      lastReview: review ? { decision: review.decision, reviewerId: review.reviewer_id ?? null, at: review.created_at } : null,
    };
  });
}
/** 과목 저장 공간 — 주인(🪄 ① 위 막대)과 관리자만 */
export async function getSubjectStorage(id: string, user: AppUser) {
  const subjectId = uuid(id, "과목 ID");
  const subject = user.userType === "admin" ? await loadSubject(subjectId) : await requireEdit(user, subjectId);
  if (!subject) throw new HttpError(404, "Subject not found");
  return subjectStorage(subject);
}
/** 🛠 관리자: 과목 용량 한도 바꾸기 (기본 250MB, 50~2000MB). 본문의 다른 칸은 받지 않는다 */
export async function setStorageLimit(id: string, body: unknown) {
  const subjectId = uuid(id, "과목 ID");
  const input = objectBody(body);
  if (Object.keys(input).some((k) => k !== "storage_limit_mb")) throw new HttpError(400, "용량 한도(storage_limit_mb)만 바꿀 수 있어요.");
  const limit = intField(input.storage_limit_mb, "storage_limit_mb", 50, 2000);
  const { data, error } = await getSupabase().from("subjects").update({ storage_limit_mb: limit }).eq("id", subjectId).select("id, storage_limit_mb");
  if (error) throwDatabaseError(error);
  return first(data, "Subject");
}
export async function updateSubject(id: string, body: unknown, user: AppUser) {
  const subjectId = uuid(id, "과목 ID");
  const found = await loadSubject(subjectId);
  // 관리자는 남의 과목(친구 과목)의 공개만 내리거나(잠금) 잠금을 푼다 — 내용·정보는 못 고친다
  if (found && found.owner_id !== user.id && user.userType === "admin") return moderateSubject(found, body, user);
  const subject = await requireOwn(user, subjectId);
  const patch = columns(body);
  if (patch.name !== undefined) requireName(patch.name, "과목 이름");
  // 공개는 신청 → 관리자 승인 (requestPublish). 주인은 내리기만 — 내리면 신청도 비운다
  if (patch.published === true) throw new HttpError(403, "공개는 공개 신청 → 관리자 승인으로 돼요.");
  if (patch.published === false) patch.publish_requested_at = null;
  const { data, error } = await getSupabase().from("subjects").update(patch).eq("id", subject.id).select("*");
  clearSubjectAccess(subject.id); // 공개·잠금이 바뀌었을 수 있다 → 읽기 권한을 바로 다시 본다
  if (error) throwDatabaseError(error);
  return first(data, "Subject");
}
/**
 * 🛠 관리자: 과목 주인 바꾸기 (2026-12-07). 주인은 과목마다 한 명 — 받은 사람이 🪄 반영·공개·펜·수업 기록을 맡는다.
 * 새 주인은 만들기 권한이 있는 활성 계정만(관리자, 또는 아주대 — 2026-12-08부터 누구나) — 받고도 못 고치는 과목이 생기지 않게.
 * 풀이·펜·포스트잇은 사람마다 따로라 그대로 남는다. 본문의 다른 칸은 받지 않는다.
 */
export async function setSubjectOwner(id: string, body: unknown) {
  const subjectId = uuid(id, "과목 ID");
  const input = objectBody(body);
  if (Object.keys(input).some((k) => k !== "owner_id")) throw new HttpError(400, "주인(owner_id)만 바꿀 수 있어요.");
  const ownerId = uuid(input.owner_id, "주인 ID");
  if (!(await loadSubject(subjectId))) throw new HttpError(404, "Subject not found");
  const db = getSupabase();
  const found = await db.from("profiles").select("id, email, user_type, is_active").eq("id", ownerId).maybeSingle();
  if (found.error) throwDatabaseError(found.error);
  const profile = found.data as { email: string | null; user_type: string; is_active: boolean } | null;
  if (!profile?.is_active) throw new HttpError(400, "주인으로 고를 수 없는 계정이에요.");
  if (profile.user_type !== "admin" && !isAjou(profile.email)) throw new HttpError(400, "아주대 계정만 주인이 될 수 있어요.");
  const { data, error } = await db.from("subjects").update({ owner_id: ownerId }).eq("id", subjectId).select("id, owner_id");
  clearSubjectAccess(subjectId); // 읽기·고치기 권한이 바로 새 주인 기준이 되게
  if (error) throwDatabaseError(error);
  return first(data, "Subject");
}
/**
 * 검토 한 번 = 과목 상태 바꾸기 + 검토 기록 한 줄(누가 · 언제 · 무엇을)을 DB 함수 하나로 (20261211100000_publish_review_log.sql).
 * 예전엔 칸만 비워서 누가 승인 · 거절 · 내렸는지 남지 않았다. 검토자는 서버가 확인한 사람(req.auth.id) — 본문에서 받지 않는다.
 */
type ReviewDecision = "approved" | "rejected" | "taken_down" | "unlocked";
async function recordReview(subjectId: string, reviewer: AppUser, decision: ReviewDecision): Promise<Row> {
  const { data, error } = await getSupabase().rpc("review_publish", { p_subject_id: subjectId, p_reviewer_id: reviewer.id, p_decision: decision });
  clearSubjectAccess(subjectId); // 공개·잠금이 바뀌었을 수 있다 → 읽기 권한을 바로 다시 본다
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Subject not found");
  return data as Row;
}
/** 관리자 → 남의 과목: {published: false} = 내리고 잠금(신청도 비움), {publish_locked: false} = 잠금만 풀기(공개는 주인이 다시 신청) */
async function moderateSubject(subject: SubjectAccess, body: unknown, reviewer: AppUser) {
  const input = objectBody(body);
  const keys = Object.keys(input);
  if (keys.length === 1 && input.published === false) return recordReview(subject.id, reviewer, "taken_down");
  if (keys.length === 1 && input.publish_locked === false) return recordReview(subject.id, reviewer, "unlocked");
  throw new HttpError(403, "남의 과목은 공개 내리기·잠금 풀기만 할 수 있어요.");
}
// ── 공개 신청 → 관리자 승인 (2026-12-08). 신청 중 = publish_requested_at 있음 + published false
/** 주인: 공개 신청. 관리자가 내린(잠긴) 과목은 못 한다. 관리자 본인 과목은 신청 = 바로 공개 */
export async function requestPublish(id: string, user: AppUser) {
  const subject = await requireOwn(user, uuid(id, "과목 ID"));
  if (subject.publish_locked) throw new HttpError(403, "관리자가 공개를 내린 과목이에요. 관리자에게 물어봐 주세요.");
  if (subject.published) return subject;
  const patch = user.userType === "admin" ? { published: true, publish_requested_at: null } : { publish_requested_at: new Date().toISOString() };
  const { data, error } = await getSupabase().from("subjects").update(patch).eq("id", subject.id).select("*");
  clearSubjectAccess(subject.id);
  if (error) throwDatabaseError(error);
  return first(data, "Subject");
}
/** 주인: 신청 취소 (공개된 과목을 내리는 건 updateSubject {published: false}) */
export async function cancelPublishRequest(id: string, user: AppUser) {
  const subject = await requireOwn(user, uuid(id, "과목 ID"));
  const { data, error } = await getSupabase().from("subjects").update({ publish_requested_at: null }).eq("id", subject.id).select("*");
  if (error) throwDatabaseError(error);
  return first(data, "Subject");
}
/** 🛠 관리자: 기다리는 공개 신청 — 오래된 것부터. 주인은 닉네임 · 이름(관리자 화면이라 이름까지) */
export async function listPublishRequests() {
  const db = getSupabase();
  const { data, error } = await db.from("subjects").select("id, name, code, professor, owner_id, publish_requested_at")
    .not("publish_requested_at", "is", null).eq("published", false).eq("publish_locked", false)
    .order("publish_requested_at", { ascending: true }).limit(200);
  if (error) throwDatabaseError(error);
  const rows = (data ?? []) as Row[];
  const ownerIds = [...new Set(rows.map((r) => String(r.owner_id)))];
  const owners = new Map<string, { name: string | null; nickname: string | null }>();
  if (ownerIds.length) {
    const ps = await db.from("profiles").select("id, name, nickname").in("id", ownerIds);
    if (ps.error) throwDatabaseError(ps.error);
    for (const p of (ps.data ?? []) as { id: string; name: string | null; nickname: string | null }[]) owners.set(p.id, p);
  }
  return rows.map((r) => {
    const o = owners.get(String(r.owner_id));
    return { id: r.id, name: r.name, code: r.code ?? null, professor: r.professor ?? null, ownerId: r.owner_id, ownerName: o?.name ?? null, ownerNickname: o?.nickname ?? null, requestedAt: r.publish_requested_at };
  });
}
/** 🛠 관리자: 승인(공개) · 거절(신청만 비움 — 주인은 다시 신청할 수 있다). 기다리는 신청이 아니면 409. 누가 · 언제 했는지 기록이 남는다 */
export async function reviewPublish(id: string, decision: "approve" | "reject", reviewer: AppUser) {
  return recordReview(uuid(id, "과목 ID"), reviewer, decision === "approve" ? "approved" : "rejected");
}

export async function deleteSubject(id: string, user: AppUser) {
  const subject = await requireOwn(user, uuid(id, "과목 ID"));
  const { error } = await getSupabase().from("subjects").delete().eq("id", subject.id);
  clearSubjectAccess(subject.id);
  if (error) throwDatabaseError(error);
  await removeFolder(subject.id); // 그림·자료 원본·포스트잇 그림 모두 <과목id>/ 아래에 있다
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
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const row = columns(input);
  // 시험 이름: 새로 만들 때는 꼭, 고칠 때는 보냈으면 — 빈 글자는 받지 않는다
  if (kind === "exams" && (input.id === undefined || row.name !== undefined)) requireName(row.name, "시험 이름");
  const db = getSupabase();
  if (input.id !== undefined) {
    const id = uuid(input.id, "ID");
    if ((await requireEditRow(user, table, id)) !== subject.id) throw new HttpError(400, "다른 과목의 항목입니다.");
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
  await requireEditRow(user, table, rowId);
  const { error } = await getSupabase().from(table).delete().eq("id", rowId);
  if (error) throwDatabaseError(error);
}

// ── 목차
export async function renameNode(id: string, body: unknown, user: AppUser) {
  const nodeId = uuid(id, "목차 ID");
  await requireEditRow(user, "nodes", nodeId);
  const label = textField(objectBody(body).label, "label", true, 300);
  const { error } = await getSupabase().from("nodes").update({ label }).eq("id", nodeId);
  if (error) throwDatabaseError(error);
}
/** 순서 키: fractional-indexing의 정수 키(a0…az, b00…)라 브라우저의 positionBetween이 그대로 이어 쓸 수 있다 */
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export function orderKey(i: number): string {
  if (i < 62) return `a${DIGITS[i]}`;
  if (i < 62 * 62) return `b${DIGITS[Math.floor(i / 62)]}${DIGITS[i % 62]}`;
  throw new HttpError(400, "한 단계에 목차가 너무 많습니다.");
}
/**
 * 목차 순서 바꾸기: 같은 부모 아래 형제들의 새 순서를 통째로 받는다(홈의 과목 순서와 같은 방식).
 * 형제 목록이 하나라도 다르면(다른 창에서 바뀜·남의 노드) 400 — 일부만 받아 섞이지 않게.
 */
export async function reorderNodes(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const parentId = input.parent_id == null ? null : uuid(input.parent_id, "부모 ID");
  const ids = uuidList(input.ids, "ids", 500);
  const db = getSupabase();
  let query = db.from("nodes").select("id").eq("subject_id", subject.id);
  query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
  const { data, error } = await query;
  if (error) throwDatabaseError(error);
  const siblings = new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
  if (ids.length !== siblings.size || new Set(ids).size !== ids.length || ids.some((id) => !siblings.has(id)))
    throw new HttpError(400, "목차가 그사이 바뀌었어요. 새로 고친 뒤 다시 옮겨 주세요.");
  for (const [i, id] of ids.entries()) {
    const { error: e } = await db.from("nodes").update({ position: orderKey(i) }).eq("id", id).eq("subject_id", subject.id);
    if (e) throwDatabaseError(e);
  }
}
/** 아래 노드·블록까지. 기록이 달린 문제는 지우지 않고 retired (delete_node) */
export async function deleteNode(id: string, user: AppUser) {
  const nodeId = uuid(id, "목차 ID");
  await requireEditRow(user, "nodes", nodeId);
  await runAs(user, "delete_node", { p_node_id: nodeId });
}

// ── 블록: 직접 고치기·되돌리기(리비전), 버전 기록, 포스트잇, 지우기
export async function listRevisions(blockId: string, user: AppUser) {
  const id = uuid(blockId, "블록 ID");
  await requireEditRow(user, "content_blocks", id);
  const { data, error } = await getSupabase().from("block_revisions").select("*").eq("block_id", id).order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
export async function saveRevision(blockId: string, body: unknown, user: AppUser) {
  const id = uuid(blockId, "블록 ID");
  await requireEditRow(user, "content_blocks", id);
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
  await requireEditRow(user, "nodes", id);
  const input = objectBody(body);
  return runAs(user, "create_postit", {
    p_node_id: id,
    p_markdown: rawText(input.markdown, "markdown", 200_000),
    p_media_keys: stringList(input.media_keys, "media_keys"),
  });
}
export async function deleteBlock(blockId: string, user: AppUser) {
  const id = uuid(blockId, "블록 ID");
  await requireEditRow(user, "content_blocks", id);
  const { error } = await getSupabase().from("content_blocks").delete().eq("id", id);
  if (error) throwDatabaseError(error);
}

// ── 문제: 지우는 대신 retired (기록이 달린 문제는 지우지 않는다)
export async function retireQuiz(quizId: string, user: AppUser) {
  const id = uuid(quizId, "문제 ID");
  await requireEditRow(user, "quizzes", id);
  const { error } = await getSupabase().from("quizzes").update({ retired: true }).eq("id", id);
  if (error) throwDatabaseError(error);
}

// ── 🪄 반영 · 되돌리기 · 기록
/** ApplyPlan 모양은 src/core(planApply)와 apply_plan DB 함수가 정한다. 서버는 과목 주인만 확인하고 그대로 넘긴다 */
export async function applyPlan(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const p = objectBody(objectBody(body).p);
  const job = objectBody(p.job);
  if (job.subject_id !== subject.id) throw new HttpError(400, "다른 과목의 반영 계획입니다.");
  return runAs(user, "apply_plan", { p });
}
/**
 * 다시 반영 미리보기: 빼려는 블록·단원 중 누군가의 펜·포스트잇·내 화면 글이 달려 남을 것 (id만 — 누구 것인지·글은 주지 않는다).
 * 내 과목만. DB 함수 kept_on_reapply는 service_role만 부를 수 있다.
 */
export async function keptOnReapply(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const b = objectBody(body);
  const blockIds = uuidList(b.blockIds ?? [], "blockIds", 5000);
  const nodeIds = uuidList(b.nodeIds ?? [], "nodeIds", 2000);
  if (!blockIds.length && !nodeIds.length) return { blocks: [], nodes: [] };
  const { data, error } = await getSupabase().rpc("kept_on_reapply", { p_subject_id: subject.id, p_block_ids: blockIds, p_node_ids: nodeIds });
  if (error) throwDatabaseError(error);
  return data as { blocks: string[]; nodes: string[] };
}
export async function undoApplyJob(jobId: string, user: AppUser) {
  const id = uuid(jobId, "반영 ID");
  await requireEditRow(user, "ai_apply_jobs", id);
  const paths = ((await runAs(user, "undo_apply_job", { p_job_id: id })) as string[] | null) ?? [];
  await removeFiles(paths); // 그 반영이 만든 그림 파일. 빈 그림 자리는 파일이 없다
}
export async function listApplyJobs(subjectId: string, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("ai_apply_jobs").select("*").eq("subject_id", subject.id).order("applied_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
