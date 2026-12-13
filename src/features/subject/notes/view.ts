/**
 * 학습 화면 보기 설정 — 깊은 부품(블록 도구 줄·항목 상자)까지 props 없이 전한다.
 * canEdit = 과목 주인(목차 순서·지우기, 그림 붙이기·빼기). showNotes = 🐾 펫쌤 설명을 모두 펼침(처음에는 펼침).
 * showSources = 항목 끝 출처 쪽(교재 12쪽) 보이기 (⚙️ 설정, 기본 켬).
 * blankUnits = 빈칸(셀로판지 판)을 시작한 범위의 단원들. 그 단원 개념 · 항목의 핵심어만 판 색 글자로 칠한다(판 아래로 들면 숨김 — cello/Cello.tsx).
 *   범위 밖 핵심어는 평소대로. 판이 없으면 비어 있다.
 * mine = ✏️·🕘. 누구 과목이든 내 화면 글만 고치고 내 버전으로 쌓는다 (주인도 같다, 2026-12-02). edited = 내가 고친 블록·노드 id,
 *   officialText = 그 자리의 원래 글(블록) · 이름(노드).
 * readOnly = 컨닝 10초 동안 개념은 읽기만 (2026-11-27 사용자). 펜툴 · 포스트잇(아이콘 · 종이 · 📝 · ＋) · 듣기(🎧 · ▶) · ✏️ · 🕘 · 그림 붙이기를 숨기고,
 *   이미 단 형광펜 · 밑줄 · 포스트잇 점선은 그대로 보인다. 그 대신 개념 칸에서 그으면 빛 펜(LightPen). 켜는 곳은 index.tsx 한 곳.
 */
import { createContext, useContext } from 'react';
import { DEFAULT_VOICE, isPetVoice, type Id, type PetVoice, type TextEditTarget } from '../../../types/schema';

export type MineEdits = { edited: ReadonlySet<Id>; save: (target: TextEditTarget, text: string) => Promise<void>; revert: (target: TextEditTarget) => Promise<void>; officialText: (id: Id) => string };

/**
 * ✏️로 내가 고친 블록인가 — "내가 고침" 표시(누르면 🕘)를 단다 (12-13).
 * 이 블록 글을 고쳤거나, 개념 · 항목 ✏️에서 함께 고치는 단원 제목(withTitle: v2는 첫 항목만)을 고쳤으면
 */
export function editedByMe(edited: ReadonlySet<Id> | undefined, at: { blockId: Id; nodeId: Id; part: 'bridge' | 'concept' | 'item' | 'supplement'; withTitle: boolean }): boolean {
  if (!edited) return false;
  return edited.has(at.blockId) || (at.withTitle && (at.part === 'item' || at.part === 'concept') && edited.has(at.nodeId));
}

export type SubjectView = { canEdit: boolean; showNotes: boolean; setShowNotes?: (on: boolean) => void; voice?: PetVoice; showSources?: boolean; blankUnits?: ReadonlySet<Id>; readOnly?: boolean; mine?: MineEdits };
export const SubjectViewContext = createContext<SubjectView>({ canEdit: true, showNotes: false });
export const useSubjectView = () => useContext(SubjectViewContext);

const KEY = 'wingwing:show-notes';
export function loadShowNotes(): boolean | undefined {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === null ? undefined : stored === '1';
  } catch {
    return undefined;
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
/** 펫쌤을 바꿨다고 같은 탭의 다른 화면(홈 이어서 카드 그림)에 알린다 — 홈(features/home/today.ts)이 같은 이름으로 듣는다 */
const VOICE_EVENT = 'wingwing:pet-voice';
export function saveVoice(v: PetVoice) {
  try {
    localStorage.setItem(VOICE_KEY, v);
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(VOICE_EVENT));
}

export function saveShowNotes(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}

const SRC_KEY = 'wingwing:show-sources';
export function loadShowSources(): boolean | undefined {
  try {
    const stored = localStorage.getItem(SRC_KEY);
    return stored === null ? undefined : stored === '1';
  } catch {
    return undefined;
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

/** 문제 풀기 모양 — 목록(지금 방식, 기본) · 한 문제씩(예전 ajou-bio-study의 듀오링고식). 이 기기에만 기억 (사용자 2026-12-13) */
export const QUIZ_VIEWS = [
  { value: 'list', label: '목록으로' },
  { value: 'one', label: '한 문제씩' },
] as const;
export type QuizView = (typeof QUIZ_VIEWS)[number]['value'];
const QUIZ_VIEW_KEY = 'wingwing:quiz-view';
export function loadQuizView(): QuizView {
  try {
    return localStorage.getItem(QUIZ_VIEW_KEY) === 'one' ? 'one' : 'list';
  } catch {
    return 'list';
  }
}
export function saveQuizView(v: QuizView) {
  try {
    localStorage.setItem(QUIZ_VIEW_KEY, v);
  } catch {
    // 저장이 막혀도 지금 화면에는 반영된다
  }
}
