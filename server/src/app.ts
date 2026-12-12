import express, { type Express } from "express";
import cors from "cors";
import createAuthRouter from "./routes/auth.routes";
import usersRouter from "./routes/users.routes";
import accessRequestsRouter from "./routes/access-requests.routes";
import subjectsRouter from "./routes/subjects.routes";
import { attemptsRouter, marksRouter, myQuizzesRouter, notesRouter, quizMemosRouter, quizStatesRouter } from "./routes/records.routes";
import adminRouter from "./routes/admin.routes";
import groupsRouter from "./routes/groups.routes";
import billingRouter from "./routes/billing.routes";
import askRouter from "./routes/ask.routes";
import ttsRouter from "./routes/tts.routes";
import notFound from "./middleware/notFound.middleware";
import errorHandler from "./middleware/error.middleware";
import { byIp, rateLimit, securityHeaders } from "./middleware/security.middleware";
import requestLog from "./middleware/requestLog.middleware";
import { getSupabase } from "./config/supabase";
import HttpError from "./utils/httpError";
import asyncHandler from "./utils/asyncHandler";

export default function createApp(): Express {
  const app = express();
  // Render는 프록시 하나 뒤에서 돈다 — 이게 있어야 req.ip가 학생 IP (속도 제한이 프록시 IP 하나로 뭉치지 않게)
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(securityHeaders());
  // 요청마다 한 줄 (메서드 · 경로 · 상태 · 시간 · 사용자 id만). 테스트에서는 출력이 테스트 결과를 덮지 않게 끈다
  if (process.env.NODE_ENV !== "test") app.use(requestLog());
  const origins = (process.env.CLIENT_URL ?? "http://127.0.0.1:5173")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: origins,
      allowedHeaders: ["Content-Type", "Authorization"],
      exposedHeaders: ["Server-Timing"],
      credentials: false,
      // 다른 주소(Vercel → Render)라 요청마다 브라우저가 OPTIONS 확인을 먼저 보낸다. 2시간 기억하게 해 왕복 하나를 던다 (2026-12-01)
      maxAge: 7200,
    }),
  );
  // 다른 주소(Vercel)의 화면에서도 개발자 도구가 Server-Timing을 보여 주게
  app.use((_req, res, next) => {
    res.setHeader("Timing-Allow-Origin", origins.join(", "));
    // 요청 하나를 서버가 처리한 전체 시간 (auth는 그중 로그인 확인). 느린 곳이 서버인지 네트워크인지 가른다
    const started = performance.now();
    const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => typeof res;
    res.writeHead = ((...args: unknown[]) => {
      const prev = res.getHeader("Server-Timing");
      const total = `app;dur=${(performance.now() - started).toFixed(1)}`;
      res.setHeader("Server-Timing", prev ? `${String(prev)}, ${total}` : total);
      return writeHead(...args);
    }) as typeof res.writeHead;
    next();
  });
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  // DB까지 닿는 확인 (7주차 "비활성 일시 정지"). Supabase 무료 프로젝트는 1주 동안 요청이 없으면 멈추는데,
  // /health는 서버만 깨우고 DB에는 닿지 않았다 → 방학처럼 아무도 안 쓰는 주에 DB가 멈춘다.
  // .github/workflows/keep-warm.yml이 하루 한 번 누른다. /health는 그대로 둔다(Render가 서버 상태를 볼 때 DB 장애로 서버를 다시 켜지 않게).
  // 로그인 없이 열려 있으므로 1분에 한 번만 DB에 묻고 그사이는 기억한 답을 준다. 오류 원문은 싣지 않는다.
  let dbHealth = { at: 0, ok: false };
  app.get(
    "/health/db",
    asyncHandler(async (_req, res) => {
      const now = Date.now();
      if (now - dbHealth.at >= 60_000) {
        const { error } = await getSupabase().from("subjects").select("id").limit(1);
        dbHealth = { at: now, ok: !error };
      }
      if (!dbHealth.ok) throw new HttpError(503, "DB에 닿지 못했습니다.");
      res.json({ status: "ok", db: "ok" });
    }),
  );
  // 한 사용자가 1분에 600번을 넘기면 429 (화면의 자동 저장·접속 표시를 넉넉히 허용하는 값)
  app.use("/api", rateLimit({ max: 600, windowMs: 60_000 }));
  // IP마다도 센다: 가짜 토큰을 바꿔 가며 보내면 위 제한을 피할 수 있어서. 강의실 와이파이는 IP를 같이 쓰므로 더 넉넉하게
  app.use("/api", rateLimit({ max: 1500, windowMs: 60_000, key: byIp }));
  // 민감한 경로는 routes에서 limits.upload·limits.request를 더 붙인다
  // 본문은 속도 제한을 통과한 요청만 읽는다 (막힐 요청의 25mb를 굳이 읽지 않게)
  // 본문 크기: 🪄 반영 계획(apply_plan)·교재 쪽 글자(materials.pages)가 오는 /api/admin만 25mb, 나머지는 5mb(내 문제 300개 한 번에 저장이 들어갈 만큼)
  // (모든 경로를 25mb로 열어 두면 큰 요청 몇 번으로 무료 인스턴스 메모리가 찬다)
  const bigJson = express.json({ limit: "25mb" });
  // 결제 웹훅은 서명을 "받은 글자 그대로"에 대해 검사한다 — 그 주소만 원문을 따로 들고 간다
  const smallJson = express.json({
    limit: "5mb",
    verify: (req, _res, buf) => {
      if (req.url === "/api/billing/webhook") (req as { rawBody?: string }).rawBody = buf.toString("utf8");
    },
  });
  app.use((req, res, next) => (req.path.startsWith("/api/admin/") ? bigJson : smallJson)(req, res, next));
  app.use("/api/auth", createAuthRouter());
  app.use("/api/users", usersRouter);
  app.use("/api/access-requests", accessRequestsRouter);
  app.use("/api/subjects", subjectsRouter);
  app.use("/api/attempts", attemptsRouter);
  app.use("/api/quiz-states", quizStatesRouter);
  app.use("/api/quiz-memos", quizMemosRouter);
  app.use("/api/marks", marksRouter);
  app.use("/api/notes", notesRouter);
  app.use("/api/my-quizzes", myQuizzesRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/groups", groupsRouter);
  app.use("/api/billing", billingRouter);
  app.use("/api/quizzes", askRouter);
  app.use("/api/tts", ttsRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
