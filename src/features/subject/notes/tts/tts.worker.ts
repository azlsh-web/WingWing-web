/**
 * 🎧 쌤 목소리 worker — Supertonic 3 모델을 이 브라우저에서 돌린다 (API 토큰 없음, 사용자 2026-12-12).
 * 화면이 멈추지 않게 따로 돈다. 모델(약 400MB)은 ⚙️에서 받기를 누를 때만 받아 Cache Storage에 두고, 🎧는 거기 있는 것만 꺼낸다 — 배경음악처럼 누구나 같은 파일.
 * 문장은 받은 순서대로 하나씩 만든다(세션 하나를 동시에 돌리지 않는다).
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { styleFrom, synthesize, toWav, type Cfgs, type Sessions, type Style, type StyleJson } from './supertonic';
import { MODEL_CACHE, MODEL_FILES, STEPS, VOICE_STYLES, type FromWorker, type ToWorker } from './protocol';

// 엔진(wasm)은 우리 사이트에서 준다 — 다른 주소의 스크립트는 CSP가 막는다. 여러 줄(스레드)은 사이트 격리가 있어야 해서 한 줄로
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;

const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m, m.type === 'done' ? [m.wav] : []);

let base = '';
let download = false;
class Missing extends Error {}
let model: Promise<{ s: Sessions; cfgs: Cfgs; indexer: number[] }> | null = null;
let loaded = false;

/** 이미 꺼낸 모델로 쓰는 중에 ⚙️ 받기를 다시 눌렀을 때(지난번에 저장하지 못함): 빠진 파일만 받아 이 브라우저에 둔다 */
async function saveMissing() {
  const paths = [...MODEL_FILES.map((f) => `onnx/${f}`), ...VOICE_STYLES.map((id) => `voice_styles/${id}.json`)];
  let done = 0;
  for (const path of paths) {
    try { await (await cached(path)).body?.cancel(); } catch { /* 못 받은 것은 unsaved로 이미 알렸다 */ }
    post({ type: 'progress', done: ++done, total: paths.length });
  }
  post({ type: 'ready' });
}
const styles = new Map<string, Promise<Style>>();

/**
 * 받아 둔 것이 있으면 Cache Storage에서. 없으면 받기를 누른 때(download)만 받아서 넣는다.
 * always = 목소리 파일: 작아서(약 290KB) 🎧에서도 빠진 것은 받는다 — 목소리 파일 없이 모델만 받아 둔 사람이 400MB를 다시 받지 않게.
 */
async function cached(path: string, always = false): Promise<Response> {
  const url = `${base}/${path}`;
  const cache = await caches.open(MODEL_CACHE).catch(() => null);
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) return hit;
  if (!download && !always) throw new Missing(path);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`모델 파일 ${path} ${res.status}`);
  // 저장 공간이 모자라면 이번만 쓴다 — 조용히 넘기지 않고 알린다(⚙️가 "받았다"고 속이지 않게)
  if (!cache) post({ type: 'unsaved', path, reason: 'no-cache' });
  else await cache.put(url, res.clone()).catch((e: unknown) => post({ type: 'unsaved', path, reason: e instanceof Error ? `${e.name}: ${e.message}` : String(e) }));
  return res;
}

function load() {
  model ??= (async () => {
    let done = 0;
    const total = MODEL_FILES.length + (download ? VOICE_STYLES.length : 0);
    const step = async <T,>(job: Promise<T>) => { const v = await job; post({ type: 'progress', done: ++done, total }); return v; };
    const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const session = async (name: string) => ort.InferenceSession.create(new Uint8Array(await (await cached(`onnx/${name}`)).arrayBuffer()), opts);
    // 큰 파일을 한꺼번에 받으면 메모리가 한때 두 배로 든다 — 차례로
    const cfgs = await step((await cached('onnx/tts.json')).json() as Promise<Cfgs>);
    const indexer = await step((await cached('onnx/unicode_indexer.json')).json() as Promise<number[]>);
    const dp = await step(session('duration_predictor.onnx'));
    const textEnc = await step(session('text_encoder.onnx'));
    const vectorEst = await step(session('vector_estimator.onnx'));
    const vocoder = await step(session('vocoder.onnx'));
    // 받기 때는 목소리 10개도 함께 받아 둔다 — 다음에 열 때 어느 쌤 · 어느 목소리든 바로 (하나가 실패해도 모델은 쓴다)
    if (download) for (const id of VOICE_STYLES) await step(style(id).catch(() => undefined));
    return { s: { dp, textEnc, vectorEst, vocoder }, cfgs, indexer };
  })();
  model.then(() => { loaded = true; post({ type: 'ready' }); }, (e: unknown) => { model = null; post({ type: e instanceof Missing ? 'missing' : 'failed' }); });
  return model;
}

function style(id: string) {
  let s = styles.get(id);
  if (!s) {
    s = cached(`voice_styles/${id}.json`, true).then((r) => r.json() as Promise<StyleJson>).then((j) => styleFrom(ort, j));
    s.catch(() => styles.delete(id));
    styles.set(id, s);
  }
  return s;
}

// 한 번에 한 문장
let queue: Promise<unknown> = Promise.resolve();

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === 'load') {
    base = m.base.replace(/\/$/, '');
    download = m.download;
    if (download && loaded) void saveMissing();
    else load().catch(() => undefined);
    return;
  }
  queue = queue.then(async () => {
    try {
      // 이미 꺼낸 모델은 그대로 — load()를 부르면 문장마다 ready를 또 보낸다
      const { s, cfgs, indexer } = await (model ?? load());
      const wav = await synthesize(ort, s, cfgs, indexer, await style(m.voice), m.text, STEPS);
      post({ type: 'done', id: m.id, wav: toWav(wav, cfgs.ae.sample_rate) });
    } catch {
      post({ type: 'error', id: m.id });
    }
  });
};
