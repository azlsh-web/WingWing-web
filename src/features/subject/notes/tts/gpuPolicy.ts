/**
 * 🎧 목소리를 WebGPU로 만들지 — 판단 · 실패 기억 (PC에서 wasm보다 12배 빠르고 소리는 같다, 2026-12-14 측정).
 * 기기마다 되는 정도가 달라서, 조금이라도 이상하면 그 자리에서 wasm으로 바꾸고(modelVoice) 그 기기는 계속 wasm으로 둔다.
 */

/** 되돌림 스위치: false면 모든 기기가 wasm만 */
export const USE_WEBGPU = true;

/** 이 브라우저에서 WebGPU가 어땠는지: trying = 해 보는 중(탭이 죽으면 그대로 남는다) · ok = 잘 됐다 · bad = 실패 */
export type GpuMark = 'trying' | 'ok' | 'bad';
export const GPU_KEY = 'wingwing:tts-gpu';
/** 이만큼 문장을 만들면 ok — 메모리를 가장 많이 쓰는 꺼내기와 첫 문장들에서 탭이 죽지 않았다 */
export const PROVEN = 3;

/** 이 시간 안에 안 끝나면 멈춘 것으로 본다. 받는(네트워크) 시간은 재지 않는다 */
export const CREATE_LIMIT = 30_000;
export const FIRST_LIMIT = 30_000;
export const SPEAK_LIMIT = 45_000;

export function readMark(): GpuMark | null {
  try {
    const v = localStorage.getItem(GPU_KEY);
    return v === 'trying' || v === 'ok' || v === 'bad' ? v : null;
  } catch {
    return null;
  }
}
export function writeMark(mark: GpuMark | null) {
  try {
    if (mark) localStorage.setItem(GPU_KEY, mark);
    else localStorage.removeItem(GPU_KEY);
  } catch { /* 기억 못 해도 지금 대체하는 데는 상관없다 */ }
}

/** 남은 trying = 지난번에 해 보다가 탭이 죽었다 → 쓰지 않는다 (정상으로 닫으면 지워진다) */
export function gpuAllowed({ use = USE_WEBGPU, hasGpu, mark }: { use?: boolean; hasGpu: boolean; mark: GpuMark | null }): boolean {
  return use && hasGpu && mark !== 'bad' && mark !== 'trying';
}

/** 만든 소리가 고장인지: NaN · 무한대가 섞였거나, 읽을 글자가 있는데 무음 */
export function isBadSound(samples: Float32Array, text: string): boolean {
  let peak = 0;
  for (const x of samples) {
    if (!Number.isFinite(x)) return true;
    if (Math.abs(x) > peak) peak = Math.abs(x);
  }
  return peak < 0.01 && /[\p{L}\p{N}]{2}/u.test(text);
}

const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
let hides = 0;
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (hidden()) hides++; });

/**
 * 멈춤 감시. 화면이 숨겨졌거나 컴퓨터가 잠들었던 동안은 브라우저가 일을 늦추므로 판단하지 않고 다시 잰다.
 */
export function watchdog(onStall: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  const start = (ms: number) => {
    stop();
    const from = Date.now();
    const seen = hides;
    timer = setTimeout(() => {
      if (hidden() || hides !== seen || Date.now() - from > ms * 1.5) start(ms);
      else onStall();
    }, ms);
  };
  return { start, stop };
}
