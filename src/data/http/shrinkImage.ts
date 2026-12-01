/**
 * 그림을 올리기 전에 줄인다: 긴 변 1600px, WebP (2026-12-01).
 * 화면 폭보다 훨씬 큰 원본 PNG(과목 그림 평균 627kB, 큰 것 2MB · 폰 사진은 몇 MB)가 그림 로딩을 막았다.
 * GIF(움직임) · 이미 작은 그림은 그대로. 줄인 게 더 크거나 브라우저가 WebP를 못 만들면(옛 Safari) 원본.
 */
export const FIG_MAX_PX = 1600;
const SMALL_BYTES = 200_000;

export async function shrinkImage(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/gif' || typeof createImageBitmap !== 'function' || typeof document === 'undefined') return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, FIG_MAX_PX / Math.max(bmp.width, bmp.height));
    if (scale === 1 && blob.size < SMALL_BYTES) { bmp.close(); return blob; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) { bmp.close(); return blob; }
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.85));
    return out && out.type === 'image/webp' && out.size < blob.size ? out : blob;
  } catch {
    return blob; // 못 읽는 그림이면 원본 그대로 (형식 검사는 checkUpload가)
  }
}
