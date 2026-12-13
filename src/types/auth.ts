/**
 * 로그인 타입 (D1). 콘텐츠 타입(schema.ts)과 따로 둔다.
 * 모양 = 서버 응답 (server/src/types/auth.types.ts의 profileResponse).
 * 옛 열람 신청(AccessRequest) 타입은 화면이 더 부르지 않아 뺐다(2026-12-13). 서버 /api/access-requests는 수업 실습 구조로 남아 있다(docs/API.md)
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
  prefs?: { voice?: 'ttak' | 'dajeong' | 'yaya'; showNotes?: boolean; showSources?: boolean; theme?: 'dark' | 'light' | 'paper' | 'spring' | 'summer' | 'autumn' | 'winter' | 'night'; workbook?: Record<Id, { books: string[]; formats: string[]; results: string[] }> };
  provider: string;
  userType: UserType;
  isActive: boolean;
  /** 관리자이거나 아주대 계정 (승인 없이, 2026-11-23) */
  canView: boolean;
  /** 볼 수 있는 사람 누구나(2026-12-08 만들기 신청 · 승인 없앰) — 과목 추가 · 🪄 · 고치기 */
  canMake: boolean;
  createdAt: string;
  updatedAt: string;
};

/** GET /api/auth/providers 의 data */
export type AuthProviders = {
  email: { provider: 'email'; enabled: boolean };
  google: { provider: 'google'; enabled: boolean };
  naver: { provider: 'custom:naver'; enabled: boolean };
};
