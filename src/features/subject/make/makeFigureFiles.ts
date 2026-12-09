import { checkUpload, UPLOAD_RULES } from '../../../core/uploadPolicy';
import type { DataPort } from '../../../data/port';
import type { SubjectSnapshot } from '../../../types/schema';
import { canvasBlob, cropBox, renderPage } from './pdfpages';
import { isPdf } from './process';
import type { Processed, ProcFigure } from './workbench';

export async function makeFigureFiles(
  port: DataPort, snap: SubjectSnapshot, processed: Processed, figures: ProcFigure[],
  chapters: readonly string[], progress: (i: number) => void,
) {
  const files: { name: string; blob: Blob }[] = [];
  const paths = new Map<string, string>();
  // 가공 직후 같은 화면에서 받는 ZIP에는 방금 올린 그림도 들어간다.
  const assets = figures.some((f) => f.assetId && !snap.assets.some((a) => a.id === f.assetId))
    ? (await port.getSnapshot(snap.subject.id)).assets : snap.assets;
  for (const [i, fig] of figures.entries()) {
    progress(i);
    const asset = assets.find((a) => a.key === fig.key && a.storagePath);
    let blob: Blob | undefined;
    if (asset) {
      const url = await port.getAssetUrl(asset);
      if (url) {
        const response = await fetch(url);
        if (response.ok) blob = await response.blob();
        else if (response.status !== 404) throw new Error(`그림 ${fig.key}을 받지 못했어요.`);
      }
    }
    if (!blob) {
      const pm = Object.values(processed.materials).find((m) => m.short === fig.material);
      const material = snap.materials.find((m) => m.id === pm?.materialId);
      if (!material?.storagePath || !isPdf(material)) continue;
      const page = await renderPage(port, material, fig.pdfPage);
      blob = await canvasBlob(fig.box ? cropBox(page, fig.box) : page, 'image/jpeg');
    }
    const type = checkUpload(blob, 'image', asset?.storagePath ?? '');
    const ext = UPLOAD_RULES.image.types[type]![0];
    const dir = chapters.includes(fig.chapter) ? fig.chapter : `수업/${fig.chapter}`;
    const name = `${dir}/그림/${i + 1}${ext}`;
    files.push({ name, blob });
    paths.set(fig.key, name);
  }
  return { files, paths };
}
