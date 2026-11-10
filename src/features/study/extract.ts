/**
 * 자료 보관함에 올린 파일에서 쪽마다 글자를 뽑는다. PDF는 pdf.js(필요할 때만 불러옴), 텍스트는 그대로.
 * 글자가 거의 없으면(스캔본) 원본을 AI에 첨부하도록 안내한다.
 */
export type Extracted = { pageCount: number; pages: { page: number; text: string }[] };

export async function extractFile(file: File, onProgress?: (page: number, total: number) => void): Promise<Extracted> {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return extractPdf(file, onProgress);
  const text = await file.text();
  return { pageCount: 1, pages: [{ page: 1, text: text.trim() }] };
}

async function extractPdf(file: File, onProgress?: (page: number, total: number) => void): Promise<Extracted> {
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
      onProgress?.(n, doc.numPages);
    }
    return { pageCount: doc.numPages, pages };
  } finally {
    void task.destroy();
  }
}

/** 쪽당 글자가 이보다 적으면 스캔본으로 본다 */
export const SPARSE_CHARS_PER_PAGE = 40;
export const pageCharsOf = (pages: Extracted['pages'] = []) => pages.map((p) => p.text.length);
export const charCount = (m: { pageChars?: number[]; pages?: Extracted['pages'] }) => (m.pageChars ?? pageCharsOf(m.pages)).reduce((n, c) => n + c, 0);
/** 글자를 거의 못 뽑은 PDF(스캔본). 텍스트 파일은 글자가 전부라 해당 없음 */
export const isSparse = (m: { name: string; pageCount: number; pageChars?: number[]; pages?: Extracted['pages'] }) =>
  /\.pdf$/i.test(m.name) && charCount(m) < Math.max(1, m.pageCount) * SPARSE_CHARS_PER_PAGE;

/**
 * 보관함에 들어온 파일을 사이트가 나눈다: PDF·교재 글 = 강의노트, 녹음 전사본·메모 = 수업 기록.
 * 전사본 신호: 시간 표시(00:12)가 여러 번, "참석자/화자", 또는 파일 이름에 녹음·전사·메모·수업.
 * 날짜는 파일 이름 → 본문 첫 줄 순서로 찾고, 없으면 오늘.
 */
export function classifyText(name: string, text: string, today: string): { kind: 'material' } | { kind: 'lecture'; date: string } {
  const stamps = (text.match(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g) ?? []).length;
  const looksLecture = /녹음|전사|메모|수업|transcript|memo|record/i.test(name) || /참석자|화자\s*\d|speaker\s*\d/i.test(text) || stamps >= 3;
  if (!looksLecture) return { kind: 'material' };
  return { kind: 'lecture', date: findDate(name, today) ?? findDate(text.slice(0, 300), today) ?? today };
}

function findDate(s: string, today: string): string | null {
  const year = today.slice(0, 4);
  const p = (n: string | number) => String(n).padStart(2, '0');
  let m = /(20\d{2})[-./년 ]\s*(\d{1,2})[-./월 ]\s*(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${p(m[2]!)}-${p(m[3]!)}`;
  m = /(20\d{2})(\d{2})(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /(\d{1,2})월\s*(\d{1,2})일/.exec(s);
  if (m) return `${year}-${p(m[1]!)}-${p(m[2]!)}`;
  m = /(?:^|[^\d])(0[1-9]|1[0-2])[-.]?([0-3]\d)(?:[^\d]|$)/.exec(s);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 31) return `${year}-${m[1]}-${m[2]}`;
  return null;
}
