import type { Request, RequestHandler } from "express";

/**
 * 요청 한 줄 로그 (6주차 "로깅 미들웨어", 8주차 "요청 로그 · 모니터링").
 * 문제: 오류(500)만 기록돼, "느리다 · 안 된다"는 말을 들어도 어떤 요청이 언제 얼마나 걸렸는지 Render 로그에 남지 않았다.
 * 남기는 것: 메서드 · 경로 · 상태 코드 · 걸린 시간 · 사용자 id. 이 다섯 가지뿐이다.
 * 남기지 않는 것: 본문 · 헤더(로그인 증표) · 쿼리 값 (docs/SECURITY.md 3번). 경로 안의 이메일 · 긴 글자도 가린다.
 */
const SAFE_SEGMENT = /^[A-Za-z0-9_-]{1,40}$/;

/** 쿼리(? 뒤)는 버리고, 경로 조각은 ID · 짧은 영문만 남긴다 — `/api/users/invites/a%40b.c` → `/api/users/invites/:x` */
export function safePath(originalUrl: string): string {
  const path = originalUrl.split("?")[0] ?? "";
  return path
    .split("/")
    .slice(0, 12)
    .map((seg) => (seg === "" || SAFE_SEGMENT.test(seg) ? seg : ":x"))
    .join("/");
}

export default function requestLog(write: (line: string) => void = (line) => console.log(line)): RequestHandler {
  return (req: Request, res, next) => {
    // 사전 요청(OPTIONS)과 깨우기 · 상태 확인(/health)은 몇 초마다 와서 진짜 요청을 가린다
    if (req.method === "OPTIONS" || req.path === "/health") return next();
    const started = performance.now();
    res.on("finish", () => {
      // req.auth는 로그인 확인이 끝난 뒤에 생긴다 → 응답이 나갈 때 읽는다. 확인 전에 끝난 요청(401 등)은 "-"
      const who = req.auth?.id ?? "-";
      write(`[req] ${req.method} ${safePath(req.originalUrl)} ${res.statusCode} ${Math.round(performance.now() - started)}ms user=${who}`);
    });
    next();
  };
}
