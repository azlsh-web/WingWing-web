import { createHash } from "node:crypto";
import type { ProfileRow } from "./database.types";

// 자동 적용을 요청한 로그인 계정 한 곳만 일치시키고 이메일 원문은 배포물에 넣지 않는다.
const PREVIEW_EMAIL_SHA256 = "741255863080239267c60bdcd579fb0d08e1f465cd1fdcb0630df9b92b554c2c";

/** canView = 관리자이거나 아주대 계정. canMake = 볼 수 있는 사람 누구나(2026-12-08, 만들기 신청·승인 없앰) — 만들기는 열람 위에만 */
export function profileResponse(row: ProfileRow, canView = false, canMake = false) {
  const admin = row.user_type === "admin";
  const explanationPreview = createHash("sha256").update(row.email.trim().toLowerCase()).digest("hex") === PREVIEW_EMAIL_SHA256;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    nickname: row.nickname ?? null, // 다른 사람에게 보이는 이름 (없으면 처음 들어올 때 정한다)
    avatar: row.avatar,
    prefs: { ...row.prefs, explanationPreview },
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
