/** 🎧 쌤 목소리 worker — wasm(어느 브라우저나). 몸통은 workerCore.ts */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { serveTts } from './workerCore';

// 엔진(wasm)은 우리 사이트에서 준다 — 다른 주소의 스크립트는 CSP가 막는다. 여러 줄(스레드)은 사이트 격리가 있어야 해서 한 줄로
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;

serveTts(ort, null);
