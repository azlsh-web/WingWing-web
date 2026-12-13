import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CREATE_LIMIT, FIRST_LIMIT, GPU_KEY, PROVEN } from './gpuPolicy';
import type { FromWorker, ToWorker } from './protocol';

/** 가짜 worker: 받은 말을 적어 두고, 테스트가 대신 답한다 */
class FakeWorker {
  static all: FakeWorker[] = [];
  got: ToWorker[] = [];
  dead = false;
  onmessage: ((e: { data: FromWorker }) => void) | null = null;
  onerror: (() => void) | null = null;
  gpu: boolean;
  constructor(url: URL) {
    this.gpu = String(url).includes('ttsGpu');
    FakeWorker.all.push(this);
  }
  postMessage(m: ToWorker) { this.got.push(m); }
  terminate() { this.dead = true; }
  say(data: FromWorker) { this.onmessage?.({ data }); }
  spoken() { return this.got.filter((m) => m.type === 'speak'); }
  done(backend: 'wasm' | 'webgpu' = 'webgpu') {
    const m = this.spoken().at(-1)!;
    this.say({ type: 'done', id: m.id, wav: new ArrayBuffer(4), ...{ backend } });
  }
}
const store = new Map<string, string>();
const mark = () => store.get(GPU_KEY) ?? null;
const last = () => FakeWorker.all.at(-1)!;

async function fresh({ gpu = true } = {}) {
  vi.resetModules();
  vi.stubGlobal('navigator', gpu ? { gpu: {} } : {});
  return import('./modelVoice');
}
beforeEach(() => {
  vi.useFakeTimers();
  FakeWorker.all = [];
  store.clear();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('caches', { delete: async () => true });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** WebGPU worker로 모델까지 꺼낸다 */
async function ready() {
  const voice = await fresh();
  voice.openSavedModel();
  last().say({ type: 'gpu-watch', on: true });
  last().say({ type: 'ready', backend: 'webgpu' });
  return voice;
}

describe('🎧 실행기 고르기', () => {
  test('WebGPU가 있으면 WebGPU worker, 없으면 · 실패했던 기기면 wasm worker', async () => {
    (await fresh()).openSavedModel();
    expect(last().gpu).toBe(true);
    (await fresh({ gpu: false })).openSavedModel();
    expect(last().gpu).toBe(false);
    for (const m of ['bad', 'trying']) {
      store.set(GPU_KEY, m);
      (await fresh()).openSavedModel();
      expect(last().gpu).toBe(false);
    }
  });
});

describe('🎧 WebGPU에서 wasm으로 자동 대체', () => {
  test('만들기 실패: 버리고 wasm worker에 같은 load — 상태는 꺼내는 중 그대로, 기기에 기억', async () => {
    const voice = await fresh();
    voice.openSavedModel();
    const g = last();
    g.say({ type: 'gpu-watch', on: true });
    expect(mark()).toBe('trying');
    g.say({ type: 'gpu-failed', reason: 'create', remember: true });
    expect(g.dead).toBe(true);
    expect(last().gpu).toBe(false);
    expect(last().got).toEqual(g.got);
    expect(voice.modelState()).toBe('loading');
    expect(mark()).toBe('bad');
    last().say({ type: 'ready', backend: 'wasm' });
    expect(voice.modelState()).toBe('ready');
  });
  test('어댑터 없음 · 파일 못 받음: wasm으로 바꾸되 기억하지 않는다', async () => {
    (await fresh()).openSavedModel();
    last().say({ type: 'gpu-watch', on: true });
    last().say({ type: 'gpu-failed', reason: 'no adapter', remember: false });
    expect(last().gpu).toBe(false);
    expect(mark()).toBeNull();
  });
  test('만들던 문장은 wasm에서 이어 만든다 — 듣는 쪽은 실패를 보지 않고, 상태도 ready 그대로. 그동안 맡긴 문장도 받는다', async () => {
    const voice = await ready();
    const g = last();
    const first = voice.speakWithModel('첫 문장', 'F1');
    const second = voice.speakWithModel('둘째 문장', 'F1');
    g.say({ type: 'gpu-failed', reason: '소리가 NaN이거나 무음', remember: true });
    const w = last();
    expect(w.gpu).toBe(false);
    expect(voice.modelState()).toBe('ready');
    expect(w.spoken()).toHaveLength(0); // wasm 모델을 다 꺼내기 전에는 보내지 않는다
    const third = voice.speakWithModel('셋째 문장', 'F1');
    w.say({ type: 'ready', backend: 'wasm' });
    for (let i = 0; i < 3; i++) w.done('wasm');
    await Promise.all([first, second, third]);
    expect(w.spoken().map((m) => m.text)).toEqual(['첫 문장', '둘째 문장', '셋째 문장']);
  });
  test('다 꺼낸 뒤의 대체는 받지 않는다 — 처음에 ⚙️ 받기로 꺼냈어도', async () => {
    const voice = await fresh();
    voice.downloadModel();
    last().say({ type: 'ready', backend: 'webgpu' });
    last().say({ type: 'gpu-failed', reason: 'device lost', remember: true });
    expect(last().got[0]).toMatchObject({ type: 'load', download: false });
  });
  test('첫 문장이 제때 안 나오면 바꾼다', async () => {
    const voice = await ready();
    void voice.speakWithModel('멈춘 문장', 'F1');
    vi.advanceTimersByTime(FIRST_LIMIT - 1);
    expect(FakeWorker.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(last().gpu).toBe(false);
    expect(mark()).toBe('bad');
  });
  test('세션 만들기가 멈춰도 바꾼다. 받는 중(감시 끔)은 재지 않는다', async () => {
    (await fresh()).downloadModel();
    last().say({ type: 'progress', done: 1, total: 6 });
    vi.advanceTimersByTime(CREATE_LIMIT * 3);
    expect(FakeWorker.all).toHaveLength(1);
    last().say({ type: 'gpu-watch', on: true });
    vi.advanceTimersByTime(CREATE_LIMIT);
    expect(last().gpu).toBe(false);
    expect(last().got[0]).toMatchObject({ type: 'load', download: true });
  });
  test('worker가 죽으면: GPU 일을 시작한 뒤면 기억하고, 그 전이면(파일 못 받음) 기억하지 않는다', async () => {
    (await fresh()).openSavedModel();
    last().onerror!();
    expect(last().gpu).toBe(false);
    expect(mark()).toBeNull();
    (await fresh()).openSavedModel();
    last().say({ type: 'gpu-watch', on: true });
    last().onerror!();
    expect(mark()).toBe('bad');
  });
  test(`${PROVEN}문장을 만들면 ok, 그 전에 모델을 지우면 해 보던 표시를 지운다`, async () => {
    const voice = await ready();
    const jobs = Array.from({ length: PROVEN }, (_, i) => voice.speakWithModel(`문장 ${i}`, 'F1'));
    for (let i = 0; i < PROVEN; i++) last().done();
    await Promise.all(jobs);
    expect(mark()).toBe('ok');
    store.clear();
    const again = await ready();
    expect(mark()).toBe('trying');
    await again.deleteModel();
    expect(mark()).toBeNull();
  });
});
