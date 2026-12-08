/**
 * 보관함에 올린 원본 PDF(쪽 범위 조각일 수도)에서 쪽을 그림으로 그리고, 그림 위치(0~1000)대로 자른다.
 * ② 가공 zip의 쪽 그림, 스캔 교재 그림 자르기, 슬라이드 쪽 그림(fig:c2-p17)에 쓴다.
 * 그림은 모두 같은 확대율 — 쪽 전체 폭 ≈ 1300px (docs/WORKFLOW.md 그림 확대율 규칙: 화면이 원본 폭에 비례해 줄여 그린다)
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { DataPort } from '../../../data/port';
import type { Id, Material } from '../../../types/schema';
import { pdfDecoderOptions } from '../pdfDecoders';
// pdf-lib은 쓸 때만 받는다 (첫 화면 번들에서 뺀다)
const pdfLib = () => import('pdf-lib');

export const PAGE_WIDTH = 1300;

type Loaded = { doc: PDFDocumentProxy; from: number };
const cache = new Map<string, Promise<Loaded>>();

async function pdfjs() {
  const [lib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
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
      const lib = await pdfjs();
      // BinaryDataFactory는 타입에 없는 옵션이라 넓혀서 넘긴다 (pdf.js api.js getDocument가 src.BinaryDataFactory를 읽는다)
      const params = { data, ...pdfDecoderOptions } as Parameters<typeof lib.getDocument>[0];
      return { doc: await lib.getDocument(params).promise, from: parts[i]?.from ?? 1 };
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
  const p = await loaded.doc.getPage(index);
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

/**
 * 쪽 PDF: 여러 자료의 쪽을 주어진 순서대로 한 PDF로 (zip과 같이 올려 AI가 쪽을 직접 본다 — 12/1 가공에서 zip 안 쪽 그림은 못 보고 따로 올린 PDF는 봤다).
 * n째 쪽 = refs[n-1]. 원본 조각은 한 번씩만 받는다.
 */
export async function pagesPdf(port: DataPort, materials: Material[], refs: { materialId: Id; pdfPage: number }[], onStep: (s: string) => void = () => {}): Promise<Blob> {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  const loaded = new Map<string, Promise<Awaited<ReturnType<typeof PDFDocument.load>>>>();
  for (const [k, r] of refs.entries()) {
    const m = materials.find((x) => x.id === r.materialId);
    if (!m) throw new Error('쪽 PDF: 자료를 찾지 못했어요');
    const parts = m.fileParts?.length ? m.fileParts : [{ from: 1, through: m.pageCount }];
    const i = parts.findIndex((x) => r.pdfPage >= x.from && r.pdfPage <= x.through);
    if (i < 0) throw new Error(`${m.name} ${r.pdfPage}쪽이 원본에 없어요`);
    const key = `${m.id}:${i}`;
    if (!loaded.has(key)) loaded.set(key, (async () => {
      const url = await port.getMaterialFileUrl(m, i);
      if (!url) throw new Error(`${m.name}: 원본 파일이 없어요`);
      return PDFDocument.load(await (await fetch(url)).arrayBuffer(), { ignoreEncryption: true });
    })());
    onStep(`쪽 PDF ${k + 1}/${refs.length}`);
    const src = await loaded.get(key)!;
    const [page] = await out.copyPages(src, [r.pdfPage - parts[i]!.from]);
    out.addPage(page!);
  }
  const bytes = await out.save();
  return new Blob([bytes.slice().buffer], { type: 'application/pdf' });
}

/** 다 쓴 원본은 메모리에서 내린다 */
export function forgetPdfs() {
  for (const p of cache.values()) void p.then((l) => l.doc.cleanup()).catch(() => {});
  cache.clear();
}
