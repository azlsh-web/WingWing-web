/**
 * 자른 영역을 webp로 인코딩한다. 인코딩은 무거워서 메인 스레드 밖에서 한다.
 */
export type CropRequest = { id: number; bitmap: ImageBitmap; type: string; quality: number };
export type CropResponse = { id: number; blob?: Blob; error?: string };

// tsconfig는 DOM lib만 쓰므로 워커 전역은 필요한 만큼만 타입을 붙인다
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<CropRequest>) => void) | null;
  postMessage(message: CropResponse): void;
};

ctx.onmessage = async (e: MessageEvent<CropRequest>) => {
  const { id, bitmap, type, quality } = e.data;
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const g = canvas.getContext('2d');
    if (!g) throw new Error('2d 컨텍스트를 만들 수 없습니다.');
    g.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type, quality });
    ctx.postMessage({ id, blob } satisfies CropResponse);
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) } satisfies CropResponse);
  }
};
