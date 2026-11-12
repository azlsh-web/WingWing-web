import type { ProfileRow } from "./database.types";

/** canView = 관리자이거나 열람 신청이 승인됨(access_grants) */
export function profileResponse(row: ProfileRow, canView = false) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatar: row.avatar,
    provider: row.provider,
    userType: row.user_type,
    isActive: row.is_active,
    canView: row.user_type === "admin" || canView,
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
