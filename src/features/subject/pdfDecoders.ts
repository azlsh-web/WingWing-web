// 스캔 교재 그림(JPX·JBIG2)은 pdf.js가 wasm 해독기로 푼다 — 빌드가 파일 이름에 해시를 붙여서 이름 → 주소를 직접 넘긴다
import openjpegWasm from 'pdfjs-dist/wasm/openjpeg.wasm?url';
import jbig2Wasm from 'pdfjs-dist/wasm/jbig2.wasm?url';
import qcmsWasm from 'pdfjs-dist/wasm/qcms_bg.wasm?url';

const WASM: Record<string, string> = { 'openjpeg.wasm': openjpegWasm, 'jbig2.wasm': jbig2Wasm, 'qcms_bg.wasm': qcmsWasm };
/** pdf.js BinaryDataFactory 모양 (wasm만 준다. 없는 파일이면 pdf.js가 wasm 없이 해 보다 그림을 비운다) */
class WasmFiles {
  constructor(_opts: unknown) { void _opts; }
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const url = kind === 'wasmUrl' ? WASM[filename] : undefined;
    if (!url) throw new Error(`pdf.js ${kind} ${filename} 없음`);
    return new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
}

export const pdfDecoderOptions = { BinaryDataFactory: WasmFiles, wasmUrl: '/' };
