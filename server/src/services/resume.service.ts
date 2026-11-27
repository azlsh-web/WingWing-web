/**
 * ▶ 이어서 (quiz_resume) — 사람 · 과목 · 유형(ox · mc3 · mc5)마다 문제 패널에서 고른 값(pick)과 풀던 자리(run).
 * 폰에서 풀던 걸 PC에서 이어 가려고 계정에 둔다 (UI 재설계 6단계, 2026-11-27).
 * [이론: 사용자 ID] user_id는 언제나 req.auth.id — 요청 본문의 userId는 받지 않고, 읽을 때도 내 행만 거른다.
 * 두 기기에서 같이 풀면 마지막에 저장한 쪽이 이긴다(Lead 결정). 화면이 과목에 들어올 때 · 창으로 돌아올 때 다시 받는다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { objectBody, oneOf, uuid, uuidList } from "../utils/input";
import { requireRead } from "./access.service";

const FORMATS = ["ox", "mc3", "mc5"] as const;
// 화면(src/features/subject/quiz/books.ts)의 문제집 · 묶음과 같은 목록
const BOOKS = ["official", "friends", "mine"] as const;
const BUCKETS = ["unsolved", "wrong", "bookmarked", "all"] as const;
/** 범위로 고른 목차 줄 수 상한 */
const MAX_SCOPE = 500;
/** 한 번 풀기의 문제 수 상한 — 한 과목 한 유형 문제가 이보다 많아지면 늘린다 */
const MAX_ORDER = 3000;
const COLUMNS = "format, pick, run, run_at, updated_at";

function flag(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  return value;
}

/** 고른 값: 범위만 꼭 있고 나머지는 고른 단계까지만 */
function pickValue(value: unknown) {
  const v = objectBody(value);
  return {
    scopeIds: uuidList(v.scopeIds, "pick.scopeIds", MAX_SCOPE),
    ...(v.book !== undefined && { book: oneOf(v.book, "pick.book", BOOKS) }),
    ...(v.bucket !== undefined && { bucket: oneOf(v.bucket, "pick.bucket", BUCKETS) }),
    ...(v.openBook !== undefined && { openBook: flag(v.openBook, "pick.openBook") }),
  };
}

/** 풀던 자리: 시작할 때 고른 값 전부 + 문제 순서 + 지금 문제. null = 다 풀어서 이어 갈 것이 없다 */
function runValue(value: unknown) {
  if (value === null) return null;
  const v = objectBody(value);
  const order = uuidList(v.order, "run.order", MAX_ORDER);
  const quizId = uuid(v.quizId, "run.quizId");
  if (!order.includes(quizId)) throw new HttpError(400, "'run.quizId'는 run.order 안에 있어야 합니다.");
  return {
    scopeIds: uuidList(v.scopeIds, "run.scopeIds", MAX_SCOPE),
    book: oneOf(v.book, "run.book", BOOKS),
    bucket: oneOf(v.bucket, "run.bucket", BUCKETS),
    openBook: flag(v.openBook, "run.openBook"),
    order,
    quizId,
  };
}

/** 이 과목의 내 이어서 (유형마다 한 줄, 많아야 셋) */
export async function listResume(subjectId: string, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("quiz_resume").select(COLUMNS).eq("user_id", user.id).eq("subject_id", subject.id);
  // 표가 아직 없으면(마이그레이션 전) 빈 것으로 — 과목 화면이 500으로 막히지 않게
  if (error && error.code !== "PGRST205") throwDatabaseError(error);
  return (data ?? []) as Row[];
}

/** 고른 값(pick) · 풀던 자리(run) 중 보낸 것만 바꾼다. 안 보낸 칸은 그대로(upsert는 보낸 칸만 덮는다) */
export async function saveResume(subjectId: string, formatParam: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const format = oneOf(formatParam, "format", FORMATS);
  const input = objectBody(body);
  if (input.pick === undefined && input.run === undefined) throw new HttpError(400, "pick·run 중 하나는 있어야 합니다.");
  const now = new Date().toISOString();
  const row: Row = { user_id: user.id, subject_id: subject.id, format, updated_at: now };
  if (input.pick !== undefined) row.pick = pickValue(input.pick);
  if (input.run !== undefined) {
    row.run = runValue(input.run);
    row.run_at = now;
  }
  const { data, error } = await getSupabase()
    .from("quiz_resume")
    .upsert(row, { onConflict: "user_id,subject_id,format" })
    .select(COLUMNS)
    .single();
  if (error) throwDatabaseError(error);
  return data as Row;
}
