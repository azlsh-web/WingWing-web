/**
 * 🎧 쌤 목소리 worker (wasm) — 어느 브라우저에서나 돈다. 몸통은 engine.ts, WebGPU 판은 tts.gpu.worker.ts.
 * 화면이 멈추지 않게 따로 돈다.
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { serve } from './engine';

// 엔진(wasm)은 우리 사이트에서 준다 — 다른 주소의 스크립트는 CSP가 막는다. 여러 줄(스레드)은 사이트 격리가 있어야 해서 한 줄로
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;

serve(ort, 'wasm');
