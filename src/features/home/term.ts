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

/**
 * 넘길 수 있는 학기, 최근이 앞.
 * withDefaults = 기본 학기(DEFAULT_TERMS)도 넣나. 로그인 전 둘러보기(샘플)는 빼고 오늘 학기 · 과목이 있는 학기 · 추가한 학기만 —
 * 과목 없는 미래 학기 다섯 개가 미리 들어 있었다 (2026-12-13)
 */
export function termList(subjects: readonly Subject[], now: Date, added: readonly Term[], withDefaults = true): Term[] {
  const terms = new Map<string, Term>();
  for (const t of [termOfDate(now), ...(withDefaults ? DEFAULT_TERMS : []), ...subjects.map(subjectTerm), ...added]) terms.set(termKey(t), t);
  return [...terms.values()].sort(compareTermDesc);
}

/**
 * 처음 열 때 기억한 학기를 쓸까 → 쓸 학기 키, 안 쓰면 null(오늘 학기).
 * 지난번에 과목 없는 학기를 보다 닫으면 다시 열 때 텅 비어 과목이 다 사라진 줄 안다
 * (사용자 2026-12-13 "과목이 왜 하나도 없는 걸로 보이냐") — 그땐 오늘 학기부터.
 * 이번에 직접 넘긴 학기(pickedNow)는 비어도 그대로, 과목을 받는 중(loading)에도 그대로 둔다.
 */
export function startTermPick(pick: string | null, termKeys: readonly string[], subjectTermKeys: ReadonlySet<string>, pickedNow: boolean, loading: boolean): string | null {
  if (!pick || !termKeys.includes(pick)) return null;
  return pickedNow || loading || subjectTermKeys.has(pick) ? pick : null;
}

/** 바로 다음 학기 (1학기 → 여름 → 2학기 → 겨울 → 다음 해 1학기) */
export function nextTerm(t: Term): Term {
  const i = SEASONS.indexOf(t.season);
  return i < SEASONS.length - 1 ? { year: t.year, season: SEASONS[i + 1]! } : { year: t.year + 1, season: SEASONS[0]! };
}

/** 학기 추가의 처음 값: 오늘 학기의 다음 학기부터, 목록에 아직 없는 첫 학기 */
export function suggestTerm(terms: readonly Term[], now: Date): Term {
  const have = new Set(terms.map(termKey));
  let t = nextTerm(termOfDate(now));
  for (let i = 0; i < 40 && have.has(termKey(t)); i++) t = nextTerm(t);
  return t;
}

/** 학기 추가에서 받는 학년도: 오늘 학년도 6년 전부터 2년 뒤까지 (9999 같은 값을 막는다) */
export function termYearRange(now: Date): { min: number; max: number } {
  const y = termOfDate(now).year;
  return { min: y - 6, max: y + 2 };
}

/** 학년도 칸 값 검사 → 틀리면 화면에 보일 한국어 문구, 맞으면 null */
export function termYearError(text: string, now: Date): string | null {
  const { min, max } = termYearRange(now);
  const year = Number(text.trim());
  if (!text.trim() || !Number.isInteger(year)) return '학년도를 숫자로 넣어 주세요.';
  if (year < min || year > max) return `학년도는 ${min}부터 ${max}까지 넣을 수 있어요.`;
  return null;
}
