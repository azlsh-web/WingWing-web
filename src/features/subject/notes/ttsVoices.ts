/**
 * 🎧 듣기 목소리 (2026-12-12): 브라우저 안의 Supertonic 3 기본 목소리 10개(여자 F1~F5 · 남자 M1~M5, 설명은 supertonic-py docs/voices.md).
 * 쌤마다 기본 목소리가 있고, ⚙️에서 하나를 직접 고르면 모든 쌤 설명을 그 목소리로 읽는다. 고른 것은 이 기기에만 기억한다.
 */
import type { PetVoice } from '../../../types/schema';

export const SPEAKERS = [
  { id: 'F1', label: '차분한', who: '여자' },
  { id: 'F2', label: '발랄한', who: '여자' },
  { id: 'F3', label: '또렷한', who: '여자' },
  { id: 'F4', label: '당찬', who: '여자' },
  { id: 'F5', label: '다정한', who: '여자' },
  { id: 'M1', label: '경쾌한', who: '남자' },
  { id: 'M2', label: '묵직한', who: '남자' },
  { id: 'M3', label: '믿음직한', who: '남자' },
  { id: 'M4', label: '부드러운', who: '남자' },
  { id: 'M5', label: '따뜻한', who: '남자' },
] as const;
export type SpeakerId = (typeof SPEAKERS)[number]['id'];
const isSpeaker = (v: unknown): v is SpeakerId => SPEAKERS.some((s) => s.id === v);

/** 쌤마다 기본 목소리: 딱쌤 = 또렷한 아나운서(F3), 다정쌤 = 다정한(F5), 야야쌤 = 경쾌한(M1) */
export const TEACHER_SPEAKER: Record<PetVoice, SpeakerId> = { ttak: 'F3', dajeong: 'F5', yaya: 'M1' };

const KEY = 'wingwing:tts-speaker-v2'; // v1은 Gemini 목소리 이름이었다 — 남은 값은 무시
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
/** 이 문장을 읽을 목소리 — 고른 것이 있으면 그것, 없으면 그 쌤의 것 */
export const speakerFor = (voice: PetVoice): SpeakerId => loadSpeaker() ?? TEACHER_SPEAKER[voice];
