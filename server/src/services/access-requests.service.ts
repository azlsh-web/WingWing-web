import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { AccessGrantRow, AccessRequestRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { isAjou } from "../middleware/auth.middleware";
import { numericId, objectBody, textField } from "../utils/input";

/** 만들기 신청 (실습의 제보 submissions와 같은 구조). 승인 = 🪄 만들기 권한(access_grants, 실습의 restaurants) 생성.
 * 표 이름은 열람 신청 시절 그대로 — 2026-11-23부터 열람은 아주대 계정이면 승인 없이 된다 */
function accessRequestResponse(row: AccessRequestRow) {
  return {
    id: row.id,
    requesterId: row.requester_id,
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
    message: row.message,
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function grantResponse(row: AccessGrantRow) {
  return { userId: row.user_id, sourceRequestId: row.source_request_id, grantedBy: row.granted_by, createdAt: row.created_at };
}
export async function listAccessRequests(status: unknown) {
  if (
    status !== undefined &&
    !["pending", "approved", "rejected"].includes(String(status))
  )
    throw new HttpError(400, "신청 상태가 올바르지 않습니다.");
  let query = getSupabase().from("access_requests").select("*");
  if (typeof status === "string") query = query.eq("status", status);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return ((data ?? []) as AccessRequestRow[]).map(accessRequestResponse);
}
export async function getAccessRequestById(id: string) {
  const { data, error } = await getSupabase()
    .from("access_requests")
    .select("*")
    .eq("id", numericId(id))
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Access request not found");
  return accessRequestResponse(data as AccessRequestRow);
}
/** 내 신청들 (승인 대기 화면) — 최신이 먼저 */
export async function listMyAccessRequests(user: AppUser) {
  const { data, error } = await getSupabase()
    .from("access_requests")
    .select("*")
    .eq("requester_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return ((data ?? []) as AccessRequestRow[]).map(accessRequestResponse);
}
export async function createAccessRequest(body: unknown, user: AppUser) {
  const input = objectBody(body ?? {});
  if (user.canMake) throw new HttpError(409, "이미 🪄 만들기를 쓸 수 있어요.");
  // 이메일 없는 계정 = 예전 익명 로그인 시절 계정. 누구인지 알 수 없어 신청을 받지 않는다(2026-11-13 잘못 승인된 일)
  if (!isAjou(user.email)) throw new HttpError(403, "아주대 계정(@ajou.ac.kr)만 신청할 수 있어요. 로그아웃하고 아주대 구글 계정으로 로그인해 주세요.");
  const { data, error } = await getSupabase()
    .from("access_requests")
    .insert({
      message: textField(input.message, "message", false, 1000),
      // [이론: 사용자 ID] user는 컨트롤러가 req.auth에서 전달한 검증된 프로필입니다.
      // 요청 본문의 requesterId 대신 이 계정의 UUID를 저장해 신청과 사용자를 연결합니다.
      requester_id: user.id,
      requester_name: user.name,
      requester_email: user.email,
      status: "pending",
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "이미 대기 중인 신청이 있습니다.");
    throwDatabaseError(error);
  }
  const row = data as AccessRequestRow;
  // 관리자가 미리 정한 이메일(AUTO_APPROVE_EMAILS)은 신청 즉시 같은 승인 트랜잭션을 관리자 이름으로 탄다 — 승인 구조는 그대로
  if (autoApproveEmails().has(String(user.email ?? "").toLowerCase())) {
    const admin = await getSupabase().from("profiles").select("id").eq("user_type", "admin").eq("is_active", true).limit(1);
    if (admin.error) throwDatabaseError(admin.error);
    const reviewer = (admin.data?.[0] as { id: string } | undefined)?.id;
    if (reviewer) {
      const ok = await getSupabase().rpc("approve_wingwing_access_request", { p_request_id: row.id, p_reviewer_id: reviewer });
      if (ok.error) throwDatabaseError(ok.error);
      return accessRequestResponse({ ...row, status: "approved", reviewed_by: reviewer, reviewed_at: new Date().toISOString() } as AccessRequestRow);
    }
  }
  return accessRequestResponse(row);
}

/** 쉼표로 나눈 이메일 목록 (서버 환경변수). 비어 있으면 모두 관리자가 직접 승인 */
function autoApproveEmails() {
  return new Set((process.env.AUTO_APPROVE_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));
}
export async function rejectAccessRequest(id: string, body: unknown, reviewer: AppUser) {
  const input = objectBody(body);
  if (input.status !== "rejected")
    throw new HttpError(400, "거절은 status=rejected, 승인은 승인 전용 API를 사용하세요.");
  const numeric = numericId(id);
  const { data, error } = await getSupabase()
    .from("access_requests")
    .update({
      status: "rejected",
      reviewed_by: reviewer.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", numeric)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) {
    await getAccessRequestById(id);
    throw new HttpError(409, "대기 중인 신청만 거절할 수 있습니다.");
  }
  return accessRequestResponse(data as AccessRequestRow);
}
export async function approveAccessRequest(id: string, reviewer: AppUser) {
  const { data, error } = await getSupabase().rpc("approve_wingwing_access_request", {
    p_request_id: numericId(id),
    p_reviewer_id: reviewer.id,
  });
  if (error) throwDatabaseError(error);
  return grantResponse((data as AccessGrantRow[])[0]!);
}
export async function deleteAccessRequest(id: string) {
  const { data, error } = await getSupabase()
    .from("access_requests")
    .delete()
    .eq("id", numericId(id))
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Access request not found");
}
