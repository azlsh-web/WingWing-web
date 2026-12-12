/**
 * 🎧 서버 목소리 받기 — 같은 문장을 다시 들을 때(⏮ · 속도 바꾸기 · 다음 문장 미리 받기) 서버에 다시 묻지 않게 이 화면이 잠시 기억한다.
 * 기억은 소리 파일 주소(blob:)로 두고, 오래된 것부터 버리며 주소를 풀어 메모리를 돌려준다.
 */
import type { DataPort } from '../../../data/port';
import type { PetVoice } from '../../../types/schema';

const MAX = 60;
const cache = new Map<string, Promise<string>>();

export function speechUrl(port: DataPort, text: string, voice: PetVoice, speaker: string | null): Promise<string> {
  const key = `${voice}|${speaker ?? ''}|${text}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const job = port.speakNote(text, voice, speaker ?? undefined).then((blob) => URL.createObjectURL(blob));
  cache.set(key, job);
  // 실패한 것은 기억하지 않는다 — 다음에 다시 물어본다
  job.catch(() => { if (cache.get(key) === job) cache.delete(key); });
  while (cache.size > MAX) {
    const [oldKey, old] = cache.entries().next().value as [string, Promise<string>];
    cache.delete(oldKey);
    old.then((url) => URL.revokeObjectURL(url), () => undefined);
  }
  return job;
}

/**
 * 폰 브라우저(특히 아이폰)는 사용자가 누른 순간이 아니면 소리를 못 틀게 한다. 서버 소리는 받은 뒤(누른 뒤 조금 지나) 트므로,
 * 🎧를 누른 그 순간 같은 <audio>로 아주 짧은 무음을 한 번 틀어 "이 요소는 틀어도 된다"를 받아 둔다.
 */
let silent: string | null = null;
export function unlock(audio: HTMLAudioElement) {
  if (!silent) {
    const n = 240; // 24kHz 0.01초
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 24000, true);
    v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    silent = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  audio.src = silent;
  audio.play().catch(() => undefined);
}
