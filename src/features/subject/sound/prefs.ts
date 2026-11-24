/** 소리 설정 (이 기기만). 글씨 크기처럼 localStorage에 두고, 여러 화면이 같은 값을 보게 작은 저장소로 나눠 준다. */
import { useSyncExternalStore } from 'react';
import { SOUNDS, type Slot } from './catalog';

/** 소리를 통째로 끄는 스위치 — false면 설정 칸과 소리가 함께 사라진다 */
export const SOUND_ENABLED = true;

/** sfx·bgm은 크기(0~1, 0이면 끔). swap은 칸별로 바꾼 후보 key — 없으면 지금 펫쌤 세트에서 고른 것 */
export type SoundPrefs = { sfx: number; bgm: number; swap: Partial<Record<Slot, string>> };
const KEY = 'wingwing:sound-v2';
/** 처음 온 사람은 둘 다 켜짐 (사용자 결정 2026-11-25). BGM은 공부를 덮지 않게 낮게 */
const DEFAULTS: SoundPrefs = { sfx: 0.7, bgm: 0.35, swap: {} };
const KEYS = new Set(SOUNDS.map((s) => s.key));

const level = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

function load(): SoundPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const v = JSON.parse(raw) as Partial<SoundPrefs>;
    const swap: SoundPrefs['swap'] = {};
    // 없어진 후보 key는 버린다 (목록이 바뀌어도 소리가 끊기지 않게)
    if (v.swap && typeof v.swap === 'object') for (const [slot, key] of Object.entries(v.swap)) if (typeof key === 'string' && KEYS.has(key)) swap[slot as Slot] = key;
    return { sfx: level(v.sfx, DEFAULTS.sfx), bgm: level(v.bgm, DEFAULTS.bgm), swap };
  } catch { return DEFAULTS; }
}

let prefs = load();
const listeners = new Set<() => void>();

const OFF: SoundPrefs = { ...DEFAULTS, sfx: 0, bgm: 0 };
export function getSoundPrefs(): SoundPrefs { return SOUND_ENABLED ? prefs : OFF; }
export function setSoundPrefs(next: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...next };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* 기억 못 해도 이번엔 쓴다 */ }
  listeners.forEach((f) => f());
}
export function subscribeSoundPrefs(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }
export function useSoundPrefs(): SoundPrefs { return useSyncExternalStore(subscribeSoundPrefs, getSoundPrefs, getSoundPrefs); }
