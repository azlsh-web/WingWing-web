/**
 * 🎧 쌤 목소리 worker (WebGPU) — 기기의 GPU로 문장을 만든다. PC에서 wasm보다 12배 빠르고 소리는 같다(handoff/D-perf.md 측정).
 * 폰은 wasm 한 줄로는 만드는 시간이 소리 길이의 약 2배라 1배속도 못 따라갔다(사용자 2026-12-15 "폰에서 듣기도 최대한 빨라지게").
 * GPU가 없거나 모델을 못 올리거나 이상한 소리를 내면 gpu-off를 알리고, 화면 쪽(modelVoice.ts)이 wasm worker로 바꾼다.
 * WebGPU 실행기는 asyncify 판 wasm을 함께 쓴다(약 28MB, GPU를 쓰는 기기만 받는다).
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { serve } from './engine';

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;

serve(ort, 'webgpu');
