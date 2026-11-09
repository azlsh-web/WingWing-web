/**
 * PDF 그림 파이프라인 — 소유: D3.
 * 브라우저에서 pdf.js로 렌더링하고(파싱·그리기 모두 워커), FigureDraft(쪽 + bbox)대로 잘라 webp Blob을 만든다.
 * 원본 PDF는 올리지 않는다.
 *
 * 쓰는 법 (뼈대 적용 직전):
 *   <FigureReview subjectId file={pdf} figures={plan.figures} onDone={() => port.applyPlan(plan)} />
 * 확인 화면 없이 바로 자르려면 loadPdf → cropFigures → uploadFigures.
 */
import type { CropItem } from './crop';
import { cropFigures as crop } from './crop';
import { openPdf, type LoadedPdf } from './pdf';

export type PdfDoc = LoadedPdf;
export type { CroppedFigure, CropItem, CropOptions } from './crop';
export { resolveCrop, uploadFigures } from './crop';
export { FigureReview, type FigureReviewProps } from './FigureReview';

export function loadPdf(file: File): Promise<PdfDoc> {
  return openPdf(file);
}

/** bbox가 없거나 이상하면 페이지 전체로 대체하고 usedFullPage=true */
export function cropFigures(doc: PdfDoc, figures: CropItem[], opts?: Parameters<typeof crop>[2]) {
  return crop(doc, figures, opts);
}
