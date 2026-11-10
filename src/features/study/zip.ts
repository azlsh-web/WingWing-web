/**
 * ChatGPT가 주는 그림 zip(fig_1.png …)을 브라우저에서 푼다. 라이브러리 없이 zip 목차를 읽고
 * 압축은 브라우저 내장 DecompressionStream('deflate-raw')으로 푼다.
 */
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export const imageType = (name: string) => TYPES[name.split('.').pop()?.toLowerCase() ?? ''];
/** "그림/fig_1.png" → "fig_1" */
export const figKey = (name: string) => name.split('/').pop()!.replace(/\.[^.]+$/, '').trim();

export async function readZip(file: Blob): Promise<{ name: string; blob: Blob }[]> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // 끝에서 "목차 끝" 표시(EOCD)를 찾는다
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip 파일을 읽지 못했어요.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out: { name: string; blob: Blob }[] = [];
  for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    const type = imageType(name);
    if (!type || name.includes('__MACOSX')) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = buf.slice(start, start + size);
    let bytes: Blob;
    if (method === 0) bytes = new Blob([data]);
    else if (method === 8) bytes = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    else continue;
    out.push({ name, blob: new Blob([bytes], { type }) });
  }
  return out;
}

/** 끌어다 놓은 파일들(zip·그림)에서 그림만 모아 fig 키 → 그림 */
export async function collectFigures(files: File[]): Promise<Map<string, Blob>> {
  const map = new Map<string, Blob>();
  for (const f of files) {
    if (/\.zip$/i.test(f.name) || f.type === 'application/zip') {
      for (const e of await readZip(f)) map.set(figKey(e.name), e.blob);
    } else if (imageType(f.name)) {
      map.set(figKey(f.name), f);
    }
  }
  return map;
}
