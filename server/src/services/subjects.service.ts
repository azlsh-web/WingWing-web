/** 과목 열람 (아주대 계정) */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { objectBody, stringList, textField, uuid } from "../utils/input";
import { signedOne, signPaths } from "../utils/signedUrls";
import { requireRead, type SubjectRole } from "./access.service";
import { noteFolder } from "./records.service";

/** 고치는 사람(주인 · 함께 만드는 사람)이 아니면 비우는 칸: 수업 기록(전사본)은 만드는 사람들 것 */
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

/** 내가 담은 과목 id (🔍 공개 과목 담기, 2026-12-08) */
async function shelfIds(userId: string): Promise<string[]> {
  const { data, error } = await getSupabase().from("subject_shelf").select("subject_id").eq("user_id", userId);
  if (error) throwDatabaseError(error);
  return ((data ?? []) as { subject_id: string }[]).map((r) => r.subject_id);
}

/** 홈 목록: 내 과목 전부(공개 여부와 상관없이) + 함께 만드는 과목 + 내 그룹에 든 과목 + 내가 담은 남의 과목 중 지금 공개된 것.
 * 공개 과목은 담아야 뜬다(2026-12-08). 함께 만드는 과목 · 그룹 과목은 담지 않아도 뜬다(2026-12-12 역할 층).
 * 행마다 my_role(owner · editor · group · public) — 화면이 ✎ · 🪄를 누구에게 보일지 정한다(권한 검사는 서버가 다시 한다) */
export async function listSubjects(user: AppUser) {
  const db = getSupabase();
  const none = Promise.resolve({ data: [] as Row[], error: null });
  const [shelved, edits, groups] = user.canView
    ? await Promise.all([
      shelfIds(user.id),
      db.from("subject_members").select("subject_id").eq("user_id", user.id),
      db.from("study_group_members").select("group_id").eq("user_id", user.id),
    ])
    : [[], { data: [], error: null }, { data: [], error: null }];
  for (const r of [edits, groups]) if (r.error) throwDatabaseError(r.error);
  const editIds = ((edits.data ?? []) as { subject_id: string }[]).map((r) => r.subject_id);
  const groupIds = ((groups.data ?? []) as { group_id: string }[]).map((r) => r.group_id);
  const [own, shared, grouped, added] = await Promise.all([
    db.from("subjects").select("*").eq("owner_id", user.id).order("sort_order", { ascending: true, nullsFirst: false }).order("created_at"),
    editIds.length ? db.from("subjects").select("*").in("id", editIds).neq("owner_id", user.id).order("created_at") : none,
    groupIds.length ? db.from("subjects").select("*").in("group_id", groupIds).neq("owner_id", user.id).order("created_at") : none,
    shelved.length
      ? db.from("subjects").select("*").in("id", shelved).eq("published", true).neq("owner_id", user.id).order("created_at")
      : none,
  ]);
  for (const r of [own, shared, grouped, added]) if (r.error) throwDatabaseError(r.error);
  // 한 과목이 여러 길로 오면 가장 높은 역할 하나만 (주인 → 함께 만드는 사람 → 그룹 → 공개)
  const rows: Row[] = [];
  const seen = new Set<string>();
  const take = (list: unknown[] | null, role: SubjectRole) => {
    for (const r of (list ?? []) as Row[]) {
      if (seen.has(String(r.id))) continue;
      seen.add(String(r.id));
      rows.push({ ...r, my_role: role });
    }
  };
  take(own.data, "owner");
  take(shared.data, "editor");
  take(grouped.data, "group");
  take(added.data, "public");
  // 내 과목을 앞에 (sort_order는 주인마다 따로 매긴다), 남의 과목은 그 뒤
  // 남의 과목에는 "만든 사람: 닉네임" (실명·이메일은 보내지 않는다)
  const others = [...new Set(rows.filter((r) => r.owner_id !== user.id).map((r) => String(r.owner_id)))];
  if (others.length) {
    const ps = await getSupabase().from("profiles").select("id, nickname").in("id", others);
    if (ps.error) throwDatabaseError(ps.error);
    const nick = new Map(((ps.data ?? []) as { id: string; nickname: string | null }[]).map((p) => [p.id, p.nickname ?? "익명"]));
    for (const r of rows) if (r.owner_id !== user.id) r.owner_name = nick.get(String(r.owner_id)) ?? "익명";
  }
  await markRejected(rows);
  return rows;
}

/**
 * 반려 알림(2026-12-13): 내 과목 중 지금 '나만 보기'(공개 · 신청 중 · 잠김이 아님)인데 마지막 공개 검토가 거절이면 그 시각을 publish_rejected_at으로.
 * 거절하면 신청 칸이 비워져 주인 화면에서 '처음부터 비공개'와 같아 보였다. 검토 기록 표(subject_publish_reviews)를 읽기만 한다 — 검토자는 보내지 않는다
 */
async function markRejected(rows: Row[]) {
  const quiet = rows.filter((r) => r.my_role === "owner" && r.published !== true && !r.publish_requested_at && r.publish_locked !== true);
  if (!quiet.length) return;
  const { data, error } = await getSupabase().from("subject_publish_reviews").select("subject_id, decision, created_at")
    .in("subject_id", quiet.map((r) => String(r.id))).order("created_at", { ascending: false }).range(0, 499);
  // 표가 아직 없으면(코드가 migration보다 먼저 배포됨) 알림만 없이 목록은 그대로
  if (error) { if (error.code === "PGRST205") return; throwDatabaseError(error); }
  const last = new Map<string, Row>();
  for (const r of (data ?? []) as Row[]) if (!last.has(String(r.subject_id))) last.set(String(r.subject_id), r);
  for (const r of quiet) {
    const review = last.get(String(r.id));
    if (review?.decision === "rejected") r.publish_rejected_at = review.created_at;
  }
}

/** 🔍 공개 과목 담기 판: 지금 공개된 남의 과목 전부(최근 만든 것부터 300개) + 내가 담았는지 + 만든 사람 닉네임. 찾기는 화면이 한다(많지 않다).
 * editing = 내가 함께 만드는 과목 — 담지 않아도 홈에 있으니 화면은 '담기' 대신 "함께 만드는 중"을 보인다 (2026-12-13) */
export async function listPublicSubjects(user: AppUser) {
  const db = getSupabase();
  const [subjects, shelved, edits] = await Promise.all([
    db.from("subjects").select("id, name, code, section, professor, owner_id, term_year, term_season, created_at")
      .eq("published", true).neq("owner_id", user.id).order("created_at", { ascending: false }).limit(300),
    shelfIds(user.id),
    db.from("subject_members").select("subject_id").eq("user_id", user.id),
  ]);
  if (subjects.error) throwDatabaseError(subjects.error);
  if (edits.error) throwDatabaseError(edits.error);
  const editing = new Set(((edits.data ?? []) as { subject_id: string }[]).map((r) => r.subject_id));
  const rows = (subjects.data ?? []) as (Row & { id: string; owner_id: string })[];
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const nick = new Map<string, string>();
  if (ownerIds.length) {
    const ps = await db.from("profiles").select("id, nickname").in("id", ownerIds);
    if (ps.error) throwDatabaseError(ps.error);
    for (const p of (ps.data ?? []) as { id: string; nickname: string | null }[]) nick.set(p.id, p.nickname ?? "익명");
  }
  const mine = new Set(shelved);
  return rows.map((r) => ({ ...r, owner_name: nick.get(r.owner_id) ?? "익명", added: mine.has(r.id), editing: editing.has(r.id) }));
}

/** 담기: 읽을 수 있는(공개된) 남의 과목만. 이미 담았으면 그대로 */
export async function addToShelf(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  if (subject.owner_id === user.id) return; // 내 과목은 늘 홈에 있다
  const { error } = await getSupabase().from("subject_shelf").upsert({ user_id: user.id, subject_id: subject.id }, { onConflict: "user_id,subject_id", ignoreDuplicates: true });
  if (error) throwDatabaseError(error);
}
/** 빼기: 내 행만 지운다 (과목이 내려졌어도 뺄 수 있게 읽기 권한은 보지 않는다) */
export async function removeFromShelf(subjectId: string, user: AppUser) {
  const { error } = await getSupabase().from("subject_shelf").delete().eq("user_id", user.id).eq("subject_id", uuid(subjectId, "과목 ID"));
  if (error) throwDatabaseError(error);
}

/**
 * 홈 카드 · 달력: 보이는 과목마다 과목 · 시험 · 수업 일정 · 수업 기록(내 과목만 — OWNER_ONLY_KEYS와 같은 규칙).
 * 과목 전체(get_snapshot, 과목마다 약 480kB)는 과목을 열 때만 받는다 (2026-12-01, 홈이 느렸다). 볼 수 있는 과목은 listSubjects와 같다
 */
export async function listCalendars(user: AppUser) {
  const subjects = await listSubjects(user);
  const ids = subjects.map((r) => String(r.id));
  if (!ids.length) return [];
  const mine = subjects.filter((r) => r.my_role === "owner" || r.my_role === "editor").map((r) => String(r.id));
  const db = getSupabase();
  const none = Promise.resolve({ data: [] as Row[], error: null });
  const [exams, events, lectures] = await Promise.all([
    db.from("exams").select("*").in("subject_id", ids).order("created_at").order("id"),
    db.from("class_events").select("*").in("subject_id", ids).order("date").order("created_at"),
    mine.length ? db.from("lecture_sessions").select("*").in("subject_id", mine).order("date").order("created_at") : none,
  ]);
  for (const r of [exams, events, lectures]) if (r.error) throwDatabaseError(r.error);
  const of = (rows: unknown[] | null, id: unknown) => ((rows ?? []) as Row[]).filter((x) => x.subject_id === id);
  return subjects.map((subject) => ({
    subject,
    exams: of(exams.data, subject.id),
    class_events: of(events.data, subject.id),
    // 전사본 · 수업 메모는 길다(두 과목 920kB). 홈은 "넣었는지"만 보므로 글은 빼고 표시만 남긴다 — 고치는 판은 스냅숏을 쓴다
    lectures: of(lectures.data, subject.id).map((l) => ({
      ...l,
      transcript_text: String(l.transcript_text ?? "").trim() ? "…" : "",
      live_scratchpad: "",
    })),
  }));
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
  if (subject.role !== "owner" && subject.role !== "editor") for (const key of OWNER_ONLY_KEYS) snapshot[key] = [];
  // 화면이 ✎ · 🪄를 누구에게 보일지 (권한 검사는 서버가 고칠 때마다 다시 한다)
  if (snapshot.subject && typeof snapshot.subject === "object") (snapshot.subject as Row).my_role = subject.role;
  return withAuthors(snapshot);
}

/** 그림·원본 파일 받기 — 서버가 secret 키로 만든 서명 URL. 경로 첫 폴더 = 과목 */
export async function signedUrl(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const path = textField(input.path, "path", true, 500);
  const download = input.download === undefined ? undefined : textField(input.download, "download", false, 300);
  const denied = pathDenied(subject, user, path);
  if (denied) throw new HttpError(403, denied);
  if (download) return signedOne(path, download);
  return (await signPaths([path])).get(path) ?? "";
}

/** 그림 여러 장의 서명 URL을 한 번에 (과목을 열 때 그림마다 요청하던 것을 하나로). 볼 수 없는 경로는 빠진다 */
export async function signedUrls(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const paths = stringList(objectBody(body).paths, "paths", 300).filter((p) => !pathDenied(subject, user, p));
  return Object.fromEntries(await signPaths(paths));
}

/** 이 과목 폴더의 파일이고, 포스트잇 그림이면 본인 것(또는 과목 주인)인지. 안 되면 이유 */
function pathDenied(subject: { id: string; owner_id: string }, user: AppUser, path: string): string | null {
  if (!path.startsWith(`${subject.id}/`) || path.includes("..")) return "이 과목의 파일이 아닙니다.";
  // 포스트잇 그림은 그 사람 것: 본인과 과목 관리자(👁 이 사람으로 보기)만
  if (path.startsWith(`${subject.id}/notes/`) && subject.owner_id !== user.id && !path.startsWith(noteFolder(subject.id, user.id)))
    return "다른 사람의 포스트잇 그림입니다.";
  return null;
}
