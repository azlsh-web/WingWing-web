import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FromWorker, ToWorker } from './protocol';

/** 가짜 worker — 받은 말을 적어 두고, 테스트가 worker 쪽 말을 대신 보낸다 */
class FakeWorker {
  static all: FakeWorker[] = [];
  got: ToWorker[] = [];
  dead = false;
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  onerror: (() => void) | null = null;
  url: string;
  constructor(u: URL | string) { this.url = String(u); FakeWorker.all.push(this); }
  postMessage(m: ToWorker) { this.got.push(m); }
  terminate() { this.dead = true; }
  say(m: FromWorker) { this.onmessage?.({ data: m } as MessageEvent<FromWorker>); }
}
const tick = () => new Promise((r) => setTimeout(r, 0));

async function fresh(gpu: boolean, memo: string | null = null) {
  vi.resetModules();
  FakeWorker.all = [];
  const store = new Map<string, string>(memo === null ? [] : [['wingwing:tts-gpu', memo]]);
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('caches', {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal('navigator', gpu ? { gpu: { requestAdapter: async () => ({}) } } : {});
  const mv = await import('./modelVoice');
  return { mv, store };
}
afterEach(() => vi.unstubAllGlobals());

describe('🎧 WebGPU 고르기 · 안 되면 wasm', () => {
  it('GPU가 있으면 GPU worker, 첫 문장을 만들면 써 본 횟수를 지운다', async () => {
    const { mv, store } = await fresh(true);
    mv.openSavedModel();
    await tick();
    const w = FakeWorker.all[0]!;
    expect(w.url).toContain('tts.gpu.worker');
    expect(store.get('wingwing:tts-gpu')).toBe('1');
    w.say({ type: 'ready', ep: 'webgpu' });
    const job = mv.speakWithModel('안녕', 'F1');
    const sent = w.got.at(-1) as Extract<ToWorker, { type: 'speak' }>;
    w.say({ type: 'done', id: sent.id, wav: new ArrayBuffer(8) });
    await expect(job).resolves.toBeInstanceOf(Blob);
    expect(store.has('wingwing:tts-gpu')).toBe(false);
  });

  it('GPU가 없거나 실패를 기억하면 wasm worker', async () => {
    let { mv } = await fresh(false);
    mv.openSavedModel();
    await tick();
    expect(FakeWorker.all[0]!.url).toContain('tts.worker');
    ({ mv } = await fresh(true, 'off'));
    mv.openSavedModel();
    await tick();
    expect(FakeWorker.all[0]!.url).toContain('tts.worker');
  });

  it('듣는 중에 GPU가 멈추면 wasm으로 바꿔 같은 문장을 끝까지 만든다 — 듣기는 끊기지 않는다', async () => {
    const { mv, store } = await fresh(true);
    mv.openSavedModel();
    await tick();
    const gpu = FakeWorker.all[0]!;
    gpu.say({ type: 'ready', ep: 'webgpu' });
    const job = mv.speakWithModel('세포막은', 'F3');
    gpu.say({ type: 'gpu-off' });
    expect(gpu.dead).toBe(true);
    expect(store.get('wingwing:tts-gpu')).toBe('off');
    const cpu = FakeWorker.all[1]!;
    expect(cpu.url).toContain('tts.worker');
    expect(cpu.got[0]).toMatchObject({ type: 'load', download: false });
    expect(mv.modelState()).toBe('ready'); // 바꾸는 동안에도 듣기는 쌤 목소리를 기다린다
    const later = mv.speakWithModel('다음 문장', 'F3'); // 바꾸는 사이 맡긴 문장도 받는다
    cpu.say({ type: 'ready', ep: 'wasm' });
    const first = cpu.got[1] as Extract<ToWorker, { type: 'speak' }>;
    expect(first).toMatchObject({ type: 'speak', text: '세포막은' });
    cpu.say({ type: 'done', id: first.id, wav: new ArrayBuffer(8) });
    await expect(job).resolves.toBeInstanceOf(Blob);
    const second = cpu.got[2] as Extract<ToWorker, { type: 'speak' }>;
    expect(second).toMatchObject({ text: '다음 문장' });
    cpu.say({ type: 'done', id: second.id, wav: new ArrayBuffer(8) });
    await expect(later).resolves.toBeInstanceOf(Blob);
  });
});
