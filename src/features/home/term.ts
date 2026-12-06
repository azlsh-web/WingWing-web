/**
 * 홈 맨 위 학기 — 작은 흐린 글자 + ‹ ›로 한 학기씩 (사용자 2026-11-27, 설계 지도 H2).
 * 오늘 학기, 기본 학기, 과목이 있는 학기, 직접 추가한 학기를 함께 보여 준다.
 * 고른 학기는 이 브라우저에 기억한다(예전 TermSelect와 같은 저장 칸이라 고른 값이 그대로 이어진다).
 */
import { SEASONS, compareTermDesc, subjectTerm, termKey, termOfDate, type Term } from '../../core';
import type { Subject } from '../../types/schema';

const TERM_KEY = 'wingwing:term';
const ADDED_TERM_PREFIX = 'wingwing:added-term:';
const DEFAULT_TERMS: readonly Term[] = [
  { year: 2026, season: 'fall' },
  { year: 2026, season: 'winter' },
  ...SEASONS.map((season) => ({ year: 2027, season })),
];

export const loadTermPick = (): string | null => { try { return localStorage.getItem(TERM_KEY); } catch { return null; } };
export const saveTermPick = (key: string) => { try { localStorage.setItem(TERM_KEY, key); } catch { /* 기억 못 해도 지금은 쓴다 */ } };

export function loadAddedTerms(): Term[] {
  const terms: Term[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(ADDED_TERM_PREFIX)) continue;
      const [yearText, seasonText] = key.slice(ADDED_TERM_PREFIX.length).split('-');
      const year = Number(yearText);
      const season = SEASONS.find((value) => value === seasonText);
      if (season && Number.isInteger(year) && year >= 1000 && year <= 9999) terms.push({ year, season });
    }
  } catch { /* 브라우저 저장소를 읽을 수 없어도 기본 목록은 표시한다 */ }
  return terms;
}

export function saveAddedTerm(term: Term) {
  // 학기마다 따로 기록하면 여러 탭에서 동시에 추가해도 서로 덮어쓰지 않는다.
  localStorage.setItem(ADDED_TERM_PREFIX + termKey(term), '');
}

/** 넘길 수 있는 학기, 최근이 앞 */
export function termList(subjects: readonly Subject[], now: Date, added: readonly Term[]): Term[] {
  const terms = new Map<string, Term>();
  for (const t of [termOfDate(now), ...DEFAULT_TERMS, ...subjects.map(subjectTerm), ...added]) terms.set(termKey(t), t);
  return [...terms.values()].sort(compareTermDesc);
}
