import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import HttpError from "../utils/httpError";

let client: SupabaseClient | undefined;

/**
 * 서버용 Supabase 연결 하나 — secret 키로 모든 DB·Storage 요청을 한다(RLS를 건너뛴다).
 * 그래서 누가 무엇을 할 수 있는지는 미들웨어·서비스가 먼저 확인한다.
 * 실습과 달리 Database 타입을 붙이지 않는다: 콘텐츠 표 구조는 Lead가 바꾸는 중이라 타입은 src/types/database.types.ts의 계정 표만 둔다.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (
    !url ||
    !key ||
    url.includes("your-project-ref") ||
    key.includes("replace_with")
  ) {
    throw new Error("서버의 SUPABASE_URL과 SUPABASE_SECRET_KEY를 설정하세요.");
  }
  // [이론: 세션] 전역 서버 SDK가 사용자 로그인 세션을 보관·갱신하지 않도록 설정합니다.
  client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}

export function throwDatabaseError(error: {
  code?: string;
  message: string;
}): never {
  if (error.message.includes("REVIEWER_NOT_ADMIN"))
    throw new HttpError(403, "활성 관리자만 승인할 수 있습니다.");
  if (error.message.includes("LAST_ADMIN"))
    throw new HttpError(
      409,
      "마지막 관리자의 권한을 해제하거나 계정을 비활성화할 수 없습니다.",
    );
  if (error.message.includes("USER_NOT_FOUND"))
    throw new HttpError(404, "사용자를 찾을 수 없습니다.");
  if (error.message.includes("REQUEST_NOT_FOUND"))
    throw new HttpError(404, "열람 신청을 찾을 수 없습니다.");
  if (error.message.includes("REQUEST_NOT_PENDING"))
    throw new HttpError(409, "대기 중인 신청만 승인할 수 있습니다.");
  if (error.message.includes("SUBJECT_NOT_FOUND"))
    throw new HttpError(404, "Subject not found");
  if (error.message.includes("PUBLISH_NOT_PENDING"))
    throw new HttpError(409, "기다리는 공개 신청이 아니에요.");
  if (error.message.includes("INACTIVE_USER"))
    throw new HttpError(409, "비활성 계정의 권한을 변경할 수 없습니다.");
  if (error.message.includes("NOT_SUBJECT_OWNER") || error.code === "42501")
    throw new HttpError(403, "이 과목을 바꿀 권한이 없습니다.");
  if (error.code === "23505")
    throw new HttpError(409, "이미 등록되었거나 처리된 데이터입니다.");
  if (["23502", "23503", "23514", "22P02", "22023"].includes(error.code ?? ""))
    throw new HttpError(400, "입력값 또는 참조한 데이터가 올바르지 않습니다.");
  console.error("[Supabase]", error.code ?? "request", error.message);
  throw new HttpError(503, "Supabase 요청에 실패했습니다.");
}

/** Storage 버킷 (그림·자료 원본). 경로 첫 폴더 = 과목 id */
export const BUCKET = "assets";
