import type { RequestHandler } from "express";
import * as tts from "../services/tts.service";
import HttpError from "../utils/httpError";
import { AiError } from "../utils/gemini";

/**
 * POST /api/tts — 쌤 목소리로 읽은 한 문장 (audio/wav). 실패는 보통의 JSON 오류 — 화면은 그 문장을 브라우저 목소리로 읽는다.
 * X-TTS-Cache: hit(이미 있던 소리) · miss(방금 만든 소리) — 개발자 도구에서 비용이 든 요청을 가려 보게.
 */
export const speak: RequestHandler = async (req, res, next) => {
  try {
    const { wav, cached } = await tts.speech(req.body);
    res.status(200).set({
      "Content-Type": "audio/wav",
      "Content-Length": String(wav.length),
      // 같은 글은 늘 같은 소리 — 브라우저가 잠시 기억해도 된다. 로그인한 사람의 것이라 중간 서버에는 두지 않는다
      "Cache-Control": "private, max-age=86400",
      "X-TTS-Cache": cached ? "hit" : "miss",
    });
    res.end(wav);
  } catch (error) {
    if (error instanceof AiError) {
      const failure = tts.TTS_FAILURE[error.kind];
      next(new HttpError(failure.status, failure.message));
      return;
    }
    next(error);
  }
};
