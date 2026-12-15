/**
 * 🎧 미리 만들어 둔 쌤 목소리 (사용자 2026-12-15 "평소에 미리 다 따놔도 되잖아").
 * 폰은 GPU가 없으면 문장 만드는 시간이 소리 길이의 약 2배라 따라가지 못한다 — PC에서 미리 만들어 Storage에 두고 폰은 받아서 튼다.
 * - 파일: 공개 버킷 sounds의 tts/<열쇠>.ogg (24kbps Opus). 열쇠는 기기에 남길 때와 같은 audioKey — 같은 글 · 같은 목소리면 같은 파일.
 * - 목록: tts/<과목 id>.json = 그 과목에서 미리 만든 열쇠의 앞 16자. 목록이 없는 과목은 아무것도 묻지 않는다(없는 파일을 문장마다 묻지 않게).
 * - 쌤 기본 목소리 · 공식 글만 있다. ⚙️에서 다른 목소리를 골랐거나 ✏️로 고친 문장은 목록에 없어 지금처럼 기기에서 만든다.
 * - 만들기: tools/tts-pregen (README). Ogg Opus를 못 트는 브라우저는 쓰지 않는다.
 */
import { OPUS_TYPE } from './ogg';

const BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
export const PREFIX = 16;
const fileUrl = (key: string) => `${BASE}/storage/v1/object/public/sounds/tts/${key}.ogg`;
const listUrl = (subjectId: string) => `${BASE}/storage/v1/object/public/sounds/tts/${subjectId}.json`;

let canPlay: boolean | null = null;
function playable(): boolean {
  if (canPlay === null) {
    try { canPlay = typeof Audio !== 'undefined' && !!new Audio().canPlayType(OPUS_TYPE); } catch { canPlay = false; }
  }
  return canPlay;
}

/** 과목마다 목록 하나 — 한 번 받으면 이 화면 동안 기억한다 (없으면 빈 목록) */
const lists = new Map<string, Promise<ReadonlySet<string>>>();
let current: Promise<ReadonlySet<string>> = Promise.resolve(new Set());

/** 목록 글(JSON) → 열쇠 앞자리 모음. 모양이 틀리면 빈 모음 */
export function parseList(json: unknown): ReadonlySet<string> {
  const keys = (json as { keys?: unknown } | null)?.keys;
  return new Set(Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string' && k.length === PREFIX) : []);
}

/** 듣기 · 미리 만들기가 지금 보는 과목을 알린다. 미리 만든 소리가 있는 과목이면 true */
export function remoteFor(subjectId: string | undefined): Promise<boolean> {
  if (!subjectId || !BASE || !playable()) { current = Promise.resolve(new Set()); return Promise.resolve(false); }
  let list = lists.get(subjectId);
  if (!list) {
    list = fetch(listUrl(subjectId)).then((r) => (r.ok ? r.json() : null)).then(parseList, () => new Set<string>());
    lists.set(subjectId, list);
  }
  current = list;
  return list.then((s) => s.size > 0);
}

/** 지금 과목에 미리 만든 소리가 있나 */
export const remoteOn = async () => (await current).size > 0;

/** 이 열쇠의 소리를 미리 만들어 두었나 (지금 과목 목록에서) */
export async function remoteHas(key: string): Promise<boolean> {
  return (await current).has(key.slice(0, PREFIX));
}

/** 미리 만든 소리. 목록에 없거나 못 받으면 null — 부르는 쪽이 기기에서 만든다 */
export async function getRemote(key: string): Promise<Blob | null> {
  if (!(await remoteHas(key))) return null;
  try {
    const r = await fetch(fileUrl(key));
    if (!r.ok) return null;
    const b = await r.blob();
    return b.size ? new Blob([b], { type: OPUS_TYPE }) : null;
  } catch {
    return null;
  }
}
