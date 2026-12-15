/**
 * 🎧 쌤 목소리 worker 몸통 — Supertonic 3 모델을 이 브라우저에서 돌린다 (API 토큰 없음, 사용자 2026-12-12).
 * worker는 둘이다: tts.worker.ts(wasm, 어디서나) · tts.gpu.worker.ts(WebGPU, 되는 기기만 — 문장 만들기가 PC에서 12배 빠르다).
 * 실행기(ort)만 다르고 나머지는 여기 하나 — 고르는 것은 modelVoice.ts.
 * 모델(약 400MB)은 ⚙️에서 받기를 누를 때만 받아 Cache Storage에 두고, 🎧는 거기 있는 것만 꺼낸다 — 배경음악처럼 누구나 같은 파일.
 * 문장은 받은 순서대로 하나씩 만든다(세션 하나를 동시에 돌리지 않는다).
 */
import type * as Ort from 'onnxruntime-web';
import { styleFrom, synthesize, toWav, type Cfgs, type Sessions, type Style, type StyleJson } from './supertonic';
import { MODEL_CACHE, MODEL_FILES, STEPS, VOICE_STYLES, type FromWorker, type ToWorker } from './protocol';

/** WebGPU가 내놓은 소리가 정상인지: 숫자가 아닌 값이 없고, 완전 무음이 아니다 (폰 GPU마다 계산이 어긋날 수 있다) */
export function soundOk(wav: Float32Array): boolean {
  let peak = 0;
  for (const x of wav) {
    if (!Number.isFinite(x)) return false;
    const a = Math.abs(x);
    if (a > peak) peak = a;
  }
  return wav.length > 0 && peak > 1e-3;
}

export function serve(ort: typeof Ort, ep: 'wasm' | 'webgpu') {
  const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m, m.type === 'done' ? [m.wav] : []);
  /** WebGPU가 안 되면 더 하지 않고 알린다 — 화면 쪽이 wasm worker로 바꿔 같은 문장부터 다시 맡긴다 */
  let gpuOff = false;
  const giveUp = (why: unknown) => {
    if (gpuOff) return;
    gpuOff = true;
    // 실제 폰에서 원격 디버깅으로 까닭을 볼 수 있게 남긴다
    console.warn('[🎧] WebGPU를 끄고 wasm으로:', why instanceof Error ? why.message : why);
    post({ type: 'gpu-off' });
  };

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

  /** 모델 세션 하나. WebGPU에서 만들다 실패하면 받기 · 저장 실패와 구별한다(그건 wasm으로 바꿔도 같다) */
  class GpuFailed extends Error {}
  function load() {
    model ??= (async () => {
      let done = 0;
      const total = MODEL_FILES.length + (download ? VOICE_STYLES.length : 0);
      const step = async <T,>(job: Promise<T>) => { const v = await job; post({ type: 'progress', done: ++done, total }); return v; };
      const opts: Ort.InferenceSession.SessionOptions = { executionProviders: [ep], graphOptimizationLevel: 'all' };
      const session = async (name: string) => {
        const bytes = new Uint8Array(await (await cached(`onnx/${name}`)).arrayBuffer());
        try {
          return await ort.InferenceSession.create(bytes, opts);
        } catch (e) {
          if (ep === 'webgpu') throw new GpuFailed(e instanceof Error ? e.message : String(e));
          throw e;
        }
      };
      // 큰 파일을 한꺼번에 받으면 메모리가 한때 두 배로 든다 — 차례로
      const cfgs = await step((await cached('onnx/tts.json')).json() as Promise<Cfgs>);
      const indexer = await step((await cached('onnx/unicode_indexer.json')).json() as Promise<number[]>);
      const dp = await step(session('duration_predictor.onnx'));
      const textEnc = await step(session('text_encoder.onnx'));
      const vectorEst = await step(session('vector_estimator.onnx'));
      const vocoder = await step(session('vocoder.onnx'));
      // 받기 때는 목소리 10개도 함께 받아 둔다 — 다음에 열 때 어느 쌤 · 어느 목소리든 바로 (하나가 실패해도 모델은 쓴다)
      if (download) for (const id of VOICE_STYLES) await step(style(id).catch(() => undefined));
      const s = { dp, textEnc, vectorEst, vocoder };
      // WebGPU는 첫 문장에서 GPU 프로그램(셰이더)을 만드느라 몇 초 걸린다(PC 7.8초, 그 뒤 문장은 1초 안) —
      // 듣는 사람이 기다리지 않게 모델을 꺼낼 때 짧은 문장으로 미리 치른다. 여기서 이상하면 ready 전에 wasm으로 바꾼다
      if (ep === 'webgpu') {
        const warm = await style(VOICE_STYLES[0]).catch(() => null); // 목소리 파일을 못 받은 건 GPU 탓이 아니다 — 건너뛴다
        if (warm) {
          let wav: Float32Array;
          try { wav = await synthesize(ort, s, cfgs, indexer, warm, '안녕하세요.', STEPS); } catch (e) { throw new GpuFailed(e instanceof Error ? e.message : String(e)); }
          if (!soundOk(wav)) throw new GpuFailed('소리가 이상함(숫자 아님 · 무음)');
        }
      }
      return { s, cfgs, indexer };
    })();
    model.then(() => { loaded = true; post({ type: 'ready', ep }); }, (e: unknown) => {
      model = null;
      if (!(e instanceof GpuFailed) && !(e instanceof Missing)) console.warn('[🎧] 모델을 꺼내지 못함:', e instanceof Error ? e.message : e);
      if (e instanceof GpuFailed) giveUp(e);
      else post({ type: e instanceof Missing ? 'missing' : 'failed' });
    });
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
      if (gpuOff) return; // 화면 쪽이 이 문장을 wasm worker에 다시 맡긴다
      try {
        // 이미 꺼낸 모델은 그대로 — load()를 부르면 문장마다 ready를 또 보낸다
        const { s, cfgs, indexer } = await (model ?? load());
        const wav = await synthesize(ort, s, cfgs, indexer, await style(m.voice), m.text, STEPS);
        // GPU가 이상한 소리를 내면(숫자 아님 · 무음) 이 기기에서는 WebGPU를 그만 쓴다
        if (ep === 'webgpu' && !soundOk(wav)) { giveUp('소리가 이상함(숫자 아님 · 무음)'); return; }
        post({ type: 'done', id: m.id, wav: toWav(wav, cfgs.ae.sample_rate) });
      } catch (err) {
        // WebGPU에서 실패하면 GPU 탓으로 보고 wasm으로 — 같은 문장을 wasm에서 다시 만든다
        if (ep === 'webgpu') giveUp(err);
        else post({ type: 'error', id: m.id });
      }
    });
  };
}
