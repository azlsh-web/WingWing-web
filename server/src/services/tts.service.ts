/**
 * 🎧 노트 듣기 — 쌤 목소리로 읽은 소리 (POST /api/tts).
 *
 * 문제: 브라우저 TTS는 기기 기본 목소리 하나뿐이라 딱쌤 · 다정쌤 · 야야쌤이 모두 같은 목소리이고, 기기마다 소리가 다르다.
 * 방법: 쌤마다 Gemini 기본 목소리 하나를 고정하고, 서버가 한 문장씩 만들어 Storage(비공개 버킷 tts)에 둔다.
 *       같은 쌤 · 같은 글이면 누가 듣든 같은 파일을 준다 — 효과음처럼 모두가 같은 소리를 듣고, 한 번 만든 문장은 다시 돈이 들지 않는다.
 * 순서: 입력 검사 → 서버 기억(최근 것) → Storage → (없으면) Gemini로 만들기 → Storage에 두기(실패해도 소리는 준다).
 * 읽을 글은 화면이 보낸다. 과목 권한을 따로 보지 않는 이유: 받는 것이 그 글을 읽은 소리뿐이라 새로 알게 되는 것이 없다.
 *   대신 비용은 막는다: 로그인 · 승인 · limits.tts(1분 횟수) · 글 길이 상한.
 */
import { createHash } from "node:crypto";
import { getSupabase } from "../config/supabase";
import HttpError from "../utils/httpError";
import { aiConfig, type AiFailure } from "../utils/gemini";
import { objectBody, oneOf, textField } from "../utils/input";
import { synthesize, ttsModel } from "../utils/tts";

/** 한 번에 읽는 글자 상한 — 화면은 한 문장씩 보낸다 */
export const MAX_TTS_TEXT = 400;
export const TTS_BUCKET = "tts";

/**
 * 쌤 → Gemini 기본 목소리 (이름 · 성격은 문서의 목소리 표). 바꾸면 그 쌤의 소리를 모두 새로 만든다(열쇠에 목소리가 들어간다).
 * - 딱쌤: 짧고 또렷한 존댓말 → Kore(Firm)
 * - 다정쌤: 묻고 기다리는 다정한 존댓말 → Sulafat(Warm)
 * - 야야쌤: 친구 반말 → Puck(Upbeat)
 */
export const TEACHER_VOICES = {
  ttak: { voice: "Kore", style: "또렷하고 차분하게, 핵심을 짚어 주는 선생님처럼" },
  dajeong: { voice: "Sulafat", style: "따뜻하고 다정하게, 조금 천천히 설명해 주듯이" },
  yaya: { voice: "Puck", style: "친구에게 말하듯 밝고 편하게, 신나게" },
} as const;
export type Teacher = keyof typeof TEACHER_VOICES;
const TEACHERS = Object.keys(TEACHER_VOICES) as Teacher[];
/**
 * ⚙️ 설정에서 직접 고를 수 있는 목소리 (화면의 notes/ttsVoices.ts와 같은 목록). 안 고르면 쌤 목소리.
 * 고른 목소리에도 말투(style)는 그 쌤의 것을 쓴다 — 야야쌤 글은 다른 목소리로도 반말 · 밝은 말투로 읽힌다.
 * 목록 밖 이름은 400: 이름이 요청 본문을 거쳐 제공사로 가므로 정해 둔 값만 보낸다.
 */
export const SPEAKERS = ["Kore", "Sulafat", "Puck", "Charon", "Aoede", "Leda", "Achird", "Iapetus", "Vindemiatrix", "Fenrir"] as const;
export type Speaker = (typeof SPEAKERS)[number];

export const TTS_NOT_READY = "쌤 목소리는 아직 준비 중이에요.";
export const TTS_FAILURE: Record<AiFailure, { status: number; message: string }> = {
  timeout: { status: 504, message: "목소리를 만드는 데 너무 오래 걸려요." },
  busy: { status: 503, message: "지금은 목소리를 만들 수 없어요. 잠시 뒤 다시 해 주세요." },
  blocked: { status: 422, message: "이 글은 목소리로 읽을 수 없어요." },
  config: { status: 503, message: TTS_NOT_READY },
  failed: { status: 502, message: "목소리를 만들지 못했어요." },
};

const FIELDS = new Set(["text", "voice", "speaker"]);
export function parseTts(body: unknown): { text: string; teacher: Teacher; speaker: Speaker } {
  const input = objectBody(body);
  for (const key of Object.keys(input)) if (!FIELDS.has(key)) throw new HttpError(400, `'${key}' 칸은 받지 않습니다.`);
  const text = textField(input.text, "text", true, MAX_TTS_TEXT).replace(/\s+/g, " ");
  const teacher = oneOf(input.voice, "voice", TEACHERS);
  const speaker = input.speaker === undefined || input.speaker === null ? TEACHER_VOICES[teacher].voice : oneOf(input.speaker, "speaker", SPEAKERS);
  return { text, teacher, speaker };
}

/** 같은 모델 · 목소리 · 말투 · 글이면 같은 열쇠 → 같은 파일 (누가 듣든) */
export function ttsKey(text: string, teacher: Teacher, speaker: Speaker = TEACHER_VOICES[teacher].voice, model = ttsModel()): string {
  const { style } = TEACHER_VOICES[teacher];
  const hash = createHash("sha256").update(JSON.stringify([model, speaker, style, text])).digest("hex");
  return `${model}/${teacher}/${speaker}/${hash}.wav`;
}

// 서버 기억: 막 만든 · 받은 소리 (같은 단원을 여러 사람이 들을 때 Storage까지 가지 않게). 오래된 것부터 버린다
const MEMORY_MAX = 80;
const memory = new Map<string, Buffer>();
const remember = (key: string, wav: Buffer) => {
  memory.delete(key);
  memory.set(key, wav);
  while (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value as string);
};
/** 같은 문장을 동시에 부탁하면(미리 받기 + 재생) 한 번만 만든다 */
const making = new Map<string, Promise<Buffer>>();
export function clearTtsMemory() {
  memory.clear();
  making.clear();
}

async function fromStorage(key: string): Promise<Buffer | null> {
  try {
    const { data, error } = await getSupabase().storage.from(TTS_BUCKET).download(key);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  } catch {
    return null;
  }
}
async function toStorage(key: string, wav: Buffer) {
  try {
    const { error } = await getSupabase().storage.from(TTS_BUCKET).upload(key, wav, { contentType: "audio/wav", upsert: true });
    if (error) console.error("[TTS] 저장 실패", error.message);
  } catch (e) {
    console.error("[TTS] 저장 실패", e instanceof Error ? e.name : "unknown");
  }
}

/** 소리(WAV)와 어디서 왔는지(hit = 이미 있던 것) */
export async function speech(body: unknown): Promise<{ wav: Buffer; cached: boolean }> {
  const { text, teacher, speaker } = parseTts(body);
  // 키가 없으면 Storage도 보지 않는다 — 화면은 바로 브라우저 목소리로
  if (!aiConfig()) throw new HttpError(503, TTS_NOT_READY);
  const key = ttsKey(text, teacher, speaker);
  const known = memory.get(key);
  if (known) { remember(key, known); return { wav: known, cached: true }; }
  const pending = making.get(key);
  if (pending) return { wav: await pending, cached: true };
  const job = (async () => {
    const stored = await fromStorage(key);
    if (stored) return { wav: stored, cached: true };
    const wav = await synthesize({ text, voice: speaker, style: TEACHER_VOICES[teacher].style });
    await toStorage(key, wav);
    return { wav, cached: false };
  })();
  making.set(key, job.then((r) => r.wav));
  making.get(key)!.catch(() => undefined); // 기다리는 쪽이 없을 때 처리되지 않은 거절로 남지 않게
  try {
    const result = await job;
    remember(key, result.wav);
    return result;
  } finally {
    making.delete(key);
  }
}
