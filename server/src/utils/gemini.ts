/**
 * Gemini API를 서버에서 부른다 (11주차 "서버를 거치는 AI 요청"). 브라우저 → 우리 서버 → Google → 우리 서버 → 브라우저.
 *
 * - 키는 서버 환경 변수 GEMINI_API_KEY에만 있다. 화면 코드(VITE_*)에는 넣지 않는다 — 넣으면 누구나 꺼내 우리 한도로 쓴다.
 * - 모델 ID는 GEMINI_MODEL로 바꿀 수 있다. 기본은 무료 등급이 있는 gemini-3.5-flash-lite
 *   (2026-12-11 공식 문서: https://aistudio.google.com/docs/models · https://aistudio.google.com/docs/pricing).
 * - 공식 SDK(@google/genai) 대신 fetch를 쓴다: 부르는 주소가 하나(streamGenerateContent)뿐이고 Node 24에 fetch가 들어 있다.
 *   패키지를 하나 더하면 그 패키지와 그 아래 패키지들까지 취약점 점검(npm audit) 대상이 는다 (이 서버는 의존성 4개로 버틴다 — security.middleware.ts).
 * - 호출 모양: https://aistudio.google.com/api-reference/generate-content/stream-generate-content
 *   POST …/v1beta/models/{모델}:streamGenerateContent?alt=sse, 본문 { systemInstruction, contents, generationConfig }.
 *   키는 주소(?key=)가 아니라 x-goog-api-key 헤더로 보낸다 — 주소에 넣으면 오류 글 · 로그에 키가 남을 수 있다.
 * - temperature는 보내지 않는다: 3.6 Flash부터 무시되고 앞으로 400이 된다고 문서에 적혀 있다.
 * - 로그에는 상태 코드와 종류만 남긴다. 질문 · 답 · 키는 찍지 않는다.
 */

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
/** 첫 조각을 이만큼 기다린다. 넘으면 끊는다 — 화면은 원래 해설을 그대로 두고 "잠시 뒤 다시"를 보여 준다 */
export const FIRST_CHUNK_MS = 20_000;
/** 답 전체에 쓰는 시간 상한 */
export const TOTAL_MS = 45_000;

export type AiFailure = "timeout" | "busy" | "blocked" | "config" | "failed";
/** 제공사 오류를 종류로만 옮긴다. 원문(영문 메시지 · 요청 정보)은 사용자에게 가지 않는다 */
export class AiError extends Error {
  kind: AiFailure;
  constructor(kind: AiFailure) {
    super(`AI ${kind}`);
    this.name = "AiError";
    this.kind = kind;
  }
}

const MODEL_ID = /^[a-z0-9][a-z0-9.-]{2,60}$/;

/** 키와 모델. 키가 없으면 null — 기능은 "준비 중"이고 서버는 503을 준다 */
export function aiConfig(env: NodeJS.ProcessEnv = process.env): { key: string; model: string } | null {
  const key = env.GEMINI_API_KEY?.trim();
  if (!key || key.includes("replace_with")) return null;
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  // 모델 이름은 주소의 일부가 된다 — 모델 ID 모양이 아니면 기본값으로
  return { key, model: MODEL_ID.test(model) ? model : DEFAULT_MODEL };
}

export interface AiRequest {
  /** 작업 지시 — 무엇을 어떻게 답하라 */
  system: string;
  /** 입력 자료와 질문 — 지시와 섞지 않고 따로 준다 */
  parts: string[];
  /** 답 길이 상한(토큰). 생각 토큰도 여기에 든다 */
  maxOutputTokens: number;
  /** 사용자가 화면을 닫았을 때 끊는 신호 */
  signal?: AbortSignal;
}

type Chunk = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};
/** 답이 막힌 종료 이유 (https://aistudio.google.com/api-reference/generate-content 의 finishReason) */
const BLOCKED = new Set(["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "LANGUAGE"]);

function kindOfStatus(status: number): AiFailure {
  if (status === 429 || status === 503) return "busy"; // 한도 초과 · 제공사 과부하 — 잠시 뒤 다시
  if (status === 400 || status === 401 || status === 403 || status === 404) return "config"; // 키 · 모델 ID · 요청 모양이 틀림 — 우리가 고칠 일
  return "failed";
}

/** 답을 조각으로 흘려 준다. 실패는 AiError 하나로만 나간다 */
export async function* streamAnswer(request: AiRequest, config = aiConfig()): AsyncGenerator<string, void, void> {
  if (!config) throw new AiError("config");
  const control = new AbortController();
  let timedOut = false;
  const stop = () => { timedOut = true; control.abort(); };
  let first: NodeJS.Timeout | undefined = setTimeout(stop, FIRST_CHUNK_MS);
  const total = setTimeout(stop, TOTAL_MS);
  const onAbort = () => control.abort();
  request.signal?.addEventListener("abort", onAbort);
  try {
    let response: Response;
    try {
      response = await fetch(`${ENDPOINT}/${config.model}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": config.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: "user", parts: request.parts.map((text) => ({ text })) }],
          generationConfig: { maxOutputTokens: request.maxOutputTokens },
        }),
        signal: control.signal,
      });
    } catch {
      throw new AiError(timedOut ? "timeout" : "failed");
    }
    if (!response.ok || !response.body) {
      const kind = kindOfStatus(response.status);
      // 무엇이 틀렸는지는 서버 로그에서 본다(상태 코드만). 응답 본문은 버린다
      console.error(`[AI] 제공사 응답 status=${response.status} kind=${kind} model=${config.model}`);
      await response.body?.cancel().catch(() => undefined);
      throw new AiError(kind);
    }
    const decoder = new TextDecoder();
    let buffer = "";
    let gave = false;
    try {
      for await (const bytes of response.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(bytes, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const text = textOfLine(line);
          if (!text) continue;
          if (first) { clearTimeout(first); first = undefined; }
          gave = true;
          yield text;
        }
      }
      const rest = textOfLine(buffer);
      if (rest) { gave = true; yield rest; }
    } catch (e) {
      if (e instanceof AiError) throw e;
      throw new AiError(timedOut ? "timeout" : "failed");
    }
    if (!gave) throw new AiError("failed"); // 빈 답은 답이 아니다
  } finally {
    if (first) clearTimeout(first);
    clearTimeout(total);
    request.signal?.removeEventListener("abort", onAbort);
  }
}

/** SSE 한 줄("data: {…}")에서 답 글자만 꺼낸다. 형식이 다른 줄은 버린다. 막힌 답이면 AiError */
function textOfLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return "";
  let chunk: Chunk;
  try {
    chunk = JSON.parse(trimmed.slice(5)) as Chunk;
  } catch {
    return "";
  }
  if (chunk.promptFeedback?.blockReason) throw new AiError("blocked");
  const candidate = chunk.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("");
  if (!text && candidate?.finishReason && BLOCKED.has(candidate.finishReason)) throw new AiError("blocked");
  return text;
}
