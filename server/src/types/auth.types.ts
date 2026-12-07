import type { ProfileRow } from "./database.types";

/** canView = 관리자이거나 아주대 계정. canMake = 볼 수 있는 사람 누구나(2026-12-08, 만들기 신청·승인 없앰) — 만들기는 열람 위에만 */
export function profileResponse(row: ProfileRow, canView = false, canMake = false) {
  const admin = row.user_type === "admin";
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    nickname: row.nickname ?? null, // 다른 사람에게 보이는 이름 (없으면 처음 들어올 때 정한다)
    avatar: row.avatar,
    prefs: row.prefs ?? {}, // 보기 설정 (펫쌤 · 설명 · 출처 쪽)
    provider: row.provider,
    userType: row.user_type,
    isActive: row.is_active,
    canView: admin || canView,
    canMake: admin || (canView && canMake),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
export type AppUser = ReturnType<typeof profileResponse>;
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express Request 확장(실습과 같은 방식)
  namespace Express {
    interface Request {
      auth?: AppUser;
    }
  }
}
