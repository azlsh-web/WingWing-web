/**
 * Gemini TTS — 글 한 문장을 쌤 목소리로 읽은 WAV를 만든다 (노트 듣기 🎧).
 *
 * 왜 서버에서 만드나: 브라우저 speechSynthesis는 기기마다 목소리가 달라(윈도 · 맥 · 안드로이드 · 아이폰) 쌤을 바꿔도 같은 목소리이고,
 *   사람마다 다른 소리를 듣는다. 효과음처럼 누구나 같은 소리를 듣게 서버가 한 번 만들어 Storage에 두고 모두에게 같은 파일을 준다.
 * - 키 · 로그 규칙은 gemini.ts와 같다: 키는 x-goog-api-key 헤더, 로그에는 상태 코드와 종류만(읽을 글은 찍지 않는다).
 * - 모델 ID는 GEMINI_TTS_MODEL로 바꿀 수 있다. 기본은 gemini-3.8-flash-lite-tts
 *   (2026-12-12 공식 문서: https://ai.google.dev/gemini-api/docs/generate-content/speech-generation — 한국어 지원, 24kHz 16bit 모노).
 * - 호출 모양: POST …/v1beta/models/{모델}:generateContent, 본문 { contents:[{parts:[{text, speech_metadata:{style}}]}],
 *   generationConfig:{ responseModalities:["AUDIO"], speechConfig:{ voiceConfig:{ voice } } } }. 답은 candidates[0].content.parts[0].inlineData(base64).
 * - 답이 WAV(RIFF)면 그대로, 머리 없는 PCM(L16)이면 WAV 머리를 붙인다 — 어느 쪽이 와도 브라우저 <audio>가 튼다.
 */
import { AiError, aiConfig } from "./gemini";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
export const DEFAULT_TTS_MODEL = "gemini-3.8-flash-lite-tts";
/** 한 문장 읽기에 쓰는 시간 상한 */
export const TTS_MS = 25_000;
const MODEL_ID = /^[a-z0-9][a-z0-9.-]{2,60}$/;

export function ttsModel(env: NodeJS.ProcessEnv = process.env): string {
  const model = env.GEMINI_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
  return MODEL_ID.test(model) ? model : DEFAULT_TTS_MODEL;
}

/** 한 번 읽기. voice = Gemini 기본 목소리 이름, style = 말투 지시(글에는 섞지 않는다 — 글은 그대로 읽힌다) */
export interface SpeechRequest {
  text: string;
  voice: string;
  style: string;
  signal?: AbortSignal;
}

type Answer = {
  candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

function kindOfStatus(status: number) {
  if (status === 429 || status === 503) return "busy" as const;
  if (status === 400 || status === 401 || status === 403 || status === 404) return "config" as const;
  return "failed" as const;
}

/** 16bit 모노 PCM에 44바이트 WAV 머리를 붙인다 */
export function pcmToWav(pcm: Buffer, sampleRate = 24_000): Buffer {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "ascii");
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVE", 8, "ascii");
  head.write("fmt ", 12, "ascii");
  head.writeUInt32LE(16, 16); // fmt 칸 길이
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // 모노
  head.writeUInt32LE(sampleRate, 24);
  head.writeUInt32LE(sampleRate * 2, 28); // 초당 바이트
  head.writeUInt16LE(2, 32); // 한 표본 바이트
  head.writeUInt16LE(16, 34); // 비트
  head.write("data", 36, "ascii");
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

/** mimeType의 rate=24000 같은 값 (없으면 24kHz — 문서의 기본값) */
const rateOf = (mime: string) => Number(/rate=(\d+)/i.exec(mime)?.[1]) || 24_000;

export async function synthesize(request: SpeechRequest, config = aiConfig()): Promise<Buffer> {
  if (!config) throw new AiError("config");
  const model = ttsModel();
  const control = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; control.abort(); }, TTS_MS);
  const onAbort = () => control.abort();
  request.signal?.addEventListener("abort", onAbort);
  try {
    let response: Response;
    try {
      response = await fetch(`${ENDPOINT}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": config.key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: request.text, speech_metadata: { style: request.style } }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: request.voice } } },
        }),
        signal: control.signal,
      });
    } catch {
      throw new AiError(timedOut ? "timeout" : "failed");
    }
    if (!response.ok) {
      const kind = kindOfStatus(response.status);
      console.error(`[TTS] 제공사 응답 status=${response.status} kind=${kind} model=${model}`);
      await response.body?.cancel().catch(() => undefined);
      throw new AiError(kind);
    }
    let answer: Answer;
    try {
      answer = (await response.json()) as Answer;
    } catch {
      throw new AiError(timedOut ? "timeout" : "failed");
    }
    if (answer.promptFeedback?.blockReason) throw new AiError("blocked");
    const inline = answer.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) throw new AiError("failed");
    const bytes = Buffer.from(inline.data, "base64");
    if (bytes.length < 64) throw new AiError("failed"); // 빈 소리는 소리가 아니다
    const mime = inline.mimeType ?? "";
    return bytes.subarray(0, 4).toString("ascii") === "RIFF" ? bytes : pcmToWav(bytes, rateOf(mime));
  } finally {
    clearTimeout(timer);
    request.signal?.removeEventListener("abort", onAbort);
  }
}
