/**
 * 로그인·승인 타입 (D1). 콘텐츠 타입(schema.ts)과 따로 둔다.
 * DB: public.profiles, public.user_notes (supabase/migrations/20261112000000_auth_profiles.sql)
 */
import type { Id } from './schema';

export type Role = 'admin' | 'user';
export type AccessStatus = 'pending' | 'approved' | 'rejected';

export type Profile = {
  id: Id; // = auth.users.id
  // DB의 null은 앱에서 "없음"(undefined) — src/data/supabase/rows.ts
  email?: string;
  displayName?: string;
  role: Role;
  status: AccessStatus;
  reviewedBy?: Id;
  reviewedAt?: string;
  createdAt: string;
};

/** 열람자의 포스트잇 — 사용자 기록 (콘텐츠 블록이 아니다) */
export type UserNote = {
  id: Id;
  userId: Id;
  subjectId: Id;
  nodeId?: Id;
  blockId?: Id;
  markdown: string;
  createdAt: string;
  updatedAt: string;
};

/** 화면이 알아야 하는 "지금 누구인가". mock 모드는 늘 관리자처럼 다 된다 */
export type Viewer = { profile: Profile | null; canEdit: boolean };
