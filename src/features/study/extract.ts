/**
 * 자료 보관함에 올린 파일에서 쪽마다 글자를 뽑는다. PDF는 pdf.js(필요할 때만 불러옴), 텍스트는 그대로.
 * 글자가 거의 없으면(스캔본) 원본을 AI에 첨부하도록 안내한다.
 */
export type Extracted = { pageCount: number; pages: { page: number; text: string }[] };

export async function extractFile(file: File): Promise<Extracted> {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return extractPdf(file);
  const text = await file.text();
  return { pageCount: 1, pages: [{ page: 1, text: text.trim() }] };
}

async function extractPdf(file: File): Promise<Extracted> {
  // 첫 화면을 가볍게: pdf.js는 PDF를 올릴 때만 불러온다
  const [{ GlobalWorkerOptions, getDocument }, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    const pages: Extracted['pages'] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const text = content.items
        .flatMap((it) => ('str' in it ? [it.str + (it.hasEOL ? '\n' : ' ')] : []))
        .join('')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n+/g, '\n')
        .trim();
      pages.push({ page: n, text });
      page.cleanup();
    }
    return { pageCount: doc.numPages, pages };
  } finally {
    void task.destroy();
  }
}

/** 쪽당 글자가 이보다 적으면 스캔본으로 본다 */
export const SPARSE_CHARS_PER_PAGE = 40;
export const charCount = (pages: Extracted['pages'] = []) => pages.reduce((n, p) => n + p.text.length, 0);
export const isSparse = (m: { pageCount: number; pages?: Extracted['pages'] }) => charCount(m.pages) < Math.max(1, m.pageCount) * SPARSE_CHARS_PER_PAGE;
