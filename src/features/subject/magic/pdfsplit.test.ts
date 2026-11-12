import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { slicePdf, splitPdf } from './pdfsplit';

async function makePdf(pages: number): Promise<Blob> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([200 + i, 200]); // 쪽마다 너비를 달리해 어느 쪽인지 알아본다
  return new Blob([(await doc.save()).slice().buffer], { type: 'application/pdf' });
}
const widths = async (b: Blob) => (await PDFDocument.load(await b.arrayBuffer())).getPages().map((p) => p.getWidth());

describe('큰 PDF 나누기', () => {
  it('크기 상한에 맞게 쪽 범위로 나누고, 빠진 쪽이 없다', async () => {
    const file = await makePdf(20);
    const parts = await splitPdf(file, Math.ceil(file.size / 3));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts[0]!.from).toBe(1);
    expect(parts.at(-1)!.through).toBe(20);
    for (let i = 1; i < parts.length; i++) expect(parts[i]!.from).toBe(parts[i - 1]!.through + 1);
  });

  it('여러 조각에 걸친 쪽 범위만 잘라 새 PDF 하나로', async () => {
    const parts = await splitPdf(await makePdf(20), 1); // 상한이 아주 작으면 한 쪽씩
    expect(parts).toHaveLength(20);
    expect(await widths(await slicePdf(parts, 5, 8))).toEqual([204, 205, 206, 207]);
  });
});
