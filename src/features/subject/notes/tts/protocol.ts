/** 🎧 화면 ↔ 목소리 worker가 주고받는 말 (tts.worker.ts · modelVoice.ts) */

/** 모델 파일이 있는 곳. 기본은 공개 저장소(Hugging Face) — 우리 Storage로 옮기면 VITE_TTS_MODEL_URL로 바꾼다 */
export const DEFAULT_MODEL_BASE = 'https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/main';
/** 받을 파일 (worker가 하나 받을 때마다 진행을 알린다) — 합쳐 약 400MB */
export const MODEL_FILES = ['tts.json', 'unicode_indexer.json', 'duration_predictor.onnx', 'text_encoder.onnx', 'vector_estimator.onnx', 'vocoder.onnx'] as const;
/** 잡음 걷어내기 횟수. 많을수록 깨끗하지만 문장마다 느려진다 — 듣는 동안 다음 문장을 미리 만들 수 있을 만큼 */
export const STEPS = 4;

export type ToWorker =
  | { type: 'load'; base: string }
  | { type: 'speak'; id: number; text: string; voice: string };
export type FromWorker =
  | { type: 'progress'; done: number; total: number }
  | { type: 'ready' }
  | { type: 'failed' }
  | { type: 'done'; id: number; wav: ArrayBuffer }
  | { type: 'error'; id: number };
