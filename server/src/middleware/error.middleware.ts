import type { ErrorRequestHandler } from "express";
import HttpError from "../utils/httpError";

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express는 인자 4개로 오류 처리기를 구분한다
const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  const error =
    err instanceof Error ? err : new Error("서버 오류가 발생했습니다.");
  // express.json()의 깨진 JSON·너무 큰 본문은 status 400·413을 갖는다
  const status =
    "statusCode" in error && typeof error.statusCode === "number"
      ? error.statusCode
      : "status" in error && typeof error.status === "number"
        ? error.status
        : 500;
  if ("retryAfter" in error && typeof error.retryAfter === "number") res.set("Retry-After", String(error.retryAfter));
  // 우리가 일부러 만든 오류(HttpError)·4xx만 문구를 그대로 보낸다. 예상 못 한 500은 원문(DB·라이브러리 내부 정보)을 숨기고 서버 로그에만 남긴다
  const expose = error instanceof HttpError || status < 500;
  if (!expose) console.error("[Server]", req.method, req.path, error.stack ?? error.message);
  const message = expose ? error.message : "서버 오류가 발생했습니다.";
  res.status(status).json({
    success: false,
    message,
    error: { message },
  });
};
export default errorHandler;
