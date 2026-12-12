/**
 * 🎧 듣기 목소리 (2026-12-12). 쌤마다 고정 목소리가 있고(서버 tts.service.ts의 TEACHER_VOICES), ⚙️에서 하나를 직접 고르면 그 목소리가 먼저다.
 * 이름은 Gemini 기본 목소리 — 서버의 SPEAKERS와 같은 목록이어야 한다(목록 밖 이름은 서버가 400).
 * 고른 목소리는 이 기기에만 기억한다. 말투(밝게 · 다정하게)는 고른 목소리에도 그 쌤 것이 붙는다.
 */
import type { PetVoice } from '../../../types/schema';

export const SPEAKERS = [
  { id: 'Kore', label: '또렷한' },
  { id: 'Sulafat', label: '따뜻한' },
  { id: 'Puck', label: '경쾌한' },
  { id: 'Charon', label: '차분한' },
  { id: 'Aoede', label: '산뜻한' },
  { id: 'Leda', label: '앳된' },
  { id: 'Achird', label: '친근한' },
  { id: 'Iapetus', label: '맑은' },
  { id: 'Vindemiatrix', label: '부드러운' },
  { id: 'Fenrir', label: '신나는' },
] as const;
export type SpeakerId = (typeof SPEAKERS)[number]['id'];
const isSpeaker = (v: unknown): v is SpeakerId => SPEAKERS.some((s) => s.id === v);

/** 쌤마다 기본 목소리 (서버와 같은 짝 — 화면에 "기본" 표시만 한다) */
export const TEACHER_SPEAKER: Record<PetVoice, SpeakerId> = { ttak: 'Kore', dajeong: 'Sulafat', yaya: 'Puck' };

const KEY = 'wingwing:tts-speaker';
/** 고른 목소리. 없으면 null = 쌤 목소리 */
export function loadSpeaker(): SpeakerId | null {
  try {
    const v = localStorage.getItem(KEY);
    return isSpeaker(v) ? v : null;
  } catch {
    return null;
  }
}
export function saveSpeaker(v: SpeakerId | null) {
  try {
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
  } catch {
    // 저장이 막혀도 지금 고른 것은 이번에 쓴다
  }
}
