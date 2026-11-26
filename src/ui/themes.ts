/**
 * 테마 (⚙️ 설정 맨 위 2행 4열, 사용자 2026-11-26).
 * 색은 tokens.css의 [data-theme] 블록이 정하고, 여기는 어느 테마인지 기억하고 <html>에 붙이기만 한다.
 * 계정에 저장(prefs.theme)하고, 로그인 정보가 오기 전 번쩍이지 않게 이 기기에도 같이 기억한다(index.html이 먼저 읽음).
 */
import { useSyncExternalStore } from 'react';

export const THEME_IDS = ['dark', 'light', 'paper', 'spring', 'summer', 'autumn', 'winter', 'night'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type ThemeInfo = {
  id: ThemeId; name: string; emoji: string; tone: 'dark' | 'light';
  /** 견본 동그라미: [바탕, 강조, 포인트] */
  swatch: [string, string, string];
};

const DARK: ThemeInfo = { id: 'dark', name: '다크', emoji: '🌑', tone: 'dark', swatch: ['#101010', '#f5f5f5', '#60a5fa'] };
export const THEMES: readonly ThemeInfo[] = [
  DARK,
  { id: 'light', name: '라이트', emoji: '☀️', tone: 'light', swatch: ['#ffffff', '#171717', '#2563eb'] },
  { id: 'paper', name: '종이', emoji: '📜', tone: 'light', swatch: ['#fcf8ee', '#a4501f', '#fbe9a6'] },
  { id: 'spring', name: '봄', emoji: '🌸', tone: 'light', swatch: ['#ffeaf4', '#d6246f', '#fff09a'] },
  { id: 'summer', name: '여름', emoji: '🌊', tone: 'light', swatch: ['#cfe7ff', '#0068d6', '#ffd23d'] },
  { id: 'autumn', name: '가을', emoji: '🍁', tone: 'dark', swatch: ['#2d1810', '#ff7a2f', '#ffc93d'] },
  { id: 'winter', name: '겨울', emoji: '❄️', tone: 'light', swatch: ['#ffffff', '#c8102e', '#155e3f'] },
  { id: 'night', name: '밤하늘', emoji: '🌌', tone: 'dark', swatch: ['#0b1026', '#ffd86b', '#8ab4ff'] },
];

export const isThemeId = (v: unknown): v is ThemeId => typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v);
export const themeInfo = (id: ThemeId): ThemeInfo => THEMES.find((t) => t.id === id) ?? DARK;

const KEY = 'ww-theme';
const MOTION_KEY = 'ww-theme-motion';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, v: string) {
  try { localStorage.setItem(key, v); } catch { /* 사생활 보호 창 등: 이번 방문만 */ }
}

let current: ThemeId = isThemeId(read(KEY)) ? (read(KEY) as ThemeId) : 'dark';
let motion = read(MOTION_KEY) !== '0';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

/** <html data-theme data-tone> — tokens.css가 이걸 보고 색을 바꾼다 */
function apply(id: ThemeId) {
  const el = document.documentElement;
  el.dataset.theme = id;
  el.dataset.tone = themeInfo(id).tone;
}
if (typeof document !== 'undefined') apply(current);

export function setTheme(id: ThemeId) {
  if (id === current) return;
  current = id;
  write(KEY, id);
  apply(id);
  emit();
}

/** 배경 움직임 켜기·끄기 (이 기기만 — 폰은 끄고 노트북은 켜 두는 식) */
export function setThemeMotion(on: boolean) {
  motion = on;
  write(MOTION_KEY, on ? '1' : '0');
  emit();
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useTheme = (): ThemeId => useSyncExternalStore(subscribe, () => current, () => current);
export const useThemeMotion = (): boolean => useSyncExternalStore(subscribe, () => motion, () => motion);
