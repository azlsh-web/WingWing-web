/**
 * pdf.js 래퍼. 파싱은 pdf.js 워커, 그리기는 pdf.js 렌더러 워커(OffscreenCanvas)에서 한다.
 * 렌더러 워커를 못 쓰는 브라우저는 pdf.js가 메인 스레드로 대체하므로, 그때는 onContinue로 틈틈이 양보한다.
 */
import { GlobalWorkerOptions, OPS, Util, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import type { MaterialContent } from '../../types/schema';
import rendererSrc from 'pdfjs-dist/build/pdf.renderer.min.mjs?url';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { encodeRegion } from './encode';

GlobalWorkerOptions.workerSrc = workerSrc;
GlobalWorkerOptions.rendererSrc = rendererSrc;

/** 한 장의 캔버스 픽셀 상한. 큰 페이지에서 메모리가 터지지 않게 */
const MAX_PIXELS = 8_000_000;

export type PageSize = { width: number; height: number };

const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

export type LoadedPdf = {
  name: string;
  pageCount: number;
  pageSize(page: number): Promise<PageSize>;
  /** 페이지를 캔버스로. 다 쓴 캔버스는 releaseCanvas로 돌려준다 */
  renderToCanvas(page: number, maxWidth: number): Promise<HTMLCanvasElement>;
  renderPage(page: number, maxWidth?: number): Promise<Blob>;
  /** 쪽마다 글자와, 문서에 들어 있는 그림(이미지)의 정확한 위치 */
  extract(): Promise<MaterialContent>;
  close(): void;
};

type Matrix = [number, number, number, number, number, number];
const IMAGE_OPS = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
/** 이보다 작은 그림(아이콘·로고)과 쪽을 거의 덮는 그림(배경)은 후보에서 뺀다 */
const MIN_AREA = 0.02;
const MAX_AREA = 0.92;
const MAX_PER_PAGE = 6;

export function releaseCanvas(c: HTMLCanvasElement) {
  // 너비를 0으로 하면 브라우저가 픽셀 메모리를 바로 놓는다
  c.width = 0;
  c.height = 0;
}

export async function openPdf(file: File): Promise<LoadedPdf> {
  const data = new Uint8Array(await file.arrayBuffer());
  const task = getDocument({ data });
  const doc: PDFDocumentProxy = await task.promise;
  // 렌더링은 한 번에 한 쪽씩: 큰 캔버스 여러 장이 동시에 메모리에 올라가지 않게
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job, job);
    queue = next.catch(() => undefined);
    return next;
  };

  const checkPage = (page: number) => {
    if (!Number.isInteger(page) || page < 1 || page > doc.numPages) {
      throw new Error(`${page}쪽은 없습니다 (전체 ${doc.numPages}쪽).`);
    }
  };

  async function pageSize(page: number): Promise<PageSize> {
    checkPage(page);
    const p = await doc.getPage(page);
    const v = p.getViewport({ scale: 1 });
    return { width: v.width, height: v.height };
  }

  function renderToCanvas(page: number, maxWidth: number): Promise<HTMLCanvasElement> {
    checkPage(page);
    return serial(async () => {
      const p = await doc.getPage(page);
      const base = p.getViewport({ scale: 1 });
      let scale = maxWidth / base.width;
      if (base.width * base.height * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (base.width * base.height));
      const viewport = p.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const task = p.render({ canvas, viewport, background: '#ffffff' });
      task.onContinue = (cont: () => void) => setTimeout(cont, 0);
      await task.promise;
      p.cleanup();
      await yieldToUi();
      return canvas;
    });
  }

  async function extract(): Promise<MaterialContent> {
    const pages: MaterialContent['pages'] = [];
    const figures: MaterialContent['figures'] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const p = await doc.getPage(n);
      const viewport = p.getViewport({ scale: 1 });
      const content = await p.getTextContent();
      // 글자: 줄바꿈 표시(hasEOL)를 살리고 공백은 줄인다
      const items = content.items.flatMap((it) => ('str' in it ? [it] : []));
      const text = items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
      pages.push({ page: n, text });

      // 그림: 연산 목록을 따라 변환 행렬을 쌓고, 그림 연산마다 단위 정사각형을 쪽 좌표로 옮긴다
      const ops = await p.getOperatorList();
      let ctm: Matrix = [1, 0, 0, 1, 0, 0];
      const stack: Matrix[] = [];
      const found: { x: number; y: number; w: number; h: number }[] = [];
      ops.fnArray.forEach((fn, i) => {
        const args = ops.argsArray[i] as unknown[];
        if (fn === OPS.save) stack.push(ctm);
        else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
        else if (fn === OPS.transform) ctm = Util.transform(ctm, args as Matrix) as Matrix;
        else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (Array.isArray(args[0])) ctm = Util.transform(ctm, args[0] as Matrix) as Matrix; }
        else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
        else if (IMAGE_OPS.has(fn)) {
          const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => viewport.convertToViewportPoint(ctm[0] * x! + ctm[2] * y! + ctm[4], ctm[1] * x! + ctm[3] * y! + ctm[5]));
          const xs = pts.map((q) => q[0]! / viewport.width);
          const ys = pts.map((q) => q[1]! / viewport.height);
          const x = Math.max(0, Math.min(...xs));
          const y = Math.max(0, Math.min(...ys));
          const w = Math.min(1, Math.max(...xs)) - x;
          const h = Math.min(1, Math.max(...ys)) - y;
          const area = w * h;
          if (area < MIN_AREA || area > MAX_AREA) return;
          if (found.some((f) => Math.abs(f.x - x) < 0.01 && Math.abs(f.y - y) < 0.01 && Math.abs(f.w - w) < 0.01)) return;
          found.push({ x, y, w, h });
        }
      });
      // 큰 그림부터, 쪽마다 몇 개만
      found.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MAX_PER_PAGE).sort((a, b) => a.y - b.y || a.x - b.x).forEach((bbox, k) => {
        const round = (v: number) => Math.round(v * 1000) / 1000;
        // 그림 바로 아래(없으면 위)의 글을 캡션 힌트로
        const near = items
          .map((it) => { const [vx, vy] = viewport.convertToViewportPoint(it.transform[4] as number, it.transform[5] as number); return { s: it.str, x: vx! / viewport.width, y: vy! / viewport.height }; })
          .filter((t) => t.s.trim() && t.x >= bbox.x - 0.05 && t.x <= bbox.x + bbox.w && t.y > bbox.y + bbox.h && t.y < bbox.y + bbox.h + 0.12)
          .map((t) => t.s).join(' ').trim().slice(0, 80);
        figures.push({ key: `fig_p${n}_${k + 1}`, page: n, bbox: { x: round(bbox.x), y: round(bbox.y), w: round(bbox.w), h: round(bbox.h) }, ...(near ? { near } : {}) });
      });
      p.cleanup();
      await yieldToUi();
    }
    return { pages, figures };
  }

  return {
    name: file.name,
    extract,
    pageCount: doc.numPages,
    pageSize,
    renderToCanvas,
    async renderPage(page, maxWidth = 1200) {
      const c = await renderToCanvas(page, maxWidth);
      try {
        return await encodeRegion(c, 0, 0, c.width, c.height);
      } finally {
        releaseCanvas(c);
      }
    },
    close() {
      // 로딩 작업을 없애야 pdf.js 워커가 문서를 놓는다
      void task.destroy();
    },
  };
}
