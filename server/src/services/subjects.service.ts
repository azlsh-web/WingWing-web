/** 과목 열람 (아주대 계정) */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import { allRows } from "../utils/allRows";
import HttpError from "../utils/httpError";
import { objectBody, stringList, textField, uuid } from "../utils/input";
import { createSnapshotCache } from "../utils/snapshotCache";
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

/** 홈 목록: 내 과목 전부(공개 여부와 상관없이) + 함께 만드는 과목 + 내 그룹에 든 과목 + 지금 공개된 남의 과목 전부.
 * 공개 과목은 아주대 계정 홈에 저절로 뜬다(2026-12-13, 사용자: 담기 없이 바로 보기 — 12-08의 '담아야 뜬다'를 바꿈. 담기 표는 남겨 둔다).
 * 함께 만드는 과목 · 그룹 과목도 그대로 뜬다(2026-12-12 역할 층) — 비공개 과목을 몇 사람에게만 보이는 길은 그룹.
 * 행마다 my_role(owner · editor · group · public) — 화면이 ✎ · 🪄를 누구에게 보일지 정한다(권한 검사는 서버가 다시 한다) */
export async function listSubjects(user: AppUser) {
  const db = getSupabase();
  const none = Promise.resolve({ data: [] as Row[], error: null });
  const [edits, groups] = user.canView
    ? await Promise.all([
      db.from("subject_members").select("subject_id").eq("user_id", user.id),
      db.from("study_group_members").select("group_id").eq("user_id", user.id),
    ])
    : [{ data: [], error: null }, { data: [], error: null }];
  for (const r of [edits, groups]) if (r.error) throwDatabaseError(r.error);
  const editIds = ((edits.data ?? []) as { subject_id: string }[]).map((r) => r.subject_id);
  const groupIds = ((groups.data ?? []) as { group_id: string }[]).map((r) => r.group_id);
  const [own, shared, grouped, added] = await Promise.all([
    db.from("subjects").select("*").eq("owner_id", user.id).order("sort_order", { ascending: true, nullsFirst: false }).order("created_at"),
    editIds.length ? db.from("subjects").select("*").in("id", editIds).neq("owner_id", user.id).order("created_at") : none,
    groupIds.length ? db.from("subjects").select("*").in("group_id", groupIds).neq("owner_id", user.id).order("created_at") : none,
    user.canView
      ? db.from("subjects").select("*").eq("published", true).neq("owner_id", user.id).order("created_at").limit(300)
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
  return rows;
}

/** 🔍 공개 과목 담기 판: 지금 공개된 남의 과목 전부(최근 만든 것부터 300개) + 내가 담았는지 + 만든 사람 닉네임. 찾기는 화면이 한다(많지 않다) */
export async function listPublicSubjects(user: AppUser) {
  const db = getSupabase();
  const [subjects, shelved] = await Promise.all([
    db.from("subjects").select("id, name, code, section, professor, owner_id, term_year, term_season, created_at")
      .eq("published", true).neq("owner_id", user.id).order("created_at", { ascending: false }).limit(300),
    shelfIds(user.id),
  ]);
  if (subjects.error) throwDatabaseError(subjects.error);
  const rows = (subjects.data ?? []) as (Row & { id: string; owner_id: string })[];
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const nick = new Map<string, string>();
  if (ownerIds.length) {
    const ps = await db.from("profiles").select("id, nickname").in("id", ownerIds);
    if (ps.error) throwDatabaseError(ps.error);
    for (const p of (ps.data ?? []) as { id: string; nickname: string | null }[]) nick.set(p.id, p.nickname ?? "익명");
  }
  const mine = new Set(shelved);
  return rows.map((r) => ({ ...r, owner_name: nick.get(r.owner_id) ?? "익명", added: mine.has(r.id) }));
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

/** 아무 기록도 없는 사람 — 이 사람으로 get_snapshot을 부르면 공식 · 공유 문제만 오고 풀이 · 메모 칸은 빈다 */
const NOBODY = "00000000-0000-0000-0000-000000000000";

/** 과목의 모두에게 같은 부분 (서버가 들고 있는다 — utils/snapshotCache.ts의 까닭) */
const sharedSnapshots = createSnapshotCache(async (subjectId) => {
  const { data, error } = await getSupabase().rpc("run_as_user", {
    p_user_id: NOBODY,
    p_fn: "get_snapshot",
    p_args: { p_subject_id: subjectId },
  });
  if (error) throwDatabaseError(error);
  return (data as Row | null) ?? null;
});

/** 과목 글을 고친 뒤 (routes/admin.routes.ts) — 다음에 여는 사람은 새로 만든 것을 받는다 */
export function clearSnapshotCache() {
  sharedSnapshots.clear();
}

/** 그 칸들만 뺀 새 객체 (원래 것은 그대로) */
const without = (row: Row, keys: string[]) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key))) as Row;

/** 이 과목에 내가 만든 문제(비공개 포함). covered_node_ids는 get_snapshot처럼 ord 순서 */
async function myQuizzes(subjectId: string, userId: string) {
  const db = getSupabase();
  const rows = await allRows((from, to) => db.from("quizzes").select("*, quiz_nodes(node_id, ord)").eq("subject_id", subjectId).eq("author_id", userId).order("created_at").order("id").range(from, to));
  return rows.map(({ quiz_nodes: links, ...q }) => ({
    ...q,
    covered_node_ids: ((links ?? []) as Row[]).sort((a, b) => Number(a.ord) - Number(b.ord)).map((l) => l.node_id),
  }) as Row);
}

/** 이 과목에서 이 사람 것만: 내가 만든 문제(비공개 포함) · 내 풀이 · 문제 상태 · 메모. get_snapshot의 같은 칸과 거르기 · 순서가 같다 */
async function mySnapshotRows(subjectId: string, userId: string) {
  const db = getSupabase();
  // 풀이 · 상태 · 메모는 문제를 거쳐 과목으로 거른다 (quizzes!inner = 그 과목 문제에 달린 줄만)
  const ofSubject = "*, quizzes!inner(subject_id)";
  const [quizzes, attempts, states, memos] = await Promise.all([
    myQuizzes(subjectId, userId),
    allRows((from, to) => db.from("quiz_attempts").select(ofSubject).eq("user_id", userId).eq("quizzes.subject_id", subjectId).order("at").order("id").range(from, to)),
    allRows((from, to) => db.from("quiz_user_state").select(ofSubject).eq("user_id", userId).eq("quizzes.subject_id", subjectId).order("updated_at").order("quiz_id").range(from, to)),
    allRows((from, to) => db.from("quiz_memos").select(ofSubject).eq("user_id", userId).eq("quizzes.subject_id", subjectId).order("created_at").order("id").range(from, to)),
  ]);
  const plain = (rows: Row[]) => rows.map((row) => without(row, ["quizzes"]));
  return {
    quizzes,
    attempts: plain(attempts),
    quiz_states: plain(states),
    quiz_memos: plain(memos),
  };
}

/** get_snapshot과 같은 순서 (만든 시각 → id). 시각은 DB가 준 UTC ISO 글자 그대로라 글자 비교 = 시각 비교 (localeCompare는 기호를 건너뛰어 쓰지 않는다) */
const compareText = (x: unknown, y: unknown) => (String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0);
const byCreated = (a: Row, b: Row) => compareText(a.created_at, b.created_at) || compareText(a.id, b.id);

/** 이 사람에게 보이는 문제 = 사본의 공식 · 공유 문제 + 내가 만든 문제 */
function visibleQuizzes(shared: Row, mine: Row[], userId: string): Row[] {
  const others = ((shared.quizzes ?? []) as Row[]).filter((q) => q.author_id !== userId);
  return mine.length ? [...others, ...mine].sort(byCreated) : others;
}

/**
 * 과목 열기 = 서버가 들고 있는 모두에게 같은 부분 + 이 사람 것만 받은 칸.
 * 예전처럼 get_snapshot을 "이 사람으로" 부른 것과 결과가 같다 (풀이 · 메모는 이 사람 것만, 남의 비공개 문제는 빠짐)
 */
export async function getSnapshot(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const [shared, mine] = await Promise.all([sharedSnapshots.get(subject.id), mySnapshotRows(subject.id, user.id)]);
  if (!shared) throw new HttpError(404, "Subject not found");
  // 들고 있는 것은 고치지 않는다 — 얕게 복사해 이 사람 칸만 바꾼다
  const snapshot: Row = {
    ...shared,
    quizzes: visibleQuizzes(shared, mine.quizzes, user.id),
    attempts: mine.attempts,
    quiz_states: mine.quiz_states,
    quiz_memos: mine.quiz_memos,
  };
  if (subject.role !== "owner" && subject.role !== "editor") for (const key of OWNER_ONLY_KEYS) snapshot[key] = [];
  // 화면이 ✎ · 🪄를 누구에게 보일지 (권한 검사는 서버가 고칠 때마다 다시 한다)
  if (shared.subject && typeof shared.subject === "object") snapshot.subject = { ...(shared.subject as Row), my_role: subject.role };
  return withAuthors(snapshot);
}

/** 문제 본문 칸 — 과목 화면은 이것을 뺀 것을 먼저 받는다 (화면 src/data/quizBodies와 같은 나눔) */
const BODY_KEYS = ["question", "asset_key", "choices", "answer_index", "accepted_answers", "explanation"];

/** 과목 화면 1차: getSnapshot에서 문제 본문 · 수업 기록을 뺀 것. getSnapshot의 결과는 새 객체라 사본은 그대로다 */
export async function getStudySnapshot(subjectId: string, user: AppUser) {
  const full = await getSnapshot(subjectId, user);
  const quizzes = ((full.quizzes ?? []) as Row[]).map((q) => without(q, BODY_KEYS));
  return { ...full, quizzes, lectures: [] };
}

/** 과목 화면 2차: 보이는 문제의 본문. 사본을 같이 쓰므로 DB 함수를 사람마다 부르지 않는다 */
export async function getQuizBodies(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const [shared, mine] = await Promise.all([sharedSnapshots.get(subject.id), myQuizzes(subject.id, user.id)]);
  if (!shared) throw new HttpError(404, "Subject not found");
  return visibleQuizzes(shared, mine, user.id).map((q) => Object.fromEntries(["id", "content_hash", ...BODY_KEYS].map((key) => [key, q[key]])));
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
