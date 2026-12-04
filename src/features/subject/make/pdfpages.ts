/**
 * 보관함에 올린 원본 PDF(쪽 범위 조각일 수도)에서 쪽을 그림으로 그리고, 그림 위치(0~1000)대로 자른다.
 * ② 가공 zip의 쪽 그림, 스캔 교재 그림 자르기, 슬라이드 쪽 그림(fig:c2-p17)에 쓴다.
 * 그림은 모두 같은 확대율 — 쪽 전체 폭 ≈ 1300px (docs/WORKFLOW.md 그림 확대율 규칙: 화면이 원본 폭에 비례해 줄여 그린다)
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { DataPort } from '../../../data/port';
import type { Material } from '../../../types/schema';
// pdf-lib은 쓸 때만 받는다 (첫 화면 번들에서 뺀다)
const pdfLib = () => import('pdf-lib');
// 스캔 교재 그림(JPX·JBIG2)은 pdf.js가 wasm 해독기로 푼다 — 빌드가 파일 이름에 해시를 붙여서 이름 → 주소를 직접 넘긴다
import openjpegWasm from 'pdfjs-dist/wasm/openjpeg.wasm?url';
import jbig2Wasm from 'pdfjs-dist/wasm/jbig2.wasm?url';
import qcmsWasm from 'pdfjs-dist/wasm/qcms_bg.wasm?url';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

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

export const PAGE_WIDTH = 1300;

type Loaded = { doc: PDFDocumentProxy; from: number };
const cache = new Map<string, Promise<Loaded>>();

async function pdfjs() {
  const lib = await import('pdfjs-dist');
  lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  return lib;
}

export async function openPdf(data: Uint8Array) {
  const lib = await pdfjs();
  // BinaryDataFactory는 pdf.js가 읽지만 공개 타입에는 없다.
  const params = { data, BinaryDataFactory: WasmFiles, wasmUrl: '/' } as Parameters<typeof lib.getDocument>[0];
  return lib.getDocument(params);
}

/** 원본에서 PDF 쪽 page가 든 조각을 연다 (조각마다 한 번만 받는다) */
async function partOf(port: DataPort, m: Material, page: number): Promise<{ loaded: Loaded; index: number }> {
  const parts = m.fileParts ?? [];
  const i = parts.length ? parts.findIndex((p) => page >= p.from && page <= p.through) : 0;
  if (i < 0) throw new Error(`${m.name} ${page}쪽이 원본에 없어요`);
  const key = `${m.id}:${i}`;
  let got = cache.get(key);
  if (!got) {
    got = (async () => {
      const url = await port.getMaterialFileUrl(m, i);
      if (!url) throw new Error(`${m.name}: 원본 파일이 없어요 (글자만 저장됨)`);
      const data = new Uint8Array(await (await fetch(url)).arrayBuffer());
      return { doc: await (await openPdf(data)).promise, from: parts[i]?.from ?? 1 };
    })();
    cache.set(key, got);
    got.catch(() => cache.delete(key));
  }
  const loaded = await got;
  return { loaded, index: page - loaded.from + 1 };
}

/** PDF 쪽 하나를 쪽 폭 width로 그린다 */
export async function renderPage(port: DataPort, m: Material, page: number, width = PAGE_WIDTH): Promise<HTMLCanvasElement> {
  const { loaded, index } = await partOf(port, m, page);
  return renderPdfPage(loaded.doc, index, width);
}

export async function renderPdfPage(doc: PDFDocumentProxy, index: number, width = PAGE_WIDTH): Promise<HTMLCanvasElement> {
  const p = await doc.getPage(index);
  const base = p.getViewport({ scale: 1 });
  const viewport = p.getViewport({ scale: width / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // intent print: 화면용(display)은 requestAnimationFrame으로 나눠 그려서 탭이 뒤에 있으면(ChatGPT 탭으로 넘어가면) 멈춘다
  await p.render({ canvasContext: ctx, viewport, canvas, intent: 'print' }).promise;
  p.cleanup();
  return canvas;
}

/** 0~1000 위치 [왼, 위, 오른, 아래]로 자른다 (조금 여유를 둔다 — AI가 준 상자가 가장자리를 살짝 자를 때가 많다) */
export function cropBox(canvas: HTMLCanvasElement, box: [number, number, number, number], pad = 8): HTMLCanvasElement {
  const [l, t, r, b] = box.map((v, i) => Math.round(((i % 2 ? canvas.height : canvas.width) * v) / 1000)) as [number, number, number, number];
  const x = Math.max(0, l - pad);
  const y = Math.max(0, t - pad);
  const w = Math.min(canvas.width, r + pad) - x;
  const h = Math.min(canvas.height, b + pad) - y;
  const out = document.createElement('canvas');
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  out.getContext('2d')!.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return out;
}

export const canvasBlob = (canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg' = 'image/png', quality = 0.82) =>
  new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했어요'))), type, quality));

/** 원본(조각들)에서 from~through쪽만 모아 새 PDF (③ 장 PDF, ② 쪽 PDF) */
export async function slicePages(port: DataPort, m: Material, pages: number[]): Promise<Blob> {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  const parts = m.fileParts?.length ? m.fileParts : [{ from: 1, through: m.pageCount }];
  for (const [i, part] of parts.entries()) {
    const want = pages.filter((p) => p >= part.from && p <= part.through);
    if (!want.length) continue;
    const url = await port.getMaterialFileUrl(m, i);
    if (!url) throw new Error(`${m.name}: 원본 파일이 없어요`);
    const src = await PDFDocument.load(await (await fetch(url)).arrayBuffer(), { ignoreEncryption: true });
    for (const page of await out.copyPages(src, want.map((p) => p - part.from))) out.addPage(page);
  }
  const bytes = await out.save();
  return new Blob([bytes.slice().buffer], { type: 'application/pdf' });
}

/** 다 쓴 원본은 메모리에서 내린다 */
export function forgetPdfs() {
  for (const p of cache.values()) void p.then((l) => l.doc.cleanup()).catch(() => {});
  cache.clear();
}
