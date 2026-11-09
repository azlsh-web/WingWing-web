/**
 * pdf.js 래퍼. 파싱은 pdf.js 워커, 그리기는 pdf.js 렌더러 워커(OffscreenCanvas)에서 한다.
 * 렌더러 워커를 못 쓰는 브라우저는 pdf.js가 메인 스레드로 대체하므로, 그때는 onContinue로 틈틈이 양보한다.
 */
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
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
  close(): void;
};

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

  return {
    name: file.name,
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
