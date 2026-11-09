/**
 * 캔버스 영역 → 이미지 Blob. 가능하면 워커에서 인코딩하고, 안 되면 메인 스레드로 대체한다.
 */
import type { CropRequest, CropResponse } from './crop.worker';

export const IMAGE_TYPE = 'image/webp';
export const IMAGE_QUALITY = 0.85;

let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;
const pending = new Map<number, { resolve: (b: Blob) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./crop.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<CropResponse>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.blob) p.resolve(e.data.blob);
      else p.reject(new Error(e.data.error ?? '인코딩 실패'));
    };
    worker.onerror = () => {
      // 워커를 못 띄우면 이후로는 메인 스레드에서 한다
      workerBroken = true;
      worker = null;
      for (const p of pending.values()) p.reject(new Error('인코딩 워커 오류'));
      pending.clear();
    };
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

function encodeOnMain(source: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const g = c.getContext('2d');
  if (!g) return Promise.reject(new Error('2d 컨텍스트를 만들 수 없습니다.'));
  g.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 만들 수 없습니다.'))), IMAGE_TYPE, IMAGE_QUALITY),
  );
}

/** source의 (sx, sy, sw, sh) 픽셀 영역을 webp(미지원 브라우저는 png)로 */
export async function encodeRegion(source: HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number): Promise<Blob> {
  const w = getWorker();
  if (w && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(source, sx, sy, sw, sh);
      const id = ++seq;
      return await new Promise<Blob>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        w.postMessage({ id, bitmap, type: IMAGE_TYPE, quality: IMAGE_QUALITY } satisfies CropRequest, [bitmap]);
      });
    } catch {
      // 아래 메인 스레드 경로로
    }
  }
  return encodeOnMain(source, sx, sy, sw, sh);
}
