/**
 * 🎧 쌤 목소리 worker — WebGPU. 몸통은 workerCore.ts.
 * WebGPU용 엔진 파일(약 28MB)은 이 worker만 받는다 — 어댑터가 없으면 받지 않고 wasm worker로 넘긴다.
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { GpuError, serveTts } from './workerCore';

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;
// 몇몇 계산이 CPU에서 돈다는 안내 경고를 학생 콘솔에 남기지 않는다(정상이다)
ort.env.logLevel = 'error';

type Adapter = { isFallbackAdapter?: boolean; info?: { isFallbackAdapter?: boolean } };

serveTts(ort, {
  async prepare(watch) {
    watch(true);
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<Adapter | null> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    // 소프트웨어로 흉내 내는 어댑터는 wasm보다 느리다. 어댑터가 없는 것은 실패로 기억하지 않는다(싸게 다시 볼 수 있다)
    if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter) throw new GpuError('WebGPU 어댑터 없음', false);
    watch(false);
    // 엔진 파일을 미리 받아 넘긴다 — 세션을 만드는 시간 감시에 받는 시간이 섞이지 않고, 못 받으면 GPU 탓이 아니다
    const res = await fetch(wasmUrl);
    if (!res.ok) throw new GpuError(`WebGPU 엔진 파일 ${res.status}`, false);
    ort.env.wasm.wasmBinary = await res.arrayBuffer();
  },
});
