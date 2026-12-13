import { describe, expect, it } from 'vitest';
import { termKey, type Term } from '../../core';
import type { Subject } from '../../types/schema';
import { nextTerm, startTermPick, suggestTerm, termList, termYearError } from './term';

const now = new Date(2026, 11, 13, 9);
const keys = (terms: Term[]) => terms.map(termKey);

describe('홈 학기 목록', () => {
  it('로그인 전 둘러보기(기본 학기 뺌): 오늘 학기 · 과목이 있는 학기 · 추가한 학기만', () => {
    const sample = { id: 's', termYear: 2026, termSeason: 'fall', createdAt: '2026-09-01T09:00:00+09:00' } as Subject;
    expect(keys(termList([sample], now, [], false))).toEqual(['2026-fall']);
    expect(keys(termList([sample], now, [{ year: 2026, season: 'winter' }], false))).toEqual(['2026-winter', '2026-fall']);
  });

  it('로그인하면 기본 학기도 그대로 넣는다', () => {
    expect(termList([], now, []).length).toBeGreaterThan(1);
  });

  it('학기 추가 처음 값 = 오늘 학기의 다음 학기 중 목록에 없는 첫 학기', () => {
    expect(nextTerm({ year: 2026, season: 'winter' })).toEqual({ year: 2027, season: 'spring' });
    expect(suggestTerm(termList([], now, [], false), now)).toEqual({ year: 2026, season: 'winter' });
    expect(suggestTerm([{ year: 2026, season: 'fall' }, { year: 2026, season: 'winter' }], now)).toEqual({ year: 2027, season: 'spring' });
  });

  it('학년도: 숫자가 아니거나 범위 밖이면 한국어로 막는다 (9999 등)', () => {
    expect(termYearError('2027', now)).toBeNull();
    expect(termYearError('', now)).toBe('학년도를 숫자로 넣어 주세요.');
    expect(termYearError('20a6', now)).toBe('학년도를 숫자로 넣어 주세요.');
    expect(termYearError('9999', now)).toBe('학년도는 2020부터 2028까지 넣을 수 있어요.');
    expect(termYearError('2019', now)).toContain('2020부터');
  });
});

describe('처음 열 때 기억한 학기 (startTermPick)', () => {
  const list = ['2027-fall', '2026-winter', '2026-fall'];
  const have = new Set(['2026-fall']);
  it('기억한 학기에 과목이 있으면 그 학기', () => {
    expect(startTermPick('2026-fall', list, have, false, false)).toBe('2026-fall');
  });
  it('기억한 학기가 비었으면 오늘 학기부터 (텅 빈 홈으로 열지 않는다)', () => {
    expect(startTermPick('2027-fall', list, have, false, false)).toBeNull();
  });
  it('이번에 직접 넘긴 학기, 과목을 받는 중이면 비어도 그대로', () => {
    expect(startTermPick('2027-fall', list, have, true, false)).toBe('2027-fall');
    expect(startTermPick('2027-fall', list, have, false, true)).toBe('2027-fall');
  });
  it('기억한 게 없거나 목록에 없는 학기면 null', () => {
    expect(startTermPick(null, list, have, false, false)).toBeNull();
    expect(startTermPick('2019-fall', list, have, true, false)).toBeNull();
  });
});
