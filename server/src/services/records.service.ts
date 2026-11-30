/**
 * 자기 기록 — 풀이(quiz_attempts)·북마크·메모(quiz_user_state)·펜 표시(text_marks)·포스트잇(user_notes).
 * [이론: 사용자 ID] user_id는 언제나 req.auth.id. 요청 본문의 userId는 받지 않는다.
 */
import { BUCKET, getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { verifyUploaded } from "../utils/uploadPolicy";
import { intField, objectBody, oneOf, rawText, uuid, uuidList } from "../utils/input";
import { requireRead } from "./access.service";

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

// ── 펜 표시
export async function listMarks(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("text_marks").select("*").eq("user_id", user.id).eq("subject_id", subject.id);
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
/** 펜을 칠해도 되는가 — 화면(PenTool)과 같은 규칙. 펫쌤 설명·브릿지는 세 쌤을 다시 쓰면 블록을 지웠다 넣어 펜이 사라지고,
 *  친구는 관리자가 펜을 켠 과목에서만(장을 다시 반영하면 블록이 새로 생긴다). */
async function requirePen(subject: { id: string; owner_id: string }, blockId: string, user: AppUser) {
  const db = getSupabase();
  const block = await db.from("content_blocks").select("kind, node:nodes(subject_id)").eq("id", blockId).maybeSingle();
  if (block.error) throwDatabaseError(block.error);
  const b = block.data as { kind: string; node: { subject_id: string } | null } | null;
  if (!b || b.node?.subject_id !== subject.id) throw new HttpError(404, "Block not found");
  if (b.kind === "supplement" || b.kind === "bridge") throw new HttpError(403, "펫쌤 설명에는 펜을 쓸 수 없어요.");
  if (subject.owner_id === user.id) return;
  const pen = await db.from("subjects").select("pen_enabled").eq("id", subject.id).maybeSingle();
  // 마이그레이션 전(칸이 없을 때)은 예전처럼 둔다 — 배포 순서가 어긋나도 펜이 갑자기 깨지지 않게
  if (pen.error) return;
  if ((pen.data as Row | null)?.pen_enabled !== true) throw new HttpError(403, "이 과목은 아직 펜을 쓸 수 없어요.");
}

export async function addMark(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const input = objectBody(body);
  await requirePen(subject, uuid(input.block_id, "블록 ID"), user);
  const row = {
    id: input.id === undefined ? crypto.randomUUID() : uuid(input.id, "펜 표시 ID"),
    block_id: uuid(input.block_id, "블록 ID"),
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
    quiz_id: quizId,
    solve_id: solveId,
    selected_choice: selected,
    is_correct: input.is_correct,
    peeked: input.peeked ?? false,
    content_hash: rawText(input.content_hash, "content_hash", 200),
    user_id: user.id,
  };
  const { data, error } = await getSupabase().from("quiz_attempts").insert(row).select("*").single();
  if (error) throwDatabaseError(error);
  return data as Row;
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

// ── 내 포스트잇 (user_notes)
export async function listNotes(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("user_notes").select("*").eq("user_id", user.id).eq("subject_id", subject.id).order("created_at");
  if (error) throwDatabaseError(error);
  return (data ?? []) as Row[];
}
/** 내 포스트잇 그림 폴더 — 과목 그림(assets)과 따로, 사람마다 */
export const noteFolder = (subjectId: string, userId: string) => `${subjectId}/notes/${userId}/`;
const MAX_NOTE_IMAGES = 10;
/** 포스트잇 종이 색 = 펜 색 (DB check와 같은 목록) */
const NOTE_COLORS = ["yellow", "green", "blue", "pink"] as const;

/**
 * 놓은 자리 { node, x, y, block?, by? } — 단원·블록 ID와 비율만 받는다(다른 칸은 버린다).
 * 비율은 상자 밖 여백까지 넉넉히 -50~50 (화면에서 칸 안으로 다시 맞춘다).
 */
function notePlace(value: unknown) {
  const input = objectBody(value);
  const ratio = (v: unknown, name: string) => {
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 50) throw new HttpError(400, `'place.${name}'는 -50~50 사이 숫자여야 합니다.`);
    return Math.round(v * 1e6) / 1e6; // 화면(noteLayout ratio)과 같은 자리수
  };
  return {
    node: uuid(input.node, "place.node"),
    x: ratio(input.x, "x"),
    y: ratio(input.y, "y"),
    ...(input.block != null && { block: uuid(input.block, "place.block"), by: ratio(input.by, "by") }),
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
  const { data, error } = await getSupabase().from("user_notes").insert(row).select("*").single();
  if (error) throwDatabaseError(error);
  return data as Row;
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
