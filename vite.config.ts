import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * 글자 인식(tesseract.js) 엔진을 사이트에서 직접 준다 (DECISIONS 2026-12-08 자체 호스팅).
 * 한글·영어 모델(public/ocr/*.traineddata.gz)은 저장소에 두고, 엔진·worker는 node_modules에서 그대로 복사해 버전이 늘 패키지와 같다.
 * 브라우저마다 셋 중 하나만 받는다 (relaxed SIMD · SIMD · 둘 다 없음). LSTM만 쓰므로 -lstm 판만.
 */
function ocrEngine(): Plugin {
  const req = createRequire(import.meta.url)
  const core = dirname(req.resolve('tesseract.js-core/package.json'))
  const files: Record<string, string> = {
    'worker.min.js': join(dirname(req.resolve('tesseract.js/package.json')), 'dist/worker.min.js'),
    ...Object.fromEntries(['tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'].map((f) => [f, join(core, f)])),
  }
  return {
    name: 'ocr-engine',
    configureServer(server) {
      server.middlewares.use((q, s, next) => {
        const name = q.url?.startsWith('/ocr/') ? q.url.slice(5).split('?')[0]! : ''
        const file = files[name]
        if (!file) return next()
        s.setHeader('Content-Type', 'text/javascript')
        s.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [name, file] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(file) })
    },
  }
}

export default defineConfig({
  plugins: [react(), ocrEngine()],
  // 마크다운 그리기 본체는 나중에 받는다(ui/MarkdownView.tsx). 개발 서버가 처음 열 때 이 패키지를 새로 찾으면
  // 페이지를 한 번 새로 고쳐 e2e가 흔들린다 — 처음부터 준비해 둔다 (배포판과는 상관없다). 🎧 목소리 worker의 onnxruntime-web도 같은 까닭
  optimizeDeps: { include: ['react-markdown', 'remark-gfm', 'remark-math', 'rehype-katex', 'onnxruntime-web/wasm', 'onnxruntime-web/webgpu'] },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
