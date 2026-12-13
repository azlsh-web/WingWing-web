/**
 * 🎧 쌤 목소리 — 브라우저 안의 Supertonic 모델(tts.worker.ts · ttsGpu.worker.ts)에 한 문장씩 맡긴다. API · 서버를 거치지 않는다.
 * - WebGPU가 되는 기기는 ttsGpu.worker로 만든다. 탈(만들기 실패 · 고장 난 소리 · 멈춤 · GPU 잃음)이 나면 그 자리에서 wasm worker로 바꿔
 *   하던 문장부터 이어 만든다 — 듣는 사람은 모른다(상태도 바꾸지 않는다). 그 기기는 기억해 다음부터 wasm (gpuPolicy.ts).
 * - 모델(약 400MB)은 ⚙️ 🎧 목소리에서 "받기"를 누를 때만 받는다(사용자 2026-12-12). 한 번 받으면 이 브라우저에 남는다.
 * - 🎧는 받지 않는다: 받아 둔 모델이 있으면 꺼내 쓰고(useModel), 없으면 speak가 거절돼 듣기가 기기 목소리로 읽는다.
 * - worker를 못 만드는 곳(아주 옛 브라우저 · 테스트)에서는 늘 거절.
 */
import { DEFAULT_MODEL_BASE, MODEL_CACHE, MODEL_FILES, type FromWorker, type ToWorker } from './protocol';
import { clearAudio } from './audioStore';
import { CREATE_LIMIT, FIRST_LIMIT, PROVEN, SPEAK_LIMIT, gpuAllowed, readMark, watchdog, writeMark } from './gpuPolicy';

/** idle = 아직 안 깨움, missing = 받아 둔 모델 없음, loading = 받는 중이거나 꺼내는 중, ready = 쓸 수 있음, failed = 받기 · 꺼내기 실패 */
export type ModelState = 'idle' | 'missing' | 'loading' | 'ready' | 'failed';
export type ModelView = { state: ModelState; downloading: boolean; done: number; total: number };

let worker: Worker | null = null;
let view: ModelView = { state: 'idle', downloading: false, done: 0, total: 0 };
let nextId = 1;
/**
 * 만들 문장 줄. worker에는 한 번에 하나만 보내고 나머지는 여기 둔다 (사용자 2026-12-12 "문장 사이마다 끊겨"):
 * 듣기가 몇 문장 앞까지 미리 맡겨 두고, 바로 읽을 문장은 앞으로 당기고(first · bumpQueued), 건너뛰면 밀린 것을 버린다(dropQueued).
 * worker 안에 줄을 두면 이미 보낸 것을 빼거나 순서를 바꿀 수 없어서 화면 쪽에 둔다.
 * low = 장을 펴 둔 동안 조용히 미리 만드는 문장(ttsPrebuild) — 늘 줄 맨 뒤, 듣기가 맡긴 문장이 먼저다.
 */
type Job = { id: number; text: string; voice: string; tag: string; low: boolean; ok: (b: Blob) => void; no: (e: Error) => void };
const queue: Job[] = [];
/** 줄에 넣을 자리: first는 맨 앞, 보통은 미리 만들기(low)보다 앞, low는 맨 뒤 */
export function insertAt(q: readonly { low: boolean }[], job: { low: boolean }, first: boolean): number {
  if (first) return 0;
  if (job.low) return q.length;
  const i = q.findIndex((j) => j.low);
  return i < 0 ? q.length : i;
}
let busy: Job | null = null;
/** 지금 worker가 모델을 다 꺼냈는지 — wasm으로 바꾸는 동안에는 view가 ready여도 false다 */
let workerReady = false;
let backend: 'wasm' | 'webgpu' = 'wasm';
/** 이 화면에서 WebGPU를 포기했다 */
let noGpu = false;
/** 이 WebGPU worker가 만든 문장 수 */
let gpuDone = 0;
let lastLoad: Extract<ToWorker, { type: 'load' }> | null = null;
const stall = watchdog(() => fallBack(true));

function pump() {
  if (busy || !worker || !workerReady || view.state !== 'ready') return;
  const job = queue.shift();
  if (!job) return;
  busy = job;
  send({ type: 'speak', id: job.id, text: job.text, voice: job.voice });
  if (backend === 'webgpu') stall.start(gpuDone ? SPEAK_LIMIT : FIRST_LIMIT);
}
function failAll(message: string) {
  const all = [...(busy ? [busy] : []), ...queue.splice(0)];
  busy = null;
  for (const j of all) j.no(new Error(message));
}
const listeners = new Set<(v: ModelView) => void>();

/** 받아 둔 모델이 있는지 마지막으로 안 값 (null = 아직 모름). 🎧가 누른 순간 바로 판단하려고 기억한다 */
let saved: boolean | null = null;
/** ⚙️로 안내하는 것은 페이지를 열 때마다 한 번만 — 안 받기로 한 사람을 🎧마다 붙잡지 않는다 */
let guided = false;
let guidePending = false;

/** 이번에 받은 것 중 이 브라우저에 두지 못한 파일이 있다 — 쓰기는 하지만 "받아 둠"으로 치지 않는다 */
let unsaved = false;
export const modelUnsaved = () => unsaved;

function set(patch: Partial<ModelView>) {
  view = { ...view, ...patch };
  if (view.state === 'ready') saved = !unsaved;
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
const hasGpu = () => typeof navigator !== 'undefined' && 'gpu' in navigator;

// 해 보는 중에 정상으로 닫은 것은 실패가 아니다. 탭이 죽으면 pagehide가 안 와서 trying이 남는다
if (typeof window !== 'undefined') window.addEventListener?.('pagehide', () => { if (readMark() === 'trying') writeMark(null); });

/** worker를 버린다 — 모델 · GPU 메모리가 함께 풀린다 */
function kill() {
  stall.stop();
  worker?.terminate();
  worker = null;
  workerReady = false;
}

/**
 * WebGPU → wasm. 하던 문장은 줄 앞에 다시 세우고, 새 worker를 깨운다.
 * 새 worker가 받는(download) 것은 ⚙️ 받기를 기다리는 중일 때뿐 — 다 꺼낸 뒤의 대체가 말없이 400MB를 받지 않게.
 */
function fallBack(remember: boolean) {
  kill();
  noGpu = true;
  if (remember) writeMark('bad');
  else if (readMark() === 'trying') writeMark(null);
  if (busy) { queue.splice(insertAt(queue, busy, !busy.low), 0, busy); busy = null; }
  if (lastLoad && spawn()) send({ ...lastLoad, download: view.downloading });
  else stop('failed');
}

/** 못 쓰게 됐다: 기다리던 문장은 거절 — 부르는 쪽이 기기 목소리로 읽는다 */
function stop(state: 'failed' | 'missing') {
  stall.stop();
  workerReady = false;
  set({ state, downloading: false });
  failAll(state === 'missing' ? '받아 둔 모델이 없어요.' : '목소리 worker가 멈췄어요.');
}

function spawn(): boolean {
  if (worker) return true;
  backend = !noGpu && gpuAllowed({ hasGpu: hasGpu(), mark: readMark() }) ? 'webgpu' : 'wasm';
  let w: Worker;
  try {
    w = backend === 'webgpu'
      ? new Worker(new URL('./ttsGpu.worker.ts', import.meta.url), { type: 'module' })
      : new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return false;
  }
  worker = w;
  gpuDone = 0;
  /** WebGPU 일을 시작했는지 — 그 전에 멈춘 것은(파일을 못 받음 등) GPU 탓으로 기억하지 않는다 */
  let gpuStarted = false;
  w.onmessage = (e: MessageEvent<FromWorker>) => {
    if (worker !== w) return; // 버린 worker가 남긴 말
    const m = e.data;
    if (m.type === 'progress') { stall.stop(); set({ done: m.done, total: m.total }); }
    else if (m.type === 'ready') { stall.stop(); workerReady = true; set({ state: 'ready', downloading: false }); pump(); }
    else if (m.type === 'gpu-watch') {
      if (!m.on) { stall.stop(); return; }
      gpuStarted = true;
      if (readMark() !== 'ok') writeMark('trying');
      stall.start(CREATE_LIMIT);
    }
    else if (m.type === 'gpu-failed') fallBack(m.remember);
    else if (m.type === 'missing') { if (readMark() === 'trying') writeMark(null); stop('missing'); }
    else if (m.type === 'failed') stop('failed');
    else if (m.type === 'unsaved') { unsaved = true; set({}); }
    else if ((m.type === 'done' || m.type === 'error') && busy?.id === m.id) {
      const job = busy;
      busy = null;
      stall.stop();
      if (m.type === 'done') {
        if (backend === 'webgpu' && ++gpuDone === PROVEN) writeMark('ok');
        job.ok(new Blob([m.wav], { type: 'audio/wav' }));
      } else job.no(new Error('목소리를 만들지 못했어요.'));
      pump();
    }
  };
  w.onerror = () => {
    if (worker !== w) return;
    if (backend === 'webgpu') { fallBack(gpuStarted); return; }
    stop('failed');
    kill();
  };
  return true;
}

function load(download: boolean) {
  if (!supported() || !spawn()) { set({ state: 'failed' }); return; }
  set({ state: 'loading', downloading: download, done: 0, total: 0 });
  lastLoad = { type: 'load', base: (import.meta.env.VITE_TTS_MODEL_URL as string | undefined)?.trim() || DEFAULT_MODEL_BASE, download };
  send(lastLoad);
}

/** 🎧: 받아 둔 모델이 있으면 꺼낸다(받지 않는다). 이미 꺼냈거나 꺼내는 중이면 아무것도 안 한다 */
export function openSavedModel() {
  if (view.state === 'loading' || view.state === 'ready') return;
  load(false);
}

/** ⚙️ 받기: 모델을 받아 이 브라우저에 둔다. 저장 공간을 브라우저가 함부로 비우지 않게 부탁한다 */
export function downloadModel() {
  if ((view.state === 'ready' && !unsaved) || (view.state === 'loading' && view.downloading)) return;
  unsaved = false; // 다시 받기 — 이번에는 빠진 파일만 받아 둔다(worker가 이미 꺼낸 모델은 그대로 쓴다)
  navigator.storage?.persist?.().catch(() => undefined);
  load(true);
}

/** ⚙️ 지우기: 받아 둔 모델을 지운다 — 약 400MB를 돌려받는다. 다음 🎧부터 기기 목소리 */
export async function deleteModel() {
  kill();
  if (readMark() === 'trying') writeMark(null);
  failAll('모델을 지웠어요.');
  if (typeof caches !== 'undefined') await caches.delete(MODEL_CACHE).catch(() => false);
  await clearAudio(); // 미리 만들어 둔 쌤 목소리도 — 모델 없이 남으면 자리만 차지한다
  set({ state: 'missing', downloading: false, done: 0, total: 0 });
}

/** 받아 둔 모델이 있는지 (⚙️를 열 때 받기 · 지우기 중 무엇을 보일지). 꺼내지는 않는다 */
export async function hasSavedModel(): Promise<boolean> {
  if (view.state === 'ready' && !unsaved) return true;
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE);
    const urls = (await cache.keys()).map((r) => r.url);
    // 모델 파일이 하나라도 빠지면 받아 둔 것이 아니다 (🎧가 꺼내다 실패하지 않게)
    saved = MODEL_FILES.every((f) => urls.some((u) => u.endsWith(`/onnx/${f}`)));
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

/**
 * 한 문장을 그 목소리(F1~F5 · M1~M5)로. 모델이 아직 준비되지 않았으면 바로 거절 — 기다리게 하지 않는다.
 * tag = 부르는 쪽의 이름표(ttsAudio의 기억 열쇠), first = 줄 맨 앞에(지금 읽을 문장 · 미리듣기), low = 미리 만들기(줄 맨 뒤).
 */
export function speakWithModel(text: string, voice: string, { tag = '', first = false, low = false }: { tag?: string; first?: boolean; low?: boolean } = {}): Promise<Blob> {
  if (view.state !== 'ready' || !worker) return Promise.reject(new Error('모델이 아직 준비되지 않았어요.'));
  return new Promise<Blob>((ok, no) => {
    const job = { id: nextId++, text, voice, tag, low, ok, no };
    queue.splice(insertAt(queue, job, first), 0, job);
    pump();
  });
}

/**
 * 듣기가 그 문장을 찾을 때: 줄에서 기다리면 미리 만들기(low)에서 듣기 몫으로 올리고, first면 맨 앞으로.
 * 이미 만드는 중이거나 없으면 그대로.
 */
export function bumpQueued(tag: string, first = true) {
  const i = queue.findIndex((j) => j.tag === tag);
  if (i < 0) return;
  const [job] = queue.splice(i, 1);
  job!.low = false;
  queue.splice(insertAt(queue, job!, first), 0, job!);
}

/**
 * 아직 만들기 시작하지 않은 문장을 버린다. 버린 것의 이름표를 돌려준다 — 지금 만드는 하나는 그대로.
 * 건너뛰기 · 그만 듣기는 듣기 몫만(미리 만들기는 계속), 화면을 떠나면 all.
 */
export function dropQueued(all = false): string[] {
  const dropped: Job[] = [];
  for (let i = queue.length - 1; i >= 0; i--) if (all || !queue[i]!.low) dropped.unshift(...queue.splice(i, 1));
  for (const j of dropped) j.no(new Error('건너뛰었어요.'));
  return dropped.map((j) => j.tag);
}
