/**
 * ▶ 이어서 — 그 유형에서 풀던 묶음의 고른 값과 문제 순서 · 풀던 자리를 이 브라우저에 기억한다 (유형마다, 과목마다).
 * 다 풀면 지운다. 나가기 · 다른 버튼으로 떠나도 남는다(사용자 2026-11-27). 계정에 저장해 폰 ↔ PC로 잇는 건 6단계.
 */
import type { Id } from '../../../types/schema';
import type { RailFormat } from '../railFormat';
import { isBook, isBucket, type Book, type Bucket } from './books';

export type QuizResume = {
  format: RailFormat; scopeIds: Id[]; book: Book; bucket: Bucket; openBook: boolean;
  /** 시작할 때 정해진 문제 순서와 지금 문제 */
  order: Id[]; quizId: Id;
};

const key = (subjectId: Id, format: RailFormat) => `wingwing.quizResume.${subjectId}.${format}`;

export function loadResume(subjectId: Id, format: RailFormat): QuizResume | null {
  try {
    const raw = localStorage.getItem(key(subjectId, format));
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<QuizResume>;
    // 옛 모양이거나 깨진 값이면 없는 것으로
    const ok = Array.isArray(r.order) && r.order.length > 0 && typeof r.quizId === 'string' && Array.isArray(r.scopeIds) && isBook(r.book) && isBucket(r.bucket);
    return ok ? { ...r, format, openBook: !!r.openBook } as QuizResume : null;
  } catch { return null; }
}

export function saveResume(subjectId: Id, format: RailFormat, r: QuizResume | null) {
  try {
    if (r) localStorage.setItem(key(subjectId, format), JSON.stringify(r));
    else localStorage.removeItem(key(subjectId, format));
  } catch { /* 기억 못 해도 지금 풀이는 그대로 */ }
}
