/**
 * 학습 화면 보기 설정 — 깊은 부품(블록 도구 줄·항목 상자)까지 props 없이 전한다.
 * canEdit = 관리자(✏️·🕘를 그린다). showNotes = 🐾 펫쌤 설명을 모두 펼침(기본은 접어서 필기만, 단권화).
 * showSources = 항목 끝 출처 쪽(교재 12쪽) 보이기 (⚙️ 설정, 기본 끔 — 본문을 깔끔하게).
 */
import { createContext, useContext } from 'react';
import type { PetVoice } from '../../../types/schema';

export type SubjectView = { canEdit: boolean; showNotes: boolean; setShowNotes?: (on: boolean) => void; voice?: PetVoice; showSources?: boolean };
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
    return localStorage.getItem(VOICE_KEY) === 'hype' ? 'hype' : 'textbook';
  } catch {
    return 'textbook';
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
