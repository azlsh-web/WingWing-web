import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * 보안 기본값 (수업 12주차 "Test / Security / Quality" 대비).
 * 의존성(helmet 등)을 늘리지 않고 꼭 필요한 헤더와 요청 제한만 직접 둔다.
 */

/** 브라우저가 응답을 멋대로 해석하거나 다른 사이트 안에 끼워 넣는 것을 막는 헤더 */
export function securityHeaders(): RequestHandler {
  const production = process.env.NODE_ENV === "production";
  return (_req: Request, res: Response, next: NextFunction) => {
    res.removeHeader("X-Powered-By"); // 서버가 Express인 걸 굳이 알리지 않는다
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    // API는 JSON만 돌려주므로 어떤 자원도 불러오지 못하게 막는다
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    if (production) res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    next();
  };
}

export interface RateLimitOptions {
  /** 한 창(window) 안에서 허용할 요청 수 */
  max: number;
  /** 창 길이(밀리초) */
  windowMs: number;
  /** 테스트에서 시간을 바꿔 끼우려고 열어 둔 현재 시각 함수 */
  now?: () => number;
}

/**
 * 같은 사용자(토큰 앞부분, 없으면 IP)가 짧은 시간에 너무 많이 부르면 429.
 * 메모리에 세므로 서버가 하나일 때만 정확하다. Render 무료 한 대 기준이라 이걸로 충분하다.
 */
export function rateLimit({ max, windowMs, now = Date.now }: RateLimitOptions): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const t = now();
    const auth = req.header("authorization");
    const key = auth ? `t:${auth.slice(-24)}` : `ip:${req.ip ?? "unknown"}`;
    let slot = hits.get(key);
    if (!slot || slot.resetAt <= t) {
      slot = { count: 0, resetAt: t + windowMs };
      hits.set(key, slot);
    }
    slot.count += 1;
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - slot.count)));
    if (slot.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((slot.resetAt - t) / 1000)));
      res.status(429).json({ message: "요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요." });
      return;
    }
    // 오래된 칸이 쌓이지 않게 가끔 치운다
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    next();
  };
}
