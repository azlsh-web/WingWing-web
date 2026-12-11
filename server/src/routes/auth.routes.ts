import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import { profile } from "../controllers/users.controller";
import { createAuthProvidersReader } from "../services/auth-providers.service";
import asyncHandler from "../utils/asyncHandler";
import { revokeToken } from "../middleware/auth-cache";

export default function createAuthRouter() {
  const router = Router();
  const readProviders = createAuthProvidersReader();
  // 가입·로그인·갱신·로그아웃은 브라우저 Supabase Auth SDK가 담당합니다. 서버는 로그아웃한 토큰을 더 받지 않게만 한다.
  router.get(
    "/providers",
    asyncHandler(async (_req, res) => {
      res
        .set("Cache-Control", "no-store")
        .json({ data: await readProviders() });
    }),
  );
  router.get("/me", isAuthenticated, profile);
  // 로그아웃: 화면이 Supabase 세션을 지우기 직전에 부른다. 그 토큰 하나만 만료까지 거부한다(다른 기기의 로그인은 그대로).
  // isAuthenticated 뒤에 둔다 — 확인된 토큰만 거부 목록에 들어가, 아무 글자로 목록을 채우지 못한다
  router.post(
    "/logout",
    isAuthenticated,
    asyncHandler(async (req, res) => {
      const bearer = req.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
      if (bearer) revokeToken(bearer);
      res.status(204).send();
    }),
  );
  return router;
}
