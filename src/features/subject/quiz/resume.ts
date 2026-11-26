/**
 * ⚔️ 이어 풀기 — 마지막 도전의 고른 것과 문제 순서·풀던 자리를 이 브라우저에 기억한다 (과목마다 하나).
 * 다 풀면 지운다. 저장이 막힌 브라우저면 이어 풀기 버튼만 안 보인다.
 */
import type { QuizFilter } from '../../../app/contracts';
import type { QuizSet } from '../../../core';
import type { Id, QuizFormat } from '../../../types/schema';

export type QuizResume = {
  scopeIds: Id[]; format: QuizFormat | null; set: QuizSet; filter?: QuizFilter; openBook: boolean;
  /** 시작할 때 정해진 문제 순서와 지금 문제 */
  order: Id[]; quizId: Id;
};

const key = (subjectId: Id) => `wingwing.quizResume.${subjectId}`;

export function loadResume(subjectId: Id): QuizResume | null {
  try {
    const raw = localStorage.getItem(key(subjectId));
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<QuizResume>;
    // 옛 모양이거나 깨진 값이면 없는 것으로
    return Array.isArray(r.order) && r.order.length && typeof r.quizId === 'string' && Array.isArray(r.scopeIds) ? r as QuizResume : null;
  } catch { return null; }
}

export function saveResume(subjectId: Id, r: QuizResume | null) {
  try {
    if (r) localStorage.setItem(key(subjectId), JSON.stringify(r));
    else localStorage.removeItem(key(subjectId));
  } catch { /* 기억 못 해도 지금 풀이는 그대로 */ }
}
