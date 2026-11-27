/**
 * 홈 맨 위 학기 — 작은 흐린 글자 + ‹ ›로 한 학기씩 (사용자 2026-11-27, 설계 지도 H2).
 * 넘기는 학기 = 오늘이 속한 학기 + 과목이 있는 학기. 빈 계절학기를 하나하나 지나지 않게.
 * 고른 학기는 이 브라우저에 기억한다(예전 TermSelect와 같은 저장 칸이라 고른 값이 그대로 이어진다).
 */
import { compareTermDesc, subjectTerm, termKey, termOfDate, type Term } from '../../core';
import type { Subject } from '../../types/schema';

const TERM_KEY = 'wingwing:term';
export const loadTermPick = (): string | null => { try { return localStorage.getItem(TERM_KEY); } catch { return null; } };
export const saveTermPick = (key: string) => { try { localStorage.setItem(TERM_KEY, key); } catch { /* 기억 못 해도 지금은 쓴다 */ } };

/** 넘길 수 있는 학기, 최근이 앞 */
export function termList(subjects: readonly Subject[], now: Date): Term[] {
  const terms = new Map<string, Term>();
  for (const t of [termOfDate(now), ...subjects.map(subjectTerm)]) terms.set(termKey(t), t);
  return [...terms.values()].sort(compareTermDesc);
}
