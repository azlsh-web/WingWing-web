/** 🎧 화면 ↔ 목소리 worker가 주고받는 말 (tts.worker.ts · ttsGpu.worker.ts · modelVoice.ts) */

/** 모델 파일이 있는 곳. 기본은 공개 저장소(Hugging Face) — 우리 Storage로 옮기면 VITE_TTS_MODEL_URL로 바꾼다 */
export const DEFAULT_MODEL_BASE = 'https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/main';
/** 받을 파일 (worker가 하나 받을 때마다 진행을 알린다) — 합쳐 약 400MB */
export const MODEL_FILES = ['tts.json', 'unicode_indexer.json', 'duration_predictor.onnx', 'text_encoder.onnx', 'vector_estimator.onnx', 'vocoder.onnx'] as const;
/**
 * 목소리 파일(voice_styles/<id>.json, 하나에 약 290KB) — ⚙️ 받기 때 모델과 함께 10개를 다 받는다.
 * 안 받으면 받던 화면에서 들어 본 목소리만 남아 다른 쌤 · 다른 목소리가 기기 목소리로 나왔다(사용자 2026-12-12 "다정쌤만 되는").
 * ttsVoices.ts의 SPEAKERS와 같은 목록이어야 한다(ttsAudio.test.ts가 지킨다).
 */
export const VOICE_STYLES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'] as const;
/** 잡음 걷어내기 횟수. 많을수록 깨끗하지만 문장마다 느려진다 — 듣는 동안 다음 문장을 미리 만들 수 있을 만큼 */
export const STEPS = 4;

/** 받은 모델을 두는 Cache Storage 이름 (worker가 넣고, ⚙️ 지우기가 지운다) */
export const MODEL_CACHE = 'wingwing-tts-supertonic3-v1';

export type ToWorker =
  /** download = false면 받아 둔 것만 쓴다 — 🎧는 절대 받지 않는다(⚙️에서만 받는다, 사용자 2026-12-12) */
  | { type: 'load'; base: string; download: boolean }
  | { type: 'speak'; id: number; text: string; voice: string };
export type FromWorker =
  | { type: 'progress'; done: number; total: number }
  | { type: 'ready'; backend: 'wasm' | 'webgpu' }
  /** WebGPU worker만: on = 지금부터 멈추지 않는지 지켜봐 달라(어댑터 · 세션 만들기) */
  | { type: 'gpu-watch'; on: boolean }
  /** WebGPU로는 안 된다 — 화면 쪽이 wasm worker로 바꾼다. remember = 이 기기에서는 다시 해 보지 않는다 */
  | { type: 'gpu-failed'; reason: string; remember: boolean }
  /** 받아 둔 모델이 없다 (download = false로 불렀을 때) */
  | { type: 'missing' }
  | { type: 'failed' }
  /** 받은 파일을 이 브라우저에 두지 못했다(저장 공간 등) — 이번에는 쓰지만 다음에 열면 없다. ⚙️는 지우기 대신 받기를 다시 보인다 */
  | { type: 'unsaved'; path: string; reason: string }
  | { type: 'done'; id: number; wav: ArrayBuffer }
  | { type: 'error'; id: number };
