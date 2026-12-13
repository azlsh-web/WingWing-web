# D-tts-12 🎧 쌤 목소리 최적화 T1 · T2 (2026-12-14)

## 한 일
- **T1 `c729ccf4`** — ① 모델을 꺼내는 중이어도 남긴 문장은 바로 튼다 ② 최대치 넘는 문장은 줄여 담는다(`toWav`), 소리 열쇠에만 `AUDIO_REV = 2`(모델 저장소 이름 그대로) ③ 앞 분량이 다 남아 있으면 모델을 꺼내지 않는다.
- **T2 `fdfcb31c`** — WebGPU 어댑터가 있으면 `ttsGpu.worker`, 아니면 지금과 같은 wasm worker. 만들기 실패 · NaN/무음 · 시간 초과 · GPU 잃음 · worker 죽음이면 GPU worker를 버리고 wasm으로 바꿔 하던 문장부터 이어 만든다. 실패한 기기는 localStorage `wingwing:tts-gpu`에 남긴다.
- 되돌림 스위치: `src/features/subject/notes/tts/gpuPolicy.ts`의 `USE_WEBGPU = false`(모든 기기 wasm). `features.ts` · `vercel.json`은 안 고쳤다.

## 완료 기준 — 통과 (PC에서. 실제 폰은 못 함)
| 확인 | 결과 |
|---|---|
| `npm test` · `eslint .` · `npm run build` | 542개 통과 · 통과 · 통과 |
| `npm run security:check` | 통과(서버 보안 42개, moderate 이상 취약점 0, low 1건은 원래 있던 것) |
| 잘림 (`check.mjs`, 실제 모델 60문장) | 모델 소리 4문장이 ±1 초과 → 담은 WAV 잘린 표본 0 |
| 저장된 문장 첫 소리 (빌드한 앱, 새 탭) | 0.08~0.30초, 모델 준비(1.7~5초)보다 먼저 |
| WebGPU 속도 (`app.mjs same`, 빌드한 worker) | 실시간의 0.086배 (같은 때 wasm 2.06배 — PC가 바빠 wasm이 느렸다) |
| wasm과 같은 소리 | 차이 61~70dB 아래 (사실상 같음) |
| WebGPU 끈 브라우저 | 어댑터 없음 → wasm, 기억 안 함 |
| WebGPU 엔진 파일 404 | wasm으로, 기억 안 함 |
| 듣는 도중 GPU 고장(억지로 냄) | wasm으로 이어 30문장 재생, 기기 목소리 0번, 그 기기 `bad` |
| 배포와 같은 CSP 헤더 | 두 엔진 모두 걸리지 않음 |
| e2e 🎧 6개 (`study.spec.ts -g 듣기`) | `--workers=1` 6/6. 일꾼 여럿일 때 4개가 첫 화면 5초 대기에서 실패(TTS와 무관한 검사 포함 — PC 부하로 판단) |

`run.mjs`는 본 스레드를 재는 도구라, "앱 worker 경로"는 새 `tools/perf/tts/app.mjs`로 쟀다:
`node tools/perf/tts/app.mjs <모델 폴더> gpu|nogpu|nowasmgpu|gpufail|same`

## 사용자가 폰에서 볼 순서 (배포된 뒤 — WebGPU는 https에서만 된다)
아이폰 · 안드로이드 각 1대.
1. https://wingwing-web.vercel.app 을 새로고침한다.
2. ⚙️ → 🎧 쌤 목소리가 `지우기`면 그대로, `받기`면 받는다(400MB, 와이파이).
3. 아직 안 들어 본 장 → 개념 → 오른쪽 아래 🎧. **첫 소리까지 몇 초**인지 센다(전에는 약 20초).
4. 속도를 2×로 바꾸고 5분 듣는다. **끊기는지, 화면이 저절로 새로고침되는지(탭이 죽은 것)** 본다. 2×가 5분 안 끊기면 WebGPU로 돈 것이다(wasm 폰은 1×도 못 따라간다).
5. 듣는 동안 글을 위아래로 밀어 **버벅이는지** 본다.
6. 새로고침하고 🎧 → 들었던 곳은 바로 소리가 나야 한다.
- 소리가 이상하거나(지직 · 뭉갬) 탭이 죽으면 기기 · 브라우저를 알려 준다. 탭이 죽은 기기는 다시 열면 저절로 wasm이 된다.

## 남은 일 · 모르는 것
- **실제 폰 미확인:** 속도 · 메모리(특히 아이폰) · 만드는 동안 스크롤 버벅임(GPU를 화면과 나눠 쓴다) · 귀로 듣는 음질.
- WebGPU 기기는 엔진 파일(28MB, 압축 약 7MB)을 한 번 더 받는다. 모델이 있는 사람만, 노트를 연 지 3초 뒤 뒤에서 받는다.
- `bad`는 계속 남는다. 나중에 고친 뒤 다시 해 보게 하려면 `GPU_KEY` 이름을 바꾼다.
- 아이폰이 뒤로 간 탭을 첫 3문장 전에 없애면 고장이 아닌데도 그 기기는 wasm으로 남을 수 있다(안전한 쪽).
- 헤드리스 탭이 wasm worker 검사 중 3번 죽었다(CPU 100%일 때, worker 코드가 운영과 같던 때). 이후 7번 실행에서는 다시 안 났다. 원인은 확인하지 못했다.
- T3(배속을 모델에서)는 하지 않았다.

## 제안:
- (Lead, **병합 때 같이**) `vite.config.ts`의 `optimizeDeps.include`에 `'onnxruntime-web/webgpu'`를 더한다. 개발 서버가 처음 뜰 때 이 패키지를 못 찾아(확인함) 🎧를 누를 때 새로 묶는다 — 설정의 원래 주석이 말하는 e2e 흔들림(CI)이 생길 수 있다. 배포판과는 상관없다.
- (Lead) `DECISIONS.md`: "12-14 🎧 목소리: WebGPU 되는 기기는 WebGPU, 이상하면 자동으로 wasm(사용자에게 안 보임) — 폰 · 배속에서 따라가려고(12배). 끄기: USE_WEBGPU."
- (Lead) `docs/ARCHITECTURE.md`에 `tts/` 새 파일(workerCore · ttsGpu.worker · gpuPolicy).

보안 영향: 새 패키지 · CSP · 서버 변경 없음. localStorage에 WebGPU 성공 여부 한 칸만 더 남긴다.
