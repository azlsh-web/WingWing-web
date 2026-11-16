/**
 * 로그인·열람 신청 타입 (D1). 콘텐츠 타입(schema.ts)과 따로 둔다.
 * 모양 = 서버 응답 (server/src/types/auth.types.ts의 profileResponse, access-requests.service의 accessRequestResponse)
 */
import type { Id } from './schema';

export type UserType = 'user' | 'admin';

/** GET /api/auth/me 의 data.user */
export type AppUser = {
  id: Id; // = auth.users.id
  email: string;
  name: string;
  /** 다른 사람에게 보이는 이름. 없으면 처음 들어올 때 정한다 */
  nickname: string | null;
  avatar: string;
  /** 보기 설정 (펫쌤 · 설명 켜짐 · 출처 쪽). 계정에 저장돼 어느 기기에서나 같다 */
  prefs?: { voice?: 'ttak' | 'dajeong' | 'yaya'; showNotes?: boolean; showSources?: boolean };
  provider: string;
  userType: UserType;
  isActive: boolean;
  /** 관리자이거나 열람 신청이 승인됨 */
  canView: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';
export type AccessRequest = {
  id: number;
  requesterId: Id;
  requesterName: string;
  requesterEmail: string;
  message: string;
  status: AccessRequestStatus;
  reviewedBy: Id | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** GET /api/auth/providers 의 data */
export type AuthProviders = {
  email: { provider: 'email'; enabled: boolean };
  google: { provider: 'google'; enabled: boolean };
  naver: { provider: 'custom:naver'; enabled: boolean };
};

/** 열람자의 포스트잇 — 사용자 기록 (콘텐츠 블록이 아니다) */
export type UserNote = {
  id: Id;
  userId: Id;
  subjectId: Id;
  nodeId?: Id;
  blockId?: Id;
  /** 펜툴로 고른 문구에 붙였으면: 본문 점선 밑줄 자리 (TextMark와 같은 방식) */
  quote?: string;
  occurrence?: number;
  markdown: string;
  createdAt: string;
  updatedAt: string;
};
