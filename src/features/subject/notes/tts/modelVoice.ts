/**
 * 🎧 쌤 목소리 — 브라우저 안의 Supertonic 모델(tts.worker.ts)에 한 문장씩 맡긴다. API · 서버를 거치지 않는다.
 * - 모델(약 400MB)은 ⚙️ 🎧 목소리에서 "받기"를 누를 때만 받는다(사용자 2026-12-12). 한 번 받으면 이 브라우저에 남는다.
 * - 🎧는 받지 않는다: 받아 둔 모델이 있으면 꺼내 쓰고(useModel), 없으면 speak가 거절돼 듣기가 기기 목소리로 읽는다.
 * - worker를 못 만드는 곳(아주 옛 브라우저 · 테스트)에서는 늘 거절.
 */
import { DEFAULT_MODEL_BASE, MODEL_CACHE, type FromWorker, type ToWorker } from './protocol';

/** idle = 아직 안 깨움, missing = 받아 둔 모델 없음, loading = 받는 중이거나 꺼내는 중, ready = 쓸 수 있음, failed = 받기 · 꺼내기 실패 */
export type ModelState = 'idle' | 'missing' | 'loading' | 'ready' | 'failed';
export type ModelView = { state: ModelState; downloading: boolean; done: number; total: number };

let worker: Worker | null = null;
let view: ModelView = { state: 'idle', downloading: false, done: 0, total: 0 };
let nextId = 1;
const waiting = new Map<number, { ok: (b: Blob) => void; no: (e: Error) => void }>();
const listeners = new Set<(v: ModelView) => void>();

/** 받아 둔 모델이 있는지 마지막으로 안 값 (null = 아직 모름). 🎧가 누른 순간 바로 판단하려고 기억한다 */
let saved: boolean | null = null;
/** ⚙️로 안내하는 것은 페이지를 열 때마다 한 번만 — 안 받기로 한 사람을 🎧마다 붙잡지 않는다 */
let guided = false;
let guidePending = false;

function set(patch: Partial<ModelView>) {
  view = { ...view, ...patch };
  if (view.state === 'ready') saved = true;
  if (view.state === 'missing') saved = false;
  listeners.forEach((f) => f(view));
}
export const modelState = () => view.state;
export const modelView = () => view;
/** 꺼내기 · 받기가 끝날 때까지 (ready면 true). 이미 끝나 있으면 바로 */
export function modelSettled(): Promise<boolean> {
  if (view.state !== 'loading') return Promise.resolve(view.state === 'ready');
  return new Promise((done) => {
    const off = onModel((v) => { if (v.state !== 'loading') { off(); done(v.state === 'ready'); } });
  });
}
/** 바뀔 때 알림 (⚙️에서 받기 · 진행 막대를 그리려고) */
export function onModel(f: (v: ModelView) => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

const send = (m: ToWorker) => worker?.postMessage(m);
const supported = () => typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof caches !== 'undefined';

function spawn(): boolean {
  if (worker) return true;
  try {
    worker = new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return false;
  }
  worker.onmessage = (e: MessageEvent<FromWorker>) => {
    const m = e.data;
    if (m.type === 'progress') set({ done: m.done, total: m.total });
    else if (m.type === 'ready') set({ state: 'ready', downloading: false });
    else if (m.type === 'missing') set({ state: 'missing', downloading: false });
    else if (m.type === 'failed') set({ state: 'failed', downloading: false });
    else if (m.type === 'done') { waiting.get(m.id)?.ok(new Blob([m.wav], { type: 'audio/wav' })); waiting.delete(m.id); }
    else if (m.type === 'error') { waiting.get(m.id)?.no(new Error('목소리를 만들지 못했어요.')); waiting.delete(m.id); }
  };
  worker.onerror = () => {
    set({ state: 'failed', downloading: false });
    for (const w of waiting.values()) w.no(new Error('목소리 worker가 멈췄어요.'));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return true;
}

function load(download: boolean) {
  if (!supported() || !spawn()) { set({ state: 'failed' }); return; }
  set({ state: 'loading', downloading: download, done: 0, total: 0 });
  send({ type: 'load', base: (import.meta.env.VITE_TTS_MODEL_URL as string | undefined)?.trim() || DEFAULT_MODEL_BASE, download });
}

/** 🎧: 받아 둔 모델이 있으면 꺼낸다(받지 않는다). 이미 꺼냈거나 꺼내는 중이면 아무것도 안 한다 */
export function openSavedModel() {
  if (view.state === 'loading' || view.state === 'ready') return;
  load(false);
}

/** ⚙️ 받기: 모델을 받아 이 브라우저에 둔다. 저장 공간을 브라우저가 함부로 비우지 않게 부탁한다 */
export function downloadModel() {
  if (view.state === 'ready' || (view.state === 'loading' && view.downloading)) return;
  navigator.storage?.persist?.().catch(() => undefined);
  load(true);
}

/** ⚙️ 지우기: 받아 둔 모델을 지운다 — 약 400MB를 돌려받는다. 다음 🎧부터 기기 목소리 */
export async function deleteModel() {
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) w.no(new Error('모델을 지웠어요.'));
  waiting.clear();
  if (typeof caches !== 'undefined') await caches.delete(MODEL_CACHE).catch(() => false);
  set({ state: 'missing', downloading: false, done: 0, total: 0 });
}

/** 받아 둔 모델이 있는지 (⚙️를 열 때 받기 · 지우기 중 무엇을 보일지). 꺼내지는 않는다 */
export async function hasSavedModel(): Promise<boolean> {
  if (view.state === 'ready') return true;
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE);
    saved = (await cache.keys()).some((r) => r.url.endsWith('vector_estimator.onnx'));
  } catch {
    saved = false;
  }
  return saved;
}

/**
 * 🎧를 눌렀는데 받아 둔 모델이 없으면(사용자 2026-12-12) ⚙️를 열어 🎧 쌤 목소리 "받기"로 안내한다.
 * 안내했으면 true — 이번 🎧는 읽지 않는다(설정이 글을 덮는 폰에서 뒤에서 소리만 나지 않게). 다음 🎧부터는 기기 목소리로 읽는다.
 */
export function guideToModel(): boolean {
  if (guided || saved !== false || !supported() || view.state === 'loading') return false;
  guided = true;
  guidePending = true;
  window.dispatchEvent(new Event('wingwing:open-settings'));
  return true;
}
/** ⚙️ 🎧 목소리가 그려질 때: 안내가 와 있으면 한 번 꺼낸다 */
export function takeGuide(): boolean {
  const g = guidePending;
  guidePending = false;
  return g;
}

/** 한 문장을 그 목소리(F1~F5 · M1~M5)로. 모델이 아직 준비되지 않았으면 바로 거절 — 기다리게 하지 않는다 */
export function speakWithModel(text: string, voice: string): Promise<Blob> {
  if (view.state !== 'ready' || !worker) return Promise.reject(new Error('모델이 아직 준비되지 않았어요.'));
  const id = nextId++;
  return new Promise<Blob>((ok, no) => {
    waiting.set(id, { ok, no });
    send({ type: 'speak', id, text, voice });
  });
}
