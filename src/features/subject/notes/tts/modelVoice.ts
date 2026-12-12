/**
 * 🎧 쌤 목소리 — 브라우저 안의 Supertonic 모델(tts.worker.ts)에 한 문장씩 맡긴다. API · 서버를 거치지 않는다.
 * - 모델은 🎧를 처음 누를 때 받기 시작한다(약 400MB, 한 번 받으면 이 브라우저에 남는다). 사이트를 여는 것만으로는 받지 않는다.
 * - 받는 동안 · 받지 못한 기기에서는 speak가 거절된다 → 듣기는 그 문장을 브라우저 목소리로 읽는다.
 * - worker를 못 만드는 곳(아주 옛 브라우저 · 테스트)에서는 늘 거절.
 */
import { DEFAULT_MODEL_BASE, type FromWorker, type ToWorker } from './protocol';

export type ModelState = 'idle' | 'loading' | 'ready' | 'failed';

let worker: Worker | null = null;
let state: ModelState = 'idle';
let nextId = 1;
const waiting = new Map<number, { ok: (b: Blob) => void; no: (e: Error) => void }>();
const listeners = new Set<(s: ModelState) => void>();

function set(s: ModelState) {
  state = s;
  listeners.forEach((f) => f(s));
}
export const modelState = () => state;
/** 상태가 바뀔 때 알림 (⚙️에서 받는 중을 그리려고) */
export function onModelState(f: (s: ModelState) => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

const send = (m: ToWorker) => worker?.postMessage(m);

/** 모델 받기 시작 (이미 받았거나 받는 중이면 아무것도 안 한다). 실패했으면 다시 해 본다 */
export function warmModel() {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') { set('failed'); return; }
  if (state === 'loading' || state === 'ready') return;
  if (!worker) {
    try {
      worker = new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      set('failed');
      return;
    }
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === 'ready') set('ready');
      else if (m.type === 'failed') set('failed');
      else if (m.type === 'done') { waiting.get(m.id)?.ok(new Blob([m.wav], { type: 'audio/wav' })); waiting.delete(m.id); }
      else if (m.type === 'error') { waiting.get(m.id)?.no(new Error('목소리를 만들지 못했어요.')); waiting.delete(m.id); }
    };
    worker.onerror = () => {
      set('failed');
      for (const w of waiting.values()) w.no(new Error('목소리 worker가 멈췄어요.'));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  }
  set('loading');
  send({ type: 'load', base: (import.meta.env.VITE_TTS_MODEL_URL as string | undefined)?.trim() || DEFAULT_MODEL_BASE });
}

/** 한 문장을 그 목소리(F1~F5 · M1~M5)로. 모델이 아직 준비되지 않았으면 바로 거절 — 기다리게 하지 않는다 */
export function speakWithModel(text: string, voice: string): Promise<Blob> {
  if (state !== 'ready' || !worker) return Promise.reject(new Error('모델이 아직 준비되지 않았어요.'));
  const id = nextId++;
  return new Promise<Blob>((ok, no) => {
    waiting.set(id, { ok, no });
    send({ type: 'speak', id, text, voice });
  });
}
