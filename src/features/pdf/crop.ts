/**
 * FigureDraft(쪽 + bbox)대로 잘라 이미지 Blob을 만들고 DataPort로 올린다. 원본 PDF는 올리지 않는다.
 */
import type { DataPort } from '../../data/port';
import type { Asset, BBox, FigureDraft, Id } from '../../types/schema';
import { encodeRegion } from './encode';
import { isFullPage, normalizeBBox, toPixelRect } from './geometry';
import { releaseCanvas, type LoadedPdf } from './pdf';

export type CropItem = FigureDraft & { finalKey: string };

export type CroppedFigure = {
  key: string;
  page: number;
  caption: string;
  blob: Blob;
  usedFullPage: boolean;
  /** 실제로 자른 영역. 페이지 전체면 없음 */
  bbox?: BBox;
  /** 사람에게 보여 줄 대체 사유 (예: "bbox가 페이지 밖이라 페이지 전체를 썼습니다") */
  warning?: string;
};

export type CropOptions = {
  /** 자르기 전에 그리는 페이지 너비(px). 슬라이드 한 장의 일부도 선명하게 보이도록 넉넉히 */
  renderWidth?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
};

/** 실제로 쓸 쪽과 영역. 순수 계산이라 테스트한다 */
export function resolveCrop(f: FigureDraft, pageCount: number): { page: number; bbox: BBox | null; usedFullPage: boolean; warning?: string } {
  if (!Number.isInteger(f.page) || f.page < 1 || f.page > pageCount) {
    const page = Math.min(pageCount, Math.max(1, Math.round(Number.isFinite(f.page) ? f.page : 1)));
    return { page, bbox: null, usedFullPage: true, warning: `${f.page}쪽이 PDF(전체 ${pageCount}쪽)에 없어 ${page}쪽 전체를 넣었습니다. 쪽을 확인하세요.` };
  }
  if (!f.bbox) return { page: f.page, bbox: null, usedFullPage: true, warning: '영역 정보가 없어 페이지 전체를 썼습니다.' };
  const b = normalizeBBox(f.bbox);
  if (!b) return { page: f.page, bbox: null, usedFullPage: true, warning: '영역이 페이지를 벗어나거나 너무 작아 페이지 전체를 썼습니다.' };
  if (isFullPage(b)) return { page: f.page, bbox: null, usedFullPage: false };
  return { page: f.page, bbox: b, usedFullPage: false };
}

/** bbox가 없거나 이상하면 페이지 전체로 대체하고 usedFullPage=true. 결과 순서는 입력 순서와 같다 */
export async function cropFigures(doc: LoadedPdf, figures: CropItem[], opts: CropOptions = {}): Promise<CroppedFigure[]> {
  const renderWidth = opts.renderWidth ?? 2000;
  const resolved = figures.map((f) => ({ f, r: resolveCrop(f, doc.pageCount) }));
  const byPage = new Map<number, number[]>();
  resolved.forEach(({ r }, i) => byPage.set(r.page, [...(byPage.get(r.page) ?? []), i]));

  const out: (CroppedFigure | undefined)[] = new Array(figures.length);
  let done = 0;
  opts.onProgress?.(0, figures.length);
  // 같은 쪽의 그림은 한 번만 그려서 여러 개를 자른다
  for (const [page, indexes] of [...byPage].sort((a, b) => a[0] - b[0])) {
    opts.signal?.throwIfAborted();
    const canvas = await doc.renderToCanvas(page, renderWidth);
    try {
      for (const i of indexes) {
        opts.signal?.throwIfAborted();
        const { f, r } = resolved[i]!;
        const rect = r.bbox ? toPixelRect(r.bbox, canvas.width, canvas.height) : { sx: 0, sy: 0, sw: canvas.width, sh: canvas.height };
        const blob = await encodeRegion(canvas, rect.sx, rect.sy, rect.sw, rect.sh);
        out[i] = {
          key: f.finalKey,
          page: r.page,
          caption: f.caption,
          blob,
          usedFullPage: r.usedFullPage,
          ...(r.bbox ? { bbox: r.bbox } : {}),
          ...(r.warning ? { warning: r.warning } : {}),
        };
        opts.onProgress?.(++done, figures.length);
      }
    } finally {
      releaseCanvas(canvas);
    }
  }
  return out.filter((c): c is CroppedFigure => !!c);
}

/**
 * 자른 그림을 올린다. 이미 올린 key(skipKeys)는 건너뛰어, 중간에 실패해도 다시 누르면 이어서 올린다.
 */
export async function uploadFigures(
  port: DataPort,
  input: { subjectId: Id; materialId?: Id; figures: CroppedFigure[]; skipKeys?: ReadonlySet<string>; onUploaded?: (asset: Asset) => void },
): Promise<Asset[]> {
  const assets: Asset[] = [];
  for (const c of input.figures) {
    if (input.skipKeys?.has(c.key)) continue;
    const asset = await port.uploadAsset({
      subjectId: input.subjectId,
      key: c.key,
      blob: c.blob,
      caption: c.caption,
      page: c.page,
      ...(input.materialId ? { materialId: input.materialId } : {}),
      ...(c.bbox ? { bbox: c.bbox } : {}),
    });
    assets.push(asset);
    input.onUploaded?.(asset);
  }
  return assets;
}
