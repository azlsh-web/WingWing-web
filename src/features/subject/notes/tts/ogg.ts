/**
 * 🎧 미리 만든 쌤 목소리를 작게 담기 — 브라우저 내장 Opus 인코더(WebCodecs AudioEncoder)로 줄이고 Ogg 파일로 묶는다.
 * 소리 파일(WAV) 그대로면 1분에 약 5MB라 한 장을 담기 어렵다. 64kbps Opus는 1분에 약 0.5MB이고 말소리는 귀로 차이가 없다.
 * 새 패키지 없이 Ogg 묶기만 직접 한다(RFC 3533 · RFC 7845). 인코더가 없거나 Ogg Opus를 못 트는 브라우저는 null — 부르는 쪽이 WAV로 담는다.
 */

export const OPUS_TYPE = 'audio/ogg; codecs=opus';
const BITRATE = 64_000;
/** libopus가 앞에 붙이는 지연(48kHz 표본 수). 인코더가 알려 주지 않을 때 쓰는 보통 값 */
const PRE_SKIP = 312;

/** Ogg 페이지 검사값: 다항식 0x04c11db7, 초기값 0, 비트 뒤집기 없음 (zlib CRC32와 다르다) */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();
export function oggCrc(bytes: Uint8Array): number {
  let crc = 0;
  for (const b of bytes) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ b) & 0xff]!) >>> 0;
  return crc;
}

/** Opus 묶음 하나에 든 표본 수(48kHz) — 첫 바이트(TOC)로 계산한다 (RFC 6716 3.1) */
export function opusSamples(packet: Uint8Array): number {
  if (!packet.length) return 0;
  const config = packet[0]! >> 3;
  // 한 프레임 길이(2.5ms 단위 ×2 = 48kHz 표본 120개 단위)
  const unit = config < 12 ? [4, 8, 16, 24][config % 4]! : config < 16 ? [4, 8][config % 2]! : [1, 2, 4, 8][config % 4]!;
  const c = packet[0]! & 3;
  const frames = c === 0 ? 1 : c < 3 ? 2 : (packet[1] ?? 0) & 0x3f;
  return frames * unit * 120;
}

type Page = { packets: Uint8Array[]; granule: number; flags: number };

function pageBytes(p: Page, serial: number, seq: number): Uint8Array {
  const lacing: number[] = [];
  for (const pk of p.packets) {
    for (let n = pk.length; ; n -= 255) {
      if (n < 255) { lacing.push(n); break; }
      lacing.push(255);
    }
  }
  const body = p.packets.reduce((s, pk) => s + pk.length, 0);
  const out = new Uint8Array(27 + lacing.length + body);
  const v = new DataView(out.buffer);
  out.set([0x4f, 0x67, 0x67, 0x53]); // "OggS"
  out[5] = p.flags;
  // 표본 위치는 64비트 — 소리 한 문장은 2^32를 넘지 않는다
  v.setUint32(6, p.granule >>> 0, true);
  v.setUint32(10, Math.floor(p.granule / 2 ** 32), true);
  v.setUint32(14, serial, true);
  v.setUint32(18, seq, true);
  out[26] = lacing.length;
  out.set(lacing, 27);
  let at = 27 + lacing.length;
  for (const pk of p.packets) { out.set(pk, at); at += pk.length; }
  v.setUint32(22, oggCrc(out), true);
  return out;
}

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** Opus 묶음들 → Ogg Opus 파일. totalSamples = 원래 소리 길이(48kHz 표본) — 끝에 남는 꼬리를 재생기가 잘라 낸다 */
export function muxOggOpus(packets: Uint8Array[], inputRate: number, totalSamples: number, preSkip = PRE_SKIP, serial = 0x5757_7474): Uint8Array<ArrayBuffer> {
  const head = new Uint8Array(19);
  const hv = new DataView(head.buffer);
  head.set(ascii('OpusHead'));
  head[8] = 1; // 판
  head[9] = 1; // 한 채널
  hv.setUint16(10, preSkip, true);
  hv.setUint32(12, inputRate, true);
  const vendor = ascii('WingWing');
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(ascii('OpusTags'));
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);

  const pages: Page[] = [{ packets: [head], granule: 0, flags: 2 }, { packets: [tags], granule: 0, flags: 0 }];
  const end = preSkip + totalSamples;
  let granule = preSkip;
  let cur: Page = { packets: [], granule: 0, flags: 0 };
  let segs = 0;
  for (const pk of packets) {
    const need = Math.floor(pk.length / 255) + 1;
    if (segs + need > 255 && cur.packets.length) { pages.push(cur); cur = { packets: [], granule: 0, flags: 0 }; segs = 0; }
    cur.packets.push(pk);
    segs += need;
    granule += opusSamples(pk);
    cur.granule = Math.min(granule, end);
  }
  if (cur.packets.length) pages.push(cur);
  const last = pages[pages.length - 1]!;
  last.flags |= 4;
  if (last.packets.length && pages.length > 2) last.granule = end;
  const bytes = pages.map((p, i) => pageBytes(p, serial, i));
  const out = new Uint8Array(bytes.reduce((s, b) => s + b.length, 0));
  let at = 0;
  for (const b of bytes) { out.set(b, at); at += b.length; }
  return out;
}

/** 우리가 만든 WAV(16비트 한 채널) → 표본(−1~1) */
export function wavSamples(wav: ArrayBuffer): { samples: Float32Array<ArrayBuffer>; rate: number } | null {
  if (wav.byteLength < 44) return null;
  const v = new DataView(wav);
  if (v.getUint32(0) !== 0x52494646 || v.getUint16(22, true) !== 1 || v.getUint16(34, true) !== 16) return null;
  const rate = v.getUint32(24, true);
  const n = Math.floor((wav.byteLength - 44) / 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = v.getInt16(44 + i * 2, true) / 0x8000;
  return { samples, rate };
}

let support: Promise<boolean> | null = null;
/** 이 브라우저가 Opus로 줄이고(AudioEncoder) Ogg Opus를 틀 수 있는지 — 둘 중 하나라도 안 되면 WAV로 담는다 */
export function canOpus(rate: number): Promise<boolean> {
  support ??= (async () => {
    if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined' || typeof Audio === 'undefined') return false;
    if (!new Audio().canPlayType(OPUS_TYPE)) return false;
    try {
      const r = await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: rate, numberOfChannels: 1, bitrate: BITRATE });
      return !!r.supported;
    } catch {
      return false;
    }
  })();
  return support;
}

/**
 * WAV → Ogg Opus. 못 하면 null.
 * bitrate: 기기에 남기는 것은 64kbps, Storage에 미리 만들어 두는 것은 자리(무료 1GB)에 맞춰 더 낮게(tools/tts-pregen).
 */
export async function wavToOpus(wav: ArrayBuffer, bitrate = BITRATE): Promise<Blob | null> {
  const pcm = wavSamples(wav);
  if (!pcm || !pcm.samples.length || !(await canOpus(pcm.rate))) return null;
  const packets: Uint8Array[] = [];
  let preSkip = PRE_SKIP;
  let failed = false;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength);
      chunk.copyTo(d);
      packets.push(d);
      // 인코더가 OpusHead를 알려 주면 그 지연 값을 쓴다
      const desc = meta?.decoderConfig?.description;
      if (desc) {
        const b = ArrayBuffer.isView(desc) ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength) : new Uint8Array(desc);
        if (b.length >= 12 && String.fromCharCode(...b.slice(0, 8)) === 'OpusHead') preSkip = b[10]! | (b[11]! << 8);
      }
    },
    error: () => { failed = true; },
  });
  try {
    enc.configure({ codec: 'opus', sampleRate: pcm.rate, numberOfChannels: 1, bitrate });
    const data = new AudioData({ format: 'f32', sampleRate: pcm.rate, numberOfFrames: pcm.samples.length, numberOfChannels: 1, timestamp: 0, data: pcm.samples });
    enc.encode(data);
    data.close();
    await enc.flush();
  } catch {
    failed = true;
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
  if (failed || !packets.length) return null;
  const total = Math.round((pcm.samples.length * 48000) / pcm.rate);
  return new Blob([muxOggOpus(packets, pcm.rate, total, preSkip)], { type: OPUS_TYPE });
}
