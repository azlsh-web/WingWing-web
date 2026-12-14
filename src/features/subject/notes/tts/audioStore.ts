/**
 * 🎧 만든 쌤 목소리를 이 기기에 남겨 둔다 (사용자 2026-12-13 "티 안 나게 미리 받아 두고 저장까지").
 * 폰은 문장을 만드는 시간이 읽는 시간보다 길어, 듣는 순간에 만들면 배속에서 따라잡혀 끊긴다 — 장을 펴 둔 동안 미리 만들어 여기에 둔다.
 * - 열쇠 = 모델 판 · 걷어내기 횟수 · 담는 판(AUDIO_REV) · 목소리 · 문장 글자. 글을 고치면 그 문장만 새로 만든다. 배속은 재생 때 정하므로 열쇠에 없다.
 * - 담는 모양: Opus(작다) — 못 하는 브라우저는 WAV 그대로.
 * - 합쳐 LIMIT를 넘으면 가장 오래 안 쓴 것부터 지운다. ⚙️에서 모델을 지우면 이것도 지운다.
 */
import { MODEL_CACHE, STEPS } from './protocol';
import { wavToOpus } from './ogg';

export const AUDIO_CACHE = 'wingwing-tts-audio-v1';
/**
 * 저장 한도 (사용자 2026-12-13: 2배속으로 안 끊길 만큼만 — 앞서 만드는 1시간 분량이 Opus로 약 30MB, 여러 장 몫 100MB).
 * 넘으면 90%까지 지운다. DB가 아니라 이 기기 브라우저에만 둔다.
 */
export const LIMIT = 100 * 1024 * 1024;

/** 열쇠 → [바이트, 마지막으로 쓴 때] */
export type Index = Record<string, [number, number]>;

/** 한도를 넘었을 때 지울 열쇠들 — 오래 안 쓴 것부터, 90% 아래로 내려갈 때까지 (keep은 지우지 않는다: 방금 넣은 것) */
export function toEvict(index: Index, limit = LIMIT, keep?: string): string[] {
  let total = Object.values(index).reduce((s, [b]) => s + b, 0);
  if (total <= limit) return [];
  const out: string[] = [];
  for (const [k, [b]] of Object.entries(index).sort((x, y) => x[1][1] - y[1][1])) {
    if (total <= limit * 0.9) break;
    if (k === keep) continue;
    out.push(k);
    total -= b;
  }
  return out;
}

const supported = () => typeof caches !== 'undefined' && typeof crypto !== 'undefined' && !!crypto.subtle && typeof location !== 'undefined';
// Cache Storage 열쇠는 주소여야 한다 — 실제로 받지 않는 우리 주소 아래 이름표
const url = (k: string) => `${location.origin}/__tts-audio/${k}`;
const INDEX_URL = () => url('index.json');

let index: Promise<Index> | null = null;
function loadIndex(): Promise<Index> {
  index ??= (async () => {
    if (!supported()) return {};
    try {
      const cache = await caches.open(AUDIO_CACHE);
      const hit = await cache.match(INDEX_URL());
      if (hit) return (await hit.json()) as Index;
      // 목록이 없는데 소리가 남아 있으면 크기를 모른다 — 한도를 지키려고 통째로 비운다
      if ((await cache.keys()).length) await caches.delete(AUDIO_CACHE);
    } catch { /* 못 읽으면 빈 것으로 */ }
    return {};
  })();
  return index;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function saveIndexSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void (async () => {
      try {
        const cache = await caches.open(AUDIO_CACHE);
        await cache.put(INDEX_URL(), new Response(JSON.stringify(await loadIndex()), { headers: { 'content-type': 'application/json' } }));
      } catch { /* 다음에 다시 적는다 */ }
    })();
  }, 1000);
}

/**
 * 담는 판. 소리를 만들어 담는 법이 바뀌면 올린다 — 옛 소리는 찾지 않게 되어 새로 만들고, 자리는 오래된 것부터 지워진다.
 * 1: 처음 판 — 열쇠에 판 번호를 넣지 않는다(예전 열쇠 그대로).
 * 시험(12-15) 전에는 1로 둔다: 2로 올리면 학생들이 미리 만들어 둔 소리를 전부 다시 만들어야 해서 폰이 더 느려진다(사용자 2026-12-14).
 * 시험 뒤 2로 올려 잘린 채 담긴 옛 문장(약 7%)을 버린다. MODEL_CACHE는 올리지 않는다 — 올리면 모델 400MB를 다시 받는다.
 */
export const AUDIO_REV: number = 1;

/** 문장 열쇠 (SHA-256) */
export async function audioKey(speaker: string, text: string): Promise<string> {
  const rev = AUDIO_REV > 1 ? `${AUDIO_REV}|` : '';
  const bytes = new TextEncoder().encode(`${MODEL_CACHE}|${STEPS}|${rev}${speaker}|${text}`);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 남겨 둔 것이 있는지 (목록만 본다 — 빠르다) */
export async function hasAudio(key: string): Promise<boolean> {
  return !!(await loadIndex())[key];
}

/** 남겨 둔 소리. 없으면 null */
export async function getAudio(key: string): Promise<Blob | null> {
  if (!supported()) return null;
  const idx = await loadIndex();
  const item = idx[key];
  if (!item) return null;
  try {
    const hit = await (await caches.open(AUDIO_CACHE)).match(url(key));
    if (!hit) { delete idx[key]; saveIndexSoon(); return null; }
    item[1] = Date.now();
    saveIndexSoon();
    return await hit.blob();
  } catch {
    return null;
  }
}

// 한 번에 하나씩 줄여 담는다 — 여러 개를 한꺼번에 줄이면 폰 메모리가 튄다
let line: Promise<unknown> = Promise.resolve();

/** 만든 소리(WAV)를 줄여서 남긴다. 못 남겨도 듣기는 그대로 — 조용히 넘긴다 */
export function putAudio(key: string, wav: Blob): Promise<void> {
  const job = line.then(async () => {
    if (!supported()) return;
    const idx = await loadIndex();
    if (idx[key]) return;
    const small = (await wavToOpus(await wav.arrayBuffer()).catch(() => null)) ?? wav;
    try {
      const cache = await caches.open(AUDIO_CACHE);
      await cache.put(url(key), new Response(small, { headers: { 'content-type': small.type || 'audio/wav' } }));
      idx[key] = [small.size, Date.now()];
      for (const k of toEvict(idx, LIMIT, key)) {
        delete idx[k];
        await cache.delete(url(k));
      }
      saveIndexSoon();
    } catch { /* 저장 공간이 모자라면 남기지 않는다 */ }
  });
  line = job.catch(() => undefined);
  return job;
}

/** ⚙️ 모델 지우기와 함께: 남겨 둔 소리를 모두 지운다 */
export async function clearAudio() {
  clearTimeout(saveTimer);
  index = Promise.resolve({});
  if (typeof caches !== 'undefined') await caches.delete(AUDIO_CACHE).catch(() => false);
}
