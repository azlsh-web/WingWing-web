import type { RequestHandler, Response } from "express";
import * as ask from "../services/ask.service";
import HttpError from "../utils/httpError";
import { AiError, streamAnswer } from "../utils/gemini";

/**
 * POST /api/quizzes/:quizId/ask — 답을 조금씩 흘려 보낸다 (11주차 "응답 스트리밍 · SSE").
 * 왜 흘려 보내나: 여섯 문장짜리 답도 다 만들어지려면 몇 초가 걸린다. 다 될 때까지 빈칸이면 멈춘 것처럼 보인다.
 *
 * 응답은 두 가지 중 하나다:
 *  - 첫 조각을 받기 전에 실패 → 보통의 JSON 오류(400 · 404 · 409 · 429 · 503 …). 화면의 오류 처리가 그대로 쓰인다
 *  - 첫 조각을 받음 → 200 text/event-stream:  event: delta {text} … → event: done {remaining, limit, grounded, sourceBlockIds}
 *    도중에 끊기면 event: error {message} (제공사 원문이 아니라 정해 둔 쉬운 안내)
 * 횟수: AI를 부르기 직전에 세고(동시에 눌러도 한도를 넘지 않게), 답을 끝까지 주지 못했으면 돌려준다.
 *       사용자가 스스로 창을 닫은 것은 돌려주지 않는다 — 답을 거의 다 읽고 닫아 횟수를 아끼는 길이 된다.
 */
const send = (res: Response, event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

export const askQuiz: RequestHandler = async (req, res, next) => {
  let plan: ask.AskPlan | undefined;
  let taken: ask.Taken | undefined;
  let locked = false;
  const gone = new AbortController();
  let finished = false;
  res.on("close", () => { if (!finished) gone.abort(); });
  try {
    plan = await ask.prepareAsk(req.params.quizId as string, req.body, req.auth!);
    ask.beginAsk(plan.userId);
    locked = true;
    taken = await ask.takeUse(plan.userId, plan.limit);
    const stream = streamAnswer({ system: plan.system, parts: plan.parts, maxOutputTokens: ask.MAX_OUTPUT_TOKENS, signal: gone.signal });
    // 첫 조각까지 기다린 뒤에 200을 보낸다 — 그 전에 실패하면 보통의 오류 응답으로 나갈 수 있다
    const first = await stream.next();
    res.status(200).set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform", // 중간 서버가 모았다가 한꺼번에 보내지 않게
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    if (!first.done) send(res, "delta", { text: first.value });
    for await (const text of stream) send(res, "delta", { text });
    send(res, "done", { remaining: Math.max(0, plan.limit - taken.used), limit: plan.limit, grounded: plan.grounded, sourceBlockIds: plan.sourceBlockIds });
    finished = true;
    res.end();
  } catch (error) {
    finished = true;
    // 사용자가 창을 닫아 끊긴 것(gone)은 실패가 아니다 — 횟수를 돌려주지 않는다
    if (taken && plan && !gone.signal.aborted) await ask.returnUse(plan.userId, taken);
    const failure = error instanceof AiError ? ask.FAILURE[error.kind] : null;
    if (res.headersSent) {
      // 이미 흘려 보내던 중: 상태 코드는 못 바꾼다 → 오류 이벤트로 알린다. 화면은 원래 해설을 그대로 두고 "다시 묻기"를 보여 준다
      if (!res.writableEnded) {
        send(res, "error", { message: (failure ?? ask.FAILURE.failed).message });
        res.end();
      }
      if (!failure) console.error("[AI] 답을 보내던 중 오류", error instanceof Error ? error.name : "unknown");
      return;
    }
    next(failure ? new HttpError(failure.status, failure.message) : error);
  } finally {
    if (locked && plan) ask.endAsk(plan.userId);
  }
};
