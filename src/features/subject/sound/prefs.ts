/** 소리 설정 (이 기기만). 글씨 크기처럼 localStorage에 두고, 여러 화면이 같은 값을 보게 작은 저장소로 나눠 준다. */
import { useSyncExternalStore } from 'react';

export type SoundPrefs = { sfx: boolean; bgm: boolean; volume: number };
const KEY = 'wingwing:sound-v1';
/** 처음 온 사람은 둘 다 켜짐 (사용자 결정 2026-11-24) */
const DEFAULTS: SoundPrefs = { sfx: true, bgm: true, volume: 0.6 };
export const VOLUMES = [0.3, 0.6, 1] as const;

function load(): SoundPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const v = JSON.parse(raw) as Partial<SoundPrefs>;
    return {
      sfx: typeof v.sfx === 'boolean' ? v.sfx : DEFAULTS.sfx,
      bgm: typeof v.bgm === 'boolean' ? v.bgm : DEFAULTS.bgm,
      volume: typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : DEFAULTS.volume,
    };
  } catch { return DEFAULTS; }
}

let prefs = load();
const listeners = new Set<() => void>();

export function getSoundPrefs(): SoundPrefs { return prefs; }
export function setSoundPrefs(next: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...next };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* 기억 못 해도 이번엔 쓴다 */ }
  listeners.forEach((f) => f());
}
export function subscribeSoundPrefs(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }
export function useSoundPrefs(): SoundPrefs { return useSyncExternalStore(subscribeSoundPrefs, getSoundPrefs, getSoundPrefs); }
