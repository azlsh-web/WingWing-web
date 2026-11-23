import express, { type Express } from "express";
import cors from "cors";
import createAuthRouter from "./routes/auth.routes";
import usersRouter from "./routes/users.routes";
import accessRequestsRouter from "./routes/access-requests.routes";
import subjectsRouter from "./routes/subjects.routes";
import { attemptsRouter, marksRouter, myQuizzesRouter, notesRouter, quizStatesRouter } from "./routes/records.routes";
import adminRouter from "./routes/admin.routes";
import notFound from "./middleware/notFound.middleware";
import errorHandler from "./middleware/error.middleware";
import { rateLimit, securityHeaders } from "./middleware/security.middleware";

export default function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(securityHeaders());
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
    }),
  );
  // 다른 주소(Vercel)의 화면에서도 개발자 도구가 Server-Timing을 보여 주게
  app.use((_req, res, next) => {
    res.setHeader("Timing-Allow-Origin", origins.join(", "));
    next();
  });
  // 실습은 100kb. 🪄 반영 계획(apply_plan)·교재 쪽 글자(materials.pages)가 커서 늘린다
  app.use(express.json({ limit: "25mb" }));
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  // 한 사용자가 1분에 600번을 넘기면 429 (화면의 자동 저장·접속 표시를 넉넉히 허용하는 값)
  app.use("/api", rateLimit({ max: 600, windowMs: 60_000 }));
  app.use("/api/auth", createAuthRouter());
  app.use("/api/users", usersRouter);
  app.use("/api/access-requests", accessRequestsRouter);
  app.use("/api/subjects", subjectsRouter);
  app.use("/api/attempts", attemptsRouter);
  app.use("/api/quiz-states", quizStatesRouter);
  app.use("/api/marks", marksRouter);
  app.use("/api/notes", notesRouter);
  app.use("/api/my-quizzes", myQuizzesRouter);
  app.use("/api/admin", adminRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
