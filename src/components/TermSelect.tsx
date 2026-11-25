/* eslint-disable react-refresh/only-export-components -- 학기 기억 함수를 같이 둔다 */
/**
 * 맨 윗줄 학기 고르기 — 홈과 학습 화면이 같은 것을 쓴다 (사용자 2026-11-25).
 * 이름은 짧게(26-2 · 26-여름): 폰 머리줄에 🏠 · 학기 · ⚙️가 함께 들어가게. 고른 학기는 이 브라우저에 기억한다.
 */
import { clockNow, compareTermDesc, subjectTerm, termKey, termOfDate, termShort, type Term } from '../core';
import { useSubjects } from '../data/DataProvider';
import './TermSelect.css';

const TERM_KEY = 'wingwing:term';
export const loadTermPick = (): string | null => { try { return localStorage.getItem(TERM_KEY); } catch { return null; } };
export const saveTermPick = (key: string) => { try { localStorage.setItem(TERM_KEY, key); } catch { /* 기억 못 해도 지금은 쓴다 */ } };

/** 고를 수 있는 학기: 오늘 학기 + 과목이 있는 학기 (최근이 위) */
export function useTermList(extra: readonly Term[] = []): Term[] {
  const { data: subjects = [] } = useSubjects();
  const terms = new Map<string, Term>();
  for (const t of [termOfDate(clockNow()), ...extra, ...subjects.map(subjectTerm)]) terms.set(termKey(t), t);
  return [...terms.values()].sort(compareTermDesc);
}

export function TermSelect({ value, onPick, extra }: { value: Term; onPick: (key: string) => void; extra?: readonly Term[] }) {
  const list = useTermList([value, ...(extra ?? [])]);
  return (
    <select className="term-select" aria-label="학기" value={termKey(value)} onChange={(e) => onPick(e.target.value)}>
      {list.map((t) => <option key={termKey(t)} value={termKey(t)}>{termShort(t)}</option>)}
    </select>
  );
}
