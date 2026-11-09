/**
 * PDF 그림 파이프라인 — 소유: D3. (L0: 계약 시그니처만)
 * 브라우저에서 pdf.js로 렌더링하고, FigureDraft(쪽 + bbox)대로 잘라 Blob을 만든다. 원본 PDF는 올리지 않는다.
 * 확인 화면 컴포넌트(FigureReview)는 D3가 이 폴더에 추가하고 이 파일에서 내보낸다.
 */
import type { FigureDraft } from '../../types/schema';

export type PdfDoc = {
  name: string;
  pageCount: number;
  /** 페이지(1부터)를 이미지로. maxWidth는 픽셀 */
  renderPage(page: number, maxWidth?: number): Promise<Blob>;
  close(): void;
};

export type CroppedFigure = { key: string; page: number; caption: string; blob: Blob; usedFullPage: boolean };

export async function loadPdf(file: File): Promise<PdfDoc> {
  void file;
  throw new Error('loadPdf는 세션 D3에서 구현한다.');
}

/** bbox가 없거나 이상하면 페이지 전체로 대체하고 usedFullPage=true */
export async function cropFigures(doc: PdfDoc, figures: (FigureDraft & { finalKey: string })[]): Promise<CroppedFigure[]> {
  void doc;
  void figures;
  throw new Error('cropFigures는 세션 D3에서 구현한다.');
}
