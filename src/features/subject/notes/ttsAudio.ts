/**
 * 🎧 쌤 목소리 만들기 — 같은 문장을 다시 들을 때(⏮ · 속도 바꾸기 · 다음 문장 미리 만들기) 모델을 다시 돌리지 않게 이 화면이 잠시 기억한다.
 * 기억은 소리 파일 주소(blob:)로 두고, 오래된 것부터 버리며 주소를 풀어 메모리를 돌려준다.
 * 만든 소리는 기기에도 남긴다(tts/audioStore) — 장을 펴 둔 동안 미리 만든 것(prebuildOne)을 듣기가 바로 꺼내 튼다.
 * 찾는 순서: 이 화면의 기억 → 미리 만드는 중인 것 → 기기에 남긴 것 → Storage에 미리 만들어 둔 것(tts/remoteAudio) → 모델.
 */
import { bumpQueued, dropQueued, speakWithModel } from './tts/modelVoice';
import { audioKey, getAudio, hasAudio, putAudio } from './tts/audioStore';
import { getRemote, remoteHas } from './tts/remoteAudio';

/** Storage에 미리 만들어 둔 소리를 받아 기기에도 남긴다 — 다음엔 받지 않고 바로 */
async function fromRemote(key: string): Promise<Blob | null> {
  const blob = await getRemote(key);
  if (blob) void putAudio(key, blob).catch(() => undefined);
  return blob;
}

const MAX = 60;
const cache = new Map<string, Promise<string>>();
/** 미리 만들기가 모델에 맡겨 둔 문장 — 듣기가 같은 문장을 찾으면 새로 맡기지 않고 이것을 듣기 몫으로 올린다 */
const early = new Map<string, Promise<Blob>>();

/** 모델로 만들고 기기에 남긴다 */
function make(key: string, text: string, speaker: string, opts: { first?: boolean; low?: boolean }): Promise<Blob> {
  const job = speakWithModel(text, speaker, { tag: key, ...opts });
  job.then((blob) => audioKey(speaker, text).then((k) => putAudio(k, blob))).catch(() => undefined);
  return job;
}

/**
 * 그 목소리(F1~M5)로 읽은 소리 주소. 남긴 것도 없고 모델이 준비되지 않았으면 거절 — 부르는 쪽이 브라우저 목소리로 읽는다.
 * first = 지금 읽을 문장 · 미리듣기: 미리 맡겨 둔 문장들보다 먼저 만든다.
 */
export function speechUrl(text: string, speaker: string, first = false): Promise<string> {
  const key = `${speaker}|${text}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    if (first) bumpQueued(key); // 미리 맡겨 둔 것이 아직 줄에 있으면 앞으로
    return hit;
  }
  const pending = early.get(key);
  if (pending) bumpQueued(key, first);
  const job = (pending ?? (async () => {
    const k = await audioKey(speaker, text);
    const saved = (await getAudio(k).catch(() => null)) ?? (await fromRemote(k));
    return saved ?? make(key, text, speaker, { first });
  })()).then((blob) => URL.createObjectURL(blob));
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

/** 모델을 새로 돌리지 않고 낼 수 있는 문장인지 — 이 화면의 기억 · 만드는 중 · 기기에 남긴 것 */
export async function hasSpeech(text: string, speaker: string): Promise<boolean> {
  const key = `${speaker}|${text}`;
  if (cache.has(key) || early.has(key)) return true;
  const k = await audioKey(speaker, text);
  return (await hasAudio(k).catch(() => false)) || remoteHas(k);
}

/**
 * 듣기의 순서: 모델을 꺼내는 중이어도 남겨 둔 소리는 바로 튼다. 없는 문장만 wait(모델이 다 꺼내질 때까지)를 기다린다.
 */
export async function untilPlayable(text: string, speaker: string, wait: () => Promise<unknown>): Promise<void> {
  if (!(await hasSpeech(text, speaker).catch(() => false))) await wait();
}

/**
 * Storage에 미리 만든 소리를 기기에 받아 둔다(ttsPrebuild) — 🎧를 누르면 받으러 가지 않고 바로 튼다.
 * 받았으면 true. 이미 기기에 있거나 Storage에 없으면 false.
 */
export async function fetchRemoteOne(text: string, speaker: string): Promise<boolean> {
  const k = await audioKey(speaker, text);
  if (await hasAudio(k).catch(() => false)) return false;
  const blob = await getRemote(k);
  if (!blob) return false;
  await putAudio(k, blob).catch(() => undefined);
  return true;
}

/**
 * 장을 펴 둔 동안 조용히 한 문장 미리 만들어 기기에 남긴다(ttsPrebuild). 새로 만들었으면 true, 이미 있으면 바로 false.
 * 모델 줄 맨 뒤에 서므로 듣기가 맡긴 문장을 밀어내지 않는다.
 */
export async function prebuildOne(text: string, speaker: string): Promise<boolean> {
  const key = `${speaker}|${text}`;
  if (cache.has(key) || early.has(key)) return false;
  if (await hasAudio(await audioKey(speaker, text))) return false;
  if (cache.has(key) || early.has(key)) return false; // 기다리는 사이 듣기가 맡겼으면
  const job = make(key, text, speaker, { low: true });
  early.set(key, job);
  try {
    await job;
  } finally {
    early.delete(key);
  }
  return true;
}

/** 아직 만들기 시작하지 않은 문장을 버리고 기억에서도 지운다 — 건너뛰거나 그만 들을 때, 지금 읽을 문장이 밀린 것 뒤에서 기다리지 않게.
 *  all = 화면을 떠날 때: 미리 만들기 몫까지 */
export function dropPending(all = false) {
  for (const key of dropQueued(all)) cache.delete(key);
}

/**
 * 폰 브라우저(특히 아이폰)는 사용자가 누른 순간이 아니면 소리를 못 틀게 한다. 쌤 목소리는 만든 뒤(누른 뒤 조금 지나) 트므로,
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
