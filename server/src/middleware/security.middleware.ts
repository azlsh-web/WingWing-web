import type { NextFunction, Request, RequestHandler, Response } from "express";
import HttpError from "../utils/httpError";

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
  /** 무엇으로 셀지 (기본: 토큰 앞부분, 없으면 IP) */
  key?: (req: Request) => string;
}

/** 토큰이 있으면 토큰으로, 없으면 IP로 (app.set("trust proxy")가 있어야 Render 뒤에서 진짜 IP) */
const tokenOrIp = (req: Request) => {
  const auth = req.header("authorization");
  return auth ? `t:${auth.slice(-24)}` : `ip:${req.ip ?? "unknown"}`;
};
/** IP로만 센다 — 가짜 토큰을 바꿔 가며 보내 토큰별 제한을 피하는 것을 막는다 */
export const byIp = (req: Request) => `ip:${req.ip ?? "unknown"}`;

/**
 * 같은 사용자(토큰 앞부분, 없으면 IP)가 짧은 시간에 너무 많이 부르면 429.
 * 메모리에 세므로 서버가 하나일 때만 정확하다. Render 무료 한 대 기준이라 이걸로 충분하다.
 */
export function rateLimit({ max, windowMs, now = Date.now, key: keyOf = tokenOrIp }: RateLimitOptions): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const t = now();
    const key = keyOf(req);
    let slot = hits.get(key);
    if (!slot || slot.resetAt <= t) {
      slot = { count: 0, resetAt: t + windowMs };
      hits.set(key, slot);
    }
    slot.count += 1;
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - slot.count)));
    if (slot.count > max) {
      // 직접 응답하지 않고 공용 오류 처리기로 넘긴다 — 429도 다른 오류와 같은 틀({ success, message, error })로. Retry-After는 처리기가 붙인다
      next(Object.assign(new HttpError(429, "요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요."), { retryAfter: Math.ceil((slot.resetAt - t) / 1000) }));
      return;
    }
    // 오래된 칸이 쌓이지 않게 가끔 치운다
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    next();
  };
}

/**
 * 민감한 경로에 붙이는 정해 둔 제한. 새 민감 경로는 직접 짜지 말고 여기 하나를 골라 붙인다 (docs/SECURITY.md).
 * - upload: 업로드 URL 발급 (그림 붙여넣기를 여러 번 해도 넉넉하게, 자동 반복은 막게)
 * - request: 만들기 신청처럼 사람이 몇 번만 하는 일
 * - save: 화면이 알아서 저장하는 작은 기록(▶ 이어서). 문제를 넘길 때마다 오지만 화면이 1초씩 묶어 보낸다 — 자동 반복만 막게
 * - ask: AI에게 물어보기. 부를 때마다 토큰 요금이 드는 일이라 따로 좁힌다. 하루 횟수(요금제)는 DB에 세고, 이건 1분 안의 연속 호출만 막는다.
 *        request(10분 5번)를 쓰지 않는 이유: 한 문제에 두세 번 이어 묻고 다음 문제로 가는 것이 보통이라 10분 5번이면 정상 사용이 막힌다
 * - pay: 결제 주문 만들기. 사람이 요금제를 고르고 버튼을 누르는 일 — 한 번에 주문 줄이 하나씩 생기므로 자동 반복을 막는다
 * - tts: 🎧 쌤 목소리 한 문장. 듣는 동안 문장마다(다음 문장 미리 받기 포함) 오므로 2배속에서도 넉넉하게, 자동 반복은 막게.
 *        이미 만든 문장은 Storage에서 주지만, 새 글을 계속 보내면 매번 요금이 들어 상한을 둔다
 * - webhook: 로그인 없이 열린 결제 웹훅. 부를 때마다 결제사에 조회 요청이 한 번 나가므로 IP마다 센다
 */
export const limits = {
  upload: rateLimit({ max: 120, windowMs: 10 * 60_000 }),
  request: rateLimit({ max: 5, windowMs: 10 * 60_000 }),
  // 이메일로 사람 넣기(함께 만드는 사람 · 그룹) — 이메일을 바꿔 가며 누가 가입했는지 훑지 못하게
  invite: rateLimit({ max: 30, windowMs: 10 * 60_000 }),
  save: rateLimit({ max: 60, windowMs: 60_000 }),
  ask: rateLimit({ max: 10, windowMs: 60_000 }),
  pay: rateLimit({ max: 10, windowMs: 10 * 60_000 }),
  tts: rateLimit({ max: 90, windowMs: 60_000 }),
  webhook: rateLimit({ max: 120, windowMs: 60_000, key: byIp }),
};

/**
 * 실패 잠금 (무차별 대입 방어): 실패할 때만 fail(), 성공하면 succeed()로 지운다. max번 실패하면 lockMs 동안 check()가 429.
 * 전체 요청 수와 따로 세는 이유: 무차별 대입은 "성공하지 못한 시도"가 쌓이는 것이다.
 */
export function failureLock({ max, lockMs, now = Date.now }: { max: number; lockMs: number; now?: () => number }) {
  const fails = new Map<string, { count: number; resetAt: number }>();
  const live = (key: string) => {
    const slot = fails.get(key);
    if (slot && slot.resetAt <= now()) fails.delete(key);
    return fails.get(key);
  };
  return {
    /** 잠겼으면 429 HttpError를 던진다 — 확인(비싼 일)을 하기 전에 부른다 */
    check(key: string) {
      const slot = live(key);
      if (slot && slot.count >= max)
        throw Object.assign(new HttpError(429, "실패가 너무 많아 잠시 막았어요. 잠시 뒤에 다시 해 주세요."), {
          retryAfter: Math.max(1, Math.ceil((slot.resetAt - now()) / 1000)),
        });
    },
    fail(key: string) {
      const slot = live(key) ?? { count: 0, resetAt: now() + lockMs };
      slot.count += 1;
      fails.set(key, slot);
      if (fails.size > 5000) for (const [k, v] of fails) if (v.resetAt <= now()) fails.delete(k);
    },
    succeed(key: string) {
      fails.delete(key);
    },
  };
}
