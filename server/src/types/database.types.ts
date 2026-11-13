/** 계정·열람 신청 표 (server/supabase/schema.sql). 콘텐츠 표는 Lead가 바꾸는 중이라 여기서 묶지 않는다 */
export type ProfileRow = {
  id: string;
  email: string;
  name: string;
  avatar: string;
  provider: string;
  user_type: "user" | "admin";
  is_active: boolean;
  created_at: string;
  updated_at: string;
  last_seen_at?: string | null;
  nickname?: string | null;
  last_where?: Record<string, string> | null;
};
export type AccessRequestRow = {
  id: number;
  requester_id: string;
  requester_name: string;
  requester_email: string;
  message: string;
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};
export type AccessGrantRow = {
  user_id: string;
  source_request_id: number | null;
  granted_by: string | null;
  created_at: string;
};
/** 콘텐츠 행 — DB 모양(snake_case) 그대로 주고받는다 */
export type Row = Record<string, unknown>;
