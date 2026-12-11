/** 소리 설정 (이 기기만). 글씨 크기처럼 localStorage에 두고, 여러 화면이 같은 값을 보게 작은 저장소로 나눠 준다. */
import { useSyncExternalStore } from 'react';
import { isRecord, storedObject } from '../../../core';
import { SOUNDS, type Slot } from './catalog';

/** 소리를 통째로 끄는 스위치 — false면 설정 칸과 소리가 함께 사라진다 */
export const SOUND_ENABLED = true;

/** on은 소리 전체 스위치. sfx·bgm은 크기(0~1, 0이면 그것만 끔). swap은 칸별로 바꾼 후보 key — 없으면 지금 펫쌤 세트에서 고른 것 */
export type SoundPrefs = { on: boolean; sfx: number; bgm: number; swap: Partial<Record<Slot, string>> };
const KEY = 'wingwing:sound-v2';
/** 처음엔 꺼짐 — 들어오자마자 소리가 나지 않게, ⚙️ 🔊 소리 스위치로 켠다 (사용자 결정 2026-11-25). BGM은 공부를 덮지 않게 낮게 */
const DEFAULTS: SoundPrefs = { on: false, sfx: 0.7, bgm: 0.35, swap: {} };
const KEYS = new Set(SOUNDS.map((s) => s.key));

const level = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

function load(): SoundPrefs {
  try {
    // 객체인지부터 확인하고 칸마다 따진다 (as로 믿지 않는다)
    const v = storedObject(localStorage.getItem(KEY));
    if (!v) return DEFAULTS;
    const swap: SoundPrefs['swap'] = {};
    // 없어진 후보 key는 버린다 (목록이 바뀌어도 소리가 끊기지 않게)
    if (isRecord(v.swap)) for (const [slot, key] of Object.entries(v.swap)) if (typeof key === 'string' && KEYS.has(key)) swap[slot as Slot] = key;
    return { on: v.on === true, sfx: level(v.sfx, DEFAULTS.sfx), bgm: level(v.bgm, DEFAULTS.bgm), swap };
  } catch { return DEFAULTS; }
}

let prefs = load();
const listeners = new Set<() => void>();

const OFF: SoundPrefs = { ...DEFAULTS, on: false };
export function getSoundPrefs(): SoundPrefs { return SOUND_ENABLED ? prefs : OFF; }
export function setSoundPrefs(next: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...next };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* 기억 못 해도 이번엔 쓴다 */ }
  listeners.forEach((f) => f());
}
/** 실제로 낼 크기 — 스위치가 꺼져 있으면 0 */
export function liveLevel(kind: 'sfx' | 'bgm'): number { const p = getSoundPrefs(); return p.on ? p[kind] : 0; }
export function subscribeSoundPrefs(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }
export function useSoundPrefs(): SoundPrefs { return useSyncExternalStore(subscribeSoundPrefs, getSoundPrefs, getSoundPrefs); }
