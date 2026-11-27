/**
 * 학습 화면 보기 설정 — 깊은 부품(블록 도구 줄·항목 상자)까지 props 없이 전한다.
 * canEdit = 관리자(✏️·🕘를 그린다). showNotes = 🐾 펫쌤 설명을 모두 펼침(기본은 접어서 필기만, 단권화).
 * showSources = 항목 끝 출처 쪽(교재 12쪽) 보이기 (⚙️ 설정, 기본 끔 — 본문을 깔끔하게).
 * blank = 빈칸 채우기 모드 (머리줄 버튼). 목차 범위와 상관없이 이것 하나가 가린다/만다를 정한다.
 * readOnly = 컨닝 10초 동안 개념은 읽기만 (2026-11-27 사용자). 펜툴 · 포스트잇(아이콘 · 종이 · 📝 · ＋) · 듣기(🎧 · ▶) · ✏️ · 🕘 · 그림 붙이기를 숨기고,
 *   이미 단 형광펜 · 밑줄 · 포스트잇 점선은 그대로 보인다. 그 대신 개념 칸에서 그으면 빛 펜(LightPen). 켜는 곳은 index.tsx 한 곳.
 */
import { createContext, useContext } from 'react';
import { DEFAULT_VOICE, isPetVoice, type PetVoice } from '../../../types/schema';

export type SubjectView = { canEdit: boolean; showNotes: boolean; setShowNotes?: (on: boolean) => void; voice?: PetVoice; showSources?: boolean; blank?: boolean; readOnly?: boolean };
export const SubjectViewContext = createContext<SubjectView>({ canEdit: true, showNotes: false });
export const useSubjectView = () => useContext(SubjectViewContext);

const KEY = 'wingwing:show-notes';
export function loadShowNotes(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
const VOICE_KEY = 'wingwing:pet-voice';
export function loadVoice(): PetVoice {
  try {
    const v = localStorage.getItem(VOICE_KEY);
    return isPetVoice(v) ? v : DEFAULT_VOICE; // 옛 값(textbook·hype)은 기본 쌤으로
  } catch {
    return DEFAULT_VOICE;
  }
}
export function saveVoice(v: PetVoice) {
  try {
    localStorage.setItem(VOICE_KEY, v);
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}

export function saveShowNotes(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}

const SRC_KEY = 'wingwing:show-sources';
export function loadShowSources(): boolean {
  try {
    return localStorage.getItem(SRC_KEY) === '1';
  } catch {
    return false;
  }
}
export function saveShowSources(on: boolean) {
  try {
    localStorage.setItem(SRC_KEY, on ? '1' : '0');
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}

/** 글씨 크기 — 기기마다 다르게(폰은 크게, 노트북은 보통처럼) 이 브라우저에만 기억 */
export const TEXT_SCALES = [
  { value: 0.9, label: '작게' },
  { value: 1, label: '보통' },
  { value: 1.15, label: '크게' },
  { value: 1.3, label: '아주 크게' },
] as const;
const SCALE_KEY = 'wingwing:text-scale';
export function loadTextScale(): number {
  try {
    const v = Number(localStorage.getItem(SCALE_KEY));
    return TEXT_SCALES.some((s) => s.value === v) ? v : 1;
  } catch {
    return 1;
  }
}
export function saveTextScale(v: number) {
  try {
    localStorage.setItem(SCALE_KEY, String(v));
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}

// 빈칸 채우기 모드: 이 브라우저에 기억 (과목을 나갔다 와도 켜진 채로)
const BLANK_KEY = 'wingwing:blank-mode';
export function loadBlankMode(): boolean {
  try {
    return localStorage.getItem(BLANK_KEY) === '1';
  } catch {
    return false;
  }
}
export function saveBlankMode(on: boolean) {
  try {
    localStorage.setItem(BLANK_KEY, on ? '1' : '0');
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}
