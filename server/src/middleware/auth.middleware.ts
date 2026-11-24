import type { RequestHandler } from "express";
import { getSupabase, throwDatabaseError } from "../config/supabase";
import { profileResponse, type AppUser } from "../types/auth.types";
import { cachedAuth } from "./auth-cache";
import type { ProfileRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import asyncHandler from "../utils/asyncHandler";
import { failureLock } from "./security.middleware";

/** 틀린·만료된 토큰을 IP마다 센다: 15분에 30번 틀리면 15분 동안 확인도 하지 않고 429 (토큰 맞히기·Auth 서버 두드리기 방지).
 * 30인 이유: 강의실 와이파이는 여러 학생이 IP 하나를 같이 쓴다 — 만료 토큰 몇 번에 반 전체가 잠기지 않게 */
export const badTokenLock = failureLock({ max: 30, lockMs: 15 * 60_000 });

/** 기본 닉네임 = 이메일 @ 앞 아이디 (2~16자에 맞춘다) */
export const defaultNickname = (email: string, ...names: (string | null | undefined)[]) => {
  // 명단 이름·구글 이름 중 처음 쓸 만한 것 ("사용자"는 옛 익명 기본값이라 뺀다), 없으면 이메일 @ 앞 아이디
  for (const n of names) { const t = (n ?? "").trim().slice(0, 16); if (t.length >= 2 && t !== "사용자") return t; }
  const id = email.split("@")[0]!.trim().slice(0, 16);
  return id.length >= 2 ? id : `${id}__`.slice(0, 2);
};
export const isAjou = (email: unknown) => typeof email === "string" && /@ajou\.ac\.kr$/i.test(email.trim());

export const isAuthenticated = asyncHandler(async (req, res, next) => {
  // [이론: HTTP의 무상태성·토큰] 매 요청의 증표를 읽습니다. Bearer 형식만 맞는다고 인증된 것은 아닙니다.
  const match = req.get("authorization")?.match(/^Bearer\s+(\S+)$/i);
  if (!match) throw new HttpError(401, "로그인이 필요합니다.");
  const token = match[1]!;
  const started = performance.now();
  // 같은 토큰의 확인 결과는 만료까지 기억한다 (auth-cache.ts). 처음 한 번만 Supabase에 묻는다
  // 실패 잠금은 "Supabase에 물어야 할 때"만 건다 — 이미 확인된 학생은 같은 IP의 다른 실패 때문에 막히지 않게
  const ipKey = `ip:${req.ip ?? "unknown"}`;
  const { user, hit } = await cachedAuth(token, async () => {
    badTokenLock.check(ipKey);
    try {
      const loaded = await loadAuth(token);
      badTokenLock.succeed(ipKey);
      return loaded;
    } catch (e) {
      if (e instanceof HttpError && e.statusCode === 401) badTokenLock.fail(ipKey);
      throw e;
    }
  });
  // 고치기 전후를 브라우저 개발자 도구(Network → Timing)에서 비교하려고 남긴다
  res.setHeader("Server-Timing", `auth;dur=${(performance.now() - started).toFixed(1)};desc="${hit ? "hit" : "miss"}"`);
  req.auth = user;
  next();
});

/** 토큰 하나를 Supabase로 확인하고 프로필·열람·만들기 권한을 읽는다 (예전 isAuthenticated 본문 그대로) */
async function loadAuth(token: string): Promise<AppUser> {
  const db = getSupabase();
  // [이론: JWT 검증] Supabase Auth에 검증을 맡깁니다. 디코딩한 값만으로 신원을 인정하지 않습니다.
  const { data, error } = await db.auth.getUser(token);
  if (error) {
    if (!error.status || error.status >= 500)
      throw new HttpError(503, "인증 서버에 연결할 수 없습니다.");
    throw new HttpError(401, "로그인이 만료되었거나 유효하지 않습니다.");
  }
  if (!data.user) throw new HttpError(401, "로그인이 필요합니다.");
  // [이론: 계정과 사용자 ID] 요청 본문의 ID가 아니라 검증 결과의 UUID로 앱 프로필을 찾습니다.
  const result = await db
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .maybeSingle();
  if (result.error) throwDatabaseError(result.error);
  if (!result.data)
    throw new HttpError(
      403,
      "사용자 프로필이 없습니다. Supabase 스키마 설정을 확인하세요.",
    );
  const profile = result.data as ProfileRow;
  // 닉네임이 없으면 채운다: 명단에 적어 둔 이름 → 구글 이름(실명) → 아주대 아이디. 바꾸고 싶은 사람만 계정 표시에서 바꾼다
  if (!profile.nickname && isAjou(profile.email)) {
    const named = await db.from("access_invites").select("note").eq("email", profile.email.trim().toLowerCase()).maybeSingle();
    const nick = defaultNickname(profile.email, (named.data as { note?: string } | null)?.note, profile.name);
    const up = await db.from("profiles").update({ nickname: nick }).eq("id", profile.id).is("nickname", null);
    if (!up.error) profile.nickname = nick;
  }
  if (!profile.is_active) throw new HttpError(403, "비활성화된 계정입니다.");
  // 열람: 아주대 계정이면 로그인만으로 (구글 로그인으로 이미 증명됨, 2026-11-23). 관리자는 늘
  const canView = profile.user_type === "admin" || isAjou(profile.email);
  // 만들기(🪄·과목 쓰기): 승인된 만들기 신청이 만든 access_grants 행. 표 이름은 열람 시절 그대로
  let canMake = false;
  if (canView && profile.user_type !== "admin") {
    const grant = await db
      .from("access_grants")
      .select("user_id")
      .eq("user_id", profile.id)
      .maybeSingle();
    if (grant.error) throwDatabaseError(grant.error);
    canMake = Boolean(grant.data);
    // 미리 승인 명단(access_invites)에 있는 이메일이면 첫 로그인 때 만들기 권한을 만든다 (신청·승인 건너뛰기)
    if (!canMake) {
      const invite = await db.from("access_invites").select("invited_by").eq("email", String(profile.email).toLowerCase()).maybeSingle();
      // 명단 표가 아직 없으면(마이그레이션 전) 명단 없음으로 본다 — 로그인이 500으로 막히지 않게
      if (invite.error && invite.error.code !== "PGRST205") throwDatabaseError(invite.error);
      if (invite.data) {
        const made = await db.from("access_grants").upsert({ user_id: profile.id, granted_by: (invite.data as { invited_by: string | null }).invited_by }, { onConflict: "user_id", ignoreDuplicates: true });
        if (made.error) throwDatabaseError(made.error);
        canMake = true;
      }
    }
  }
  return profileResponse(profile, canView, canMake);
}
/** 아주대 계정(또는 관리자)만 — 과목 열람·자기 기록(풀이·펜·포스트잇·내 문제) */
export const requireApproved: RequestHandler = (req, _res, next) => {
  if (!req.auth?.canView)
    return next(new HttpError(403, "아주대 계정(@ajou.ac.kr)으로 로그인해야 볼 수 있어요."));
  next();
};
/** 만들기 권한(승인된 만들기 신청·미리 승인 명단, 또는 관리자)만 — 과목 만들기·🪄 반영·자료 올리기 */
export const requireMaker: RequestHandler = (req, _res, next) => {
  if (!req.auth?.canMake)
    return next(new HttpError(403, "🪄 만들기는 관리자 승인 후 쓸 수 있어요. ⚙️에서 만들기 신청을 해 주세요."));
  next();
};
export const requireAdmin: RequestHandler = (req, _res, next) => {
  // [이론: 식별과 권한] 인증한 사용자가 관리자 작업을 할 수 있는지는 별도로 판단합니다.
  if (req.auth?.userType !== "admin")
    return next(new HttpError(403, "관리자 권한이 필요합니다."));
  next();
};
