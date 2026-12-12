/**
 * 자기 기록 — 풀이(quiz_attempts)·북마크·메모(quiz_user_state)·펜 표시(text_marks)·포스트잇(user_notes).
 * [이론: 사용자 ID] user_id는 언제나 req.auth.id. 요청 본문의 userId는 받지 않는다.
 */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { verifyUploaded } from "../utils/uploadPolicy";
import { allRows } from "../utils/allRows";
import { intField, objectBody, oneOf, rawText, uuid, uuidList } from "../utils/input";
import { requireRead, type ReadAccess } from "./access.service";

// 문제가 어느 과목 것인지는 바뀌지 않는다 → 한 번 읽으면 기억한다 (답을 고를 때마다 묻던 왕복 하나를 줄인다)
const quizSubjects = new Map<string, string>();
async function quizSubject(quizId: string): Promise<string> {
  const known = quizSubjects.get(quizId);
  if (known) return known;
  const { data, error } = await getSupabase().from("quizzes").select("subject_id").eq("id", quizId).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Quiz not found");
  if (quizSubjects.size > 20_000) quizSubjects.clear();
  const subjectId = String((data as Row).subject_id);
  quizSubjects.set(quizId, subjectId);
  return subjectId;
}

/**
 * 한 번만 넣기 (6주차 "타임아웃 · 중복 전송에도 중복 생성을 막는다").
 * 문제: 응답이 늦어(무료 서버가 깨는 30초) 화면이 같은 요청을 다시 보내면 풀이 · 포스트잇이 두 줄 생겼다.
 * 방법: 화면이 줄의 id(UUID)를 정해 보낸다. 같은 id가 이미 있으면(기본 키에 걸림) 새로 넣지 않고 있던 줄을 돌려준다.
 * 남의 줄이거나 다른 자리의 줄이면 같은 요청이 아니다 → 409 (내용은 주지 않는다).
 */
async function insertOnce(table: string, row: Row, same: (found: Row) => boolean): Promise<Row> {
  const db = getSupabase();
  const { data, error } = await db.from(table).insert(row).select("*").single();
  if (!error) return data as Row;
  if (error.code !== "23505" || typeof row.id !== "string") throwDatabaseError(error);
  const found = await db.from(table).select("*").eq("id", row.id).maybeSingle();
  if (found.error) throwDatabaseError(found.error);
  if (!found.data || !same(found.data as Row)) throw new HttpError(409, "이미 쓰인 ID입니다.");
  return found.data as Row;
}

// ── 펜 표시
export async function listMarks(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  return allRows((from, to) => getSupabase().from("text_marks").select("*").eq("user_id", user.id).eq("subject_id", subject.id).order("id").range(from, to));
}
/** 펜을 칠해도 되는가 — 화면(PenTool)과 같은 규칙. 개념 글(블록)이든 문제 글이든 그 과목 것이어야 하고,
 *  친구는 관리자가 펜을 켠 과목에서만(장을 다시 반영하면 블록이 새로 생긴다).
 *  펫쌤 설명·브릿지에도 칠할 수 있다 — 세 쌤을 다시 쓰면 블록을 지웠다 넣어 그 위 펜이 사라지는 건 감수 (2026-11-30 사용자) */
async function requirePen(subject: ReadAccess, target: { blockId: string } | { quizId: string }) {
  // 펜 허용은 권한 캐시(requireRead)에 함께 실려 온다 — 칠할 때마다 subjects를 다시 읽지 않는다 (2026-12-01, 칠할 때마다 "저장하는 중…")
  // 주인 · 함께 만드는 사람은 늘 쓴다 (2026-12-12 역할 층)
  if (subject.role !== "owner" && subject.role !== "editor" && subject.pen_enabled !== true) throw new HttpError(403, "이 과목은 아직 펜을 쓸 수 없어요.");
  const key = "blockId" in target ? `b:${target.blockId}` : `q:${target.quizId}`;
  if ((await subjectOfTarget(key, target)) !== subject.id) throw new HttpError(404, "blockId" in target ? "Block not found" : "Quiz not found");
}

/** 블록 · 문제가 어느 과목 것인지 — 한 번 본 것은 기억한다 (블록은 과목을 옮기지 않는다. 지워진 블록은 저장 때 DB가 막는다) */
const targetSubject = new Map<string, string | null>();
async function subjectOfTarget(key: string, target: { blockId: string } | { quizId: string }): Promise<string | null> {
  const hit = targetSubject.get(key);
  if (hit) return hit;
  const db = getSupabase();
  let found: string | null;
  if ("blockId" in target) {
    const block = await db.from("content_blocks").select("node:nodes(subject_id)").eq("id", target.blockId).maybeSingle();
    if (block.error) throwDatabaseError(block.error);
    found = (block.data as { node: { subject_id: string } | null } | null)?.node?.subject_id ?? null;
  } else {
    const quiz = await db.from("quizzes").select("subject_id").eq("id", target.quizId).maybeSingle();
    if (quiz.error) throwDatabaseError(quiz.error);
    found = ((quiz.data as Row | null)?.subject_id as string | undefined) ?? null;
  }
  if (targetSubject.size > 50000) targetSubject.clear();
  if (found) targetSubject.set(key, found);
  return found;
}

/** 펜 자리: 개념 블록 하나, 또는 문제 하나의 글 한 칸(질문 q · 해설 e · 선지 c<n> · 선지 해설 x<n>) */
function markTarget(input: Record<string, unknown>) {
  if (input.quiz_id != null) {
    const part = rawText(input.quiz_part, "quiz_part", 3);
    if (!/^(q|e|c[0-9]{1,2}|x[0-9]{1,2})$/.test(part)) throw new HttpError(400, "quiz_part가 올바르지 않습니다.");
    return { quizId: uuid(input.quiz_id, "문제 ID"), part };
  }
  return { blockId: uuid(input.block_id, "블록 ID") };
}

export async function addMark(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const target = markTarget(input);
  await requirePen(subject, target);
  const row: Row = {
    id: input.id === undefined ? crypto.randomUUID() : uuid(input.id, "펜 표시 ID"),
    ...("blockId" in target ? { block_id: target.blockId } : { quiz_id: target.quizId, quiz_part: target.part }),
    quote: rawText(input.quote, "quote", 2000),
    occurrence: intField(input.occurrence, "occurrence"),
    style: oneOf(input.style, "style", ["highlight", "underline"] as const),
    color: oneOf(input.color, "color", ["yellow", "green", "blue", "pink"] as const),
    subject_id: subject.id,
    user_id: user.id,
  };
  const { data, error } = await getSupabase().from("text_marks").insert(row).select("*").single();
  if (error) throwDatabaseError(error);
  return data as Row;
}
export async function deleteMarks(body: unknown, user: AppUser) {
  const ids = uuidList(objectBody(body).ids, "ids");
  if (!ids.length) return;
  const { error } = await getSupabase().from("text_marks").delete().eq("user_id", user.id).in("id", ids);
  if (error) throwDatabaseError(error);
}

// ── 내 화면 글: 누구 과목이든 글(블록 글·목차 이름)을 내 화면에서만 고친다. 저장할 때마다 DB 트리거가 내 버전을 쌓는다. 공식 글(리비전)은 건드리지 않는다
export async function listTextEdits(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  return allRows((from, to) => getSupabase().from("user_text_edits").select("*").eq("user_id", user.id).eq("subject_id", subject.id).order("id").range(from, to));
}
/** 고칠 자리: 블록 하나(글) 또는 노드 하나(목차 이름). 그 과목 것이어야 한다 */
async function editTarget(subjectId: string, input: Record<string, unknown>) {
  const db = getSupabase();
  if (input.node_id != null) {
    const id = uuid(input.node_id, "노드 ID");
    const node = await db.from("nodes").select("subject_id").eq("id", id).maybeSingle();
    if (node.error) throwDatabaseError(node.error);
    if ((node.data as Row | null)?.subject_id !== subjectId) throw new HttpError(404, "Node not found");
    return { column: "node_id" as const, id };
  }
  const id = uuid(input.block_id, "블록 ID");
  const block = await db.from("content_blocks").select("node:nodes(subject_id)").eq("id", id).maybeSingle();
  if (block.error) throwDatabaseError(block.error);
  if ((block.data as { node: { subject_id: string } | null } | null)?.node?.subject_id !== subjectId) throw new HttpError(404, "Block not found");
  return { column: "block_id" as const, id };
}
/** 저장(있으면 덮어쓰기) → 저장된 행 */
export async function saveTextEdit(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const target = await editTarget(subject.id, input);
  const text = target.column === "node_id" ? rawText(input.text, "이름", 200).trim() : rawText(input.text, "text", 200_000);
  if (target.column === "node_id" && !text) throw new HttpError(400, "이름이 비어 있어요.");
  const db = getSupabase();
  const updatedAt = new Date().toISOString();
  const up = await db.from("user_text_edits").update({ text, updated_at: updatedAt })
    .eq("user_id", user.id).eq(target.column, target.id).select("*");
  if (up.error) throwDatabaseError(up.error);
  const found = (up.data ?? []) as Row[];
  if (found[0]) return found[0];
  const ins = await db.from("user_text_edits")
    .insert({ user_id: user.id, subject_id: subject.id, [target.column]: target.id, text, updated_at: updatedAt }).select("*").single();
  if (ins.error) throwDatabaseError(ins.error);
  return ins.data as Row;
}
/** 🕘 내 버전 (최신이 먼저, 한 자리에 최근 100개) */
export async function listTextEditVersions(subjectId: string, query: Record<string, unknown>, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const column = query.node_id != null ? "node_id" : "block_id";
  const id = uuid(query[column], column === "node_id" ? "노드 ID" : "블록 ID");
  const { data, error } = await getSupabase().from("user_text_edit_versions").select("*")
    .eq("user_id", user.id).eq("subject_id", subject.id).eq(column, id).order("created_at", { ascending: false }).limit(100);
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
/** 원래 글로: 내 것을 지워 공식 글을 다시 본다 (내 버전들은 남는다) */
export async function deleteTextEdit(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const column = input.node_id != null ? "node_id" : "block_id";
  const id = uuid(input[column], column === "node_id" ? "노드 ID" : "블록 ID");
  const { error } = await getSupabase().from("user_text_edits").delete().eq("user_id", user.id).eq("subject_id", subject.id).eq(column, id);
  if (error) throwDatabaseError(error);
}

// ── 풀이 (선지를 고를 때마다 한 줄, 고치지 않는다)
/** 같은 풀이(solve_id)의 줄은 한 사람·한 문제 것이어야 한다 — 남의 풀이나 다른 문제에 줄을 끼워 결과를 바꾸지 못하게 */
async function requireSolveOwner(solveId: string, quizId: string, user: AppUser) {
  const { data, error } = await getSupabase().from("quiz_attempts").select("user_id, quiz_id").eq("solve_id", solveId).limit(1).maybeSingle();
  if (error) throwDatabaseError(error);
  const prev = data as Row | null;
  if (prev && (prev.user_id !== user.id || prev.quiz_id !== quizId)) throw new HttpError(409, "다른 풀이의 solve_id입니다.");
}

export async function addAttempt(body: unknown, user: AppUser) {
  const input = objectBody(body);
  const quizId = uuid(input.quiz_id, "문제 ID");
  const solveId = uuid(input.solve_id, "풀이 ID");
  // 읽기 권한과 "내 풀이인가"는 서로 기다릴 필요가 없어 함께 확인한다
  await Promise.all([quizSubject(quizId).then((sid) => requireRead(user, sid)), requireSolveOwner(solveId, quizId, user)]);
  const selected = input.selected_choice === null || input.selected_choice === undefined ? null : intField(input.selected_choice, "selected_choice");
  if (typeof input.is_correct !== "boolean") throw new HttpError(400, "'is_correct' 값이 올바르지 않습니다.");
  if (input.peeked !== undefined && typeof input.peeked !== "boolean") throw new HttpError(400, "'peeked' 값이 올바르지 않습니다.");
  const row = {
    // 화면이 정한 id (없으면 DB가 정한다 — 옛 화면). 같은 id로 두 번 오면 한 줄만 남는다
    ...(input.id !== undefined && { id: uuid(input.id, "풀이 줄 ID") }),
    quiz_id: quizId,
    solve_id: solveId,
    selected_choice: selected,
    is_correct: input.is_correct,
    peeked: input.peeked ?? false,
    content_hash: rawText(input.content_hash, "content_hash", 200),
    user_id: user.id,
  };
  return insertOnce("quiz_attempts", row, (found) => found.user_id === user.id && found.quiz_id === quizId && found.solve_id === solveId);
}

// ── 북마크·메모 (안 보낸 칸은 이전 값을 지킨다)
export async function saveQuizState(quizIdParam: string, body: unknown, user: AppUser) {
  const quizId = uuid(quizIdParam, "문제 ID");
  const input = objectBody(body);
  if (input.bookmarked !== undefined && typeof input.bookmarked !== "boolean") throw new HttpError(400, "'bookmarked' 값이 올바르지 않습니다.");
  if (input.feedback_memo !== undefined && input.feedback_memo !== null) rawText(input.feedback_memo, "feedback_memo", 20000);
  const db = getSupabase();
  // 읽기 권한 확인과 이전 값 읽기를 함께 (권한이 없으면 아래에서 멈추고 아무것도 쓰지 않는다)
  const [, prev] = await Promise.all([
    quizSubject(quizId).then((sid) => requireRead(user, sid)),
    db.from("quiz_user_state").select("*").eq("user_id", user.id).eq("quiz_id", quizId).maybeSingle(),
  ]);
  if (prev.error) throwDatabaseError(prev.error);
  const before = prev.data as Row | null;
  const next = {
    user_id: user.id,
    quiz_id: quizId,
    bookmarked: input.bookmarked ?? before?.bookmarked ?? false,
    feedback_memo: input.feedback_memo !== undefined ? input.feedback_memo : (before?.feedback_memo ?? null),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db.from("quiz_user_state").upsert(next).select("*").single();
  if (error) throwDatabaseError(error);
  return data as Row;
}

// ── 연습장 (quiz_memos: 풀 때마다 한 장)
/** 쓰는 동안 같은 id로 덮어쓴다. 없으면 새로 — 남의 id면 고칠 행이 없고 넣기는 기본 키에 걸려 409 */
export async function saveQuizMemo(id: string, body: unknown, user: AppUser) {
  const memoId = uuid(id, "메모 ID");
  const input = objectBody(body);
  const quizId = uuid(input.quiz_id, "문제 ID");
  const text = rawText(input.text, "text", 20000);
  if (!text.trim()) throw new HttpError(400, "빈 메모는 저장하지 않습니다.");
  await requireRead(user, await quizSubject(quizId));
  const db = getSupabase();
  const old = await db.from("quiz_memos").update({ text, updated_at: new Date().toISOString() }).eq("id", memoId).eq("user_id", user.id).eq("quiz_id", quizId).select("*").maybeSingle();
  if (old.error) throwDatabaseError(old.error);
  if (old.data) return old.data as Row;
  const { data, error } = await db.from("quiz_memos").insert({ id: memoId, user_id: user.id, quiz_id: quizId, text }).select("*").single();
  if (error) throwDatabaseError(error);
  return data as Row;
}
export async function deleteQuizMemo(id: string, user: AppUser) {
  const { error } = await getSupabase().from("quiz_memos").delete().eq("id", uuid(id, "메모 ID")).eq("user_id", user.id);
  if (error) throwDatabaseError(error);
}

// ── 내 포스트잇 (user_notes)
export async function listNotes(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  return allRows((from, to) => getSupabase().from("user_notes").select("*").eq("user_id", user.id).eq("subject_id", subject.id).order("created_at").order("id").range(from, to));
}
/** 내 포스트잇 그림 폴더 — 과목 그림(assets)과 따로, 사람마다 */
export const noteFolder = (subjectId: string, userId: string) => `${subjectId}/notes/${userId}/`;
const MAX_NOTE_IMAGES = 10;
/** 포스트잇 종이 색 = 펜 색 (DB check와 같은 목록) */
const NOTE_COLORS = ["yellow", "green", "blue", "pink"] as const;

/**
 * 놓은 자리 { node, x, y, block?, by?, w?, h? } — 단원·블록 ID와 비율만 받는다(다른 칸은 버린다).
 * 비율은 상자 밖 여백까지 넉넉히 -50~50 (화면에서 칸 안으로 다시 맞춘다). w·h는 손으로 늘린 종이 크기(px).
 */
function notePlace(value: unknown) {
  const input = objectBody(value);
  const ratio = (v: unknown, name: string) => {
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 50) throw new HttpError(400, `'place.${name}'는 -50~50 사이 숫자여야 합니다.`);
    return Math.round(v * 1e6) / 1e6; // 화면(noteLayout ratio)과 같은 자리수
  };
  const size = (v: unknown, name: string) => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 50 || v > 5000) throw new HttpError(400, `'place.${name}'는 50~5000 사이 숫자여야 합니다.`);
    return Math.round(v);
  };
  return {
    node: uuid(input.node, "place.node"),
    x: ratio(input.x, "x"),
    y: ratio(input.y, "y"),
    ...(input.block != null && { block: uuid(input.block, "place.block"), by: ratio(input.by, "by") }),
    ...(input.w != null && { w: size(input.w, "w") }),
    ...(input.h != null && { h: size(input.h, "h") }),
  };
}

/** 그림 경로 목록: 내 폴더 안의 것만 받는다 (남의 파일·과목 그림을 내 메모에 끼워 지우지 못하게) */
function mediaPaths(value: unknown, folder: string): string[] {
  if (!Array.isArray(value) || value.length > MAX_NOTE_IMAGES || value.some((p) => typeof p !== "string"))
    throw new HttpError(400, `'media_paths'는 ${MAX_NOTE_IMAGES}개 이하의 문자열 배열이어야 합니다.`);
  const paths = value as string[];
  if (paths.some((p) => !p.startsWith(folder) || p.includes("..") || p.length > 300))
    throw new HttpError(403, "내 포스트잇 그림이 아닙니다.");
  return [...new Set(paths)];
}
async function removeNoteFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await getSupabase().storage.from(BUCKET).remove(paths);
  if (error) console.error("[Storage] 포스트잇 그림 지우기 실패", error.message);
}

/** 포스트잇 그림 올릴 곳: 경로는 서버가 정한다 → 브라우저가 서명 URL로 바로 올린다 → 메모에 경로를 적는다 */
export async function noteUploadUrl(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const path = `${noteFolder(subject.id, user.id)}${crypto.randomUUID()}`;
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new HttpError(503, "그림 올릴 곳을 만들지 못했습니다.");
  return { path: data.path, token: data.token };
}

export async function createNote(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  const row = {
    // 화면이 정한 id (없으면 DB가 정한다). 같은 id로 두 번 오면 종이가 한 장만 생긴다
    ...(input.id !== undefined && { id: uuid(input.id, "포스트잇 ID") }),
    node_id: input.node_id == null ? null : uuid(input.node_id, "목차 ID"),
    block_id: input.block_id == null ? null : uuid(input.block_id, "블록 ID"),
    // 펜툴로 고른 문구에 붙인 포스트잇: 본문 점선 밑줄 자리 (블록과 함께만 의미가 있다)
    quote: input.block_id == null || input.quote == null ? null : rawText(input.quote, "quote", 2000),
    occurrence: input.block_id == null || input.quote == null ? null : intField(input.occurrence, "occurrence"),
    markdown: rawText(input.markdown, "markdown", 20000),
    ...(input.media_paths !== undefined && { media_paths: mediaPaths(input.media_paths, noteFolder(subject.id, user.id)) }),
    ...(input.color != null && { color: oneOf(input.color, "color", NOTE_COLORS) }),
    ...(input.place != null && { place: notePlace(input.place) }),
    subject_id: subject.id,
    user_id: user.id,
  };
  if (row.media_paths) await verifyUploaded(row.media_paths, "image");
  return insertOnce("user_notes", row, (found) => found.user_id === user.id && found.subject_id === subject.id);
}
/** 글·그림 고치기 (안 보낸 칸은 그대로). 빠진 그림은 Storage에서도 지운다 */
export async function updateNote(id: string, body: unknown, user: AppUser) {
  const noteId = uuid(id, "포스트잇 ID");
  const input = objectBody(body);
  const db = getSupabase();
  const found = await db.from("user_notes").select("subject_id, media_paths").eq("id", noteId).eq("user_id", user.id).maybeSingle();
  if (found.error) throwDatabaseError(found.error);
  const before = found.data as { subject_id: string; media_paths: string[] | null } | null;
  if (!before) throw new HttpError(404, "Note not found");
  const oldPaths = [...(before.media_paths ?? [])];
  const patch: Row = { updated_at: new Date().toISOString() };
  if (input.markdown !== undefined) patch.markdown = rawText(input.markdown, "markdown", 20000);
  if (input.color !== undefined) patch.color = oneOf(input.color, "color", NOTE_COLORS);
  if (input.place !== undefined) patch.place = notePlace(input.place);
  const media = input.media_paths === undefined ? undefined : mediaPaths(input.media_paths, noteFolder(before.subject_id, user.id));
  if (media) {
    await verifyUploaded(media.filter((p) => !oldPaths.includes(p)), "image"); // 새로 붙인 그림만 본다
    patch.media_paths = media;
  }
  if (input.markdown === undefined && !media && input.color === undefined && input.place === undefined) throw new HttpError(400, "markdown·media_paths·color·place 중 하나는 있어야 합니다.");
  const { data, error } = await db.from("user_notes").update(patch).eq("id", noteId).eq("user_id", user.id).select("*").maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Note not found");
  if (media) await removeNoteFiles(oldPaths.filter((p) => !media.includes(p)));
  return data as Row;
}
export async function deleteNote(id: string, user: AppUser) {
  const noteId = uuid(id, "포스트잇 ID");
  const db = getSupabase();
  const { data, error } = await db.from("user_notes").delete().eq("id", noteId).eq("user_id", user.id).select("media_paths");
  if (error) throwDatabaseError(error);
  await removeNoteFiles(((data ?? []) as { media_paths: string[] | null }[]).flatMap((r) => r.media_paths ?? []));
}
