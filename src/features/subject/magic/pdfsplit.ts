/**
 * 큰 PDF 다루기 — 저장할 때는 쪽 범위 조각으로 나누고(파일 하나 50MB 상한),
 * AI에 보낼 때는 이번에 다룰 쪽만 잘라 새 PDF로 만든다(원본 통째로 보내면 AI가 못 받거나 앞부분만 본다).
 */
// pdf-lib(약 400kB)은 🪄에서 PDF를 나눌 때만 받는다 — 첫 화면 번들에서 뺀다 (2026-12-01)
import type { PDFDocument } from 'pdf-lib';
const pdfLib = () => import('pdf-lib');

export type PdfPart = { from: number; through: number; blob: Blob };

/** 조각 하나의 목표 크기 (저장 상한 45MB보다 넉넉히 작게) */
export const PART_BYTES = 35 * 1024 * 1024;

const load = async (blob: Blob) => (await pdfLib()).PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true });
const range = (from: number, through: number) => Array.from({ length: through - from + 1 }, (_, i) => from - 1 + i);

async function pagesOf(src: PDFDocument, indices: number[]): Promise<Blob> {
  const doc = await (await pdfLib()).PDFDocument.create();
  for (const p of await doc.copyPages(src, indices)) doc.addPage(p);
  const bytes = await doc.save();
  return new Blob([bytes.slice().buffer], { type: 'application/pdf' });
}

/** 쪽 범위로 나눈다. 조각이 maxBytes를 넘으면 반으로 더 나눈다(그림이 몰린 쪽 대비) */
export async function splitPdf(file: Blob, maxBytes = PART_BYTES, onProgress?: (done: number, total: number) => void): Promise<PdfPart[]> {
  const src = await load(file);
  const total = src.getPageCount();
  const out: PdfPart[] = [];
  async function put(from: number, through: number) {
    const blob = await pagesOf(src, range(from, through));
    if (blob.size > maxBytes && through > from) {
      const mid = Math.floor((from + through) / 2);
      await put(from, mid);
      await put(mid + 1, through);
      return;
    }
    out.push({ from, through, blob });
    onProgress?.(through, total);
  }
  const per = Math.max(1, Math.ceil(total / Math.max(1, Math.ceil(file.size / maxBytes))));
  for (let f = 1; f <= total; f += per) await put(f, Math.min(total, f + per - 1));
  return out;
}

/** 여러 조각에서 from~through쪽만 모아 새 PDF 하나로 */
export async function slicePdf(parts: PdfPart[], from: number, through: number): Promise<Blob> {
  const doc = await (await pdfLib()).PDFDocument.create();
  for (const p of parts) {
    const a = Math.max(from, p.from);
    const b = Math.min(through, p.through);
    if (a > b) continue;
    const src = await load(p.blob);
    for (const page of await doc.copyPages(src, range(a - p.from + 1, b - p.from + 1))) doc.addPage(page);
  }
  const bytes = await doc.save();
  return new Blob([bytes.slice().buffer], { type: 'application/pdf' });
}
