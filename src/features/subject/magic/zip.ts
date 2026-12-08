/**
 * ChatGPT가 주는 그림 zip(fig_1.png …)을 브라우저에서 푼다. 라이브러리 없이 zip 목차를 읽고
 * 압축은 브라우저 내장 DecompressionStream('deflate-raw')으로 푼다.
 */
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export const imageType = (name: string) => TYPES[name.split('.').pop()?.toLowerCase() ?? ''];
/** "그림/fig_1.png" → "fig_1" */
export const figKey = (name: string) => name.split('/').pop()!.replace(/\.[^.]+$/, '').trim();

/** zip 안 그림만 */
export async function readZip(file: Blob): Promise<{ name: string; blob: Blob }[]> {
  return (await readZipEntries(file)).filter((e) => imageType(e.name)).map((e) => ({ name: e.name, blob: new Blob([e.blob], { type: imageType(e.name) }) }));
}

/**
 * zip 안 파일 이름: UTF-8 표시가 있으면 UTF-8, 없으면 UTF-8로 읽어 보고 깨지면 한글 윈도 인코딩(CP949)으로.
 * 한글 윈도의 '압축(zip) 폴더'로 다시 묶은 결과 zip은 이름이 CP949라 그대로 읽으면 7장/개념.md를 못 찾는다(2026-12-08 너그러운 수신)
 */
function zipName(bytes: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder().decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('euc-kr').decode(bytes); }
}

/** zip 안 파일 전부 (폴더·맥 찌꺼기 제외) */
export async function readZipEntries(file: Blob): Promise<{ name: string; blob: Blob }[]> {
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
    const name = zipName(buf.subarray(p + 46, p + 46 + nameLen), (dv.getUint16(p + 8, true) & 0x800) !== 0);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/') || name.includes('__MACOSX')) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = buf.slice(start, start + size);
    let bytes: Blob;
    if (method === 0) bytes = new Blob([data]);
    else if (method === 8) bytes = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    else continue;
    out.push({ name, blob: bytes });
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

// ── zip 만들기 (압축 없이 담기). ⚔️ 문제 만들기에서 범위의 그림을 AI에 함께 첨부할 때 쓴다
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function makeZip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const name = enc.encode(f.name);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); // UTF-8 이름
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const head = new Uint8Array(46 + name.length);
    const hv = new DataView(head.buffer);
    hv.setUint32(0, 0x02014b50, true); hv.setUint16(4, 20, true); hv.setUint16(6, 20, true); hv.setUint16(8, 0x0800, true);
    hv.setUint32(16, crc, true); hv.setUint32(20, data.length, true); hv.setUint32(24, data.length, true);
    hv.setUint16(28, name.length, true); hv.setUint32(42, offset, true);
    head.set(name, 46);
    parts.push(local, data);
    central.push(head);
    offset += local.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, size, true); ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end] as BlobPart[], { type: 'application/zip' });
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
/** 그림 blob의 파일 이름: key + 확장자 */
export const figureFileName = (key: string, blob: Blob) => `${key}.${EXT[blob.type] ?? 'png'}`;

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
