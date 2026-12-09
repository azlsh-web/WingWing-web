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
  /** 보기 설정 (20261114000000_profile_prefs). 칸이 아직 없으면 undefined */
  prefs?: UserPrefs | null;
};
/** 계정에 저장하는 보기 설정 — 서버가 아는 키만 */
export const THEMES = ["dark", "light", "paper", "spring", "summer", "autumn", "winter", "night"] as const;
/** 📒 문제집 필터에서 고른 값 — 과목마다 (문제집 → 유형 → 상태, 2026-11-30) */
export const WORKBOOK_FORMATS = ["ox", "mc3", "mc5"] as const;
export const WORKBOOK_RESULTS = ["unsolved", "o", "peek", "wrong", "bookmarked"] as const;
export type WorkbookPickPref = { books: string[]; formats: (typeof WORKBOOK_FORMATS)[number][]; results: (typeof WORKBOOK_RESULTS)[number][] };
export type UserPrefs = { explanationEditions?: Record<string, number>; voice?: "ttak" | "dajeong" | "yaya"; showNotes?: boolean; showSources?: boolean; theme?: (typeof THEMES)[number]; workbook?: Record<string, WorkbookPickPref> };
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
