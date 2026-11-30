import { describe, expect, it } from 'vitest';
import { findOccurrence, leftovers, markKey, markTarget, occurrenceAt, quizMarkKey, spanOf, trimSpan } from './pen';

describe('펜툴 위치 계산', () => {
  const text = '개체군은 같은 종, 군집은 여러 종. 같은 종끼리';
  it('같은 문구가 여러 번 나오면 몇 번째인지로 찾는다', () => {
    const second = text.lastIndexOf('같은 종');
    expect(occurrenceAt(text, '같은 종', second)).toBe(1);
    expect(findOccurrence(text, '같은 종', 1)).toBe(second);
    expect(spanOf(text, { quote: '같은 종', occurrence: 1 })).toEqual({ start: second, end: second + 4 });
  });
  it('글이 고쳐져 문구가 사라지면 칠하지 않는다', () => {
    expect(spanOf(text, { quote: '생태계', occurrence: 0 })).toBeNull();
    expect(spanOf(text, { quote: '같은 종', occurrence: 5 })).toBeNull();
  });
  it('일부만 겹쳐 덧칠하면 겹치지 않은 앞뒤 조각이 남는다', () => {
    const t = '리눅스 = 커널. 운영체제 전체는';
    const old = { start: t.indexOf('커널'), end: t.indexOf('운영') + 2 }; // "커널. 운영"
    const cut = { start: t.indexOf('운영'), end: t.indexOf('운영') + 4 }; // "운영체제"
    expect(leftovers(t, old, cut)).toEqual([{ quote: '커널.', occurrence: 0 }]);
    // 가운데만 덧칠하면 앞뒤 둘 다 남는다
    expect(leftovers('가나다라마', { start: 0, end: 5 }, { start: 2, end: 3 })).toEqual([{ quote: '가나', occurrence: 0 }, { quote: '라마', occurrence: 0 }]);
    // 통째로 덮으면 남는 게 없다
    expect(leftovers('가나다', { start: 1, end: 2 }, { start: 0, end: 3 })).toEqual([]);
  });
  it('앞뒤 공백은 덜어 낸다', () => {
    expect(trimSpan('  군집 ', 0, 5)).toEqual({ start: 2, end: 4 });
  });
});

describe('펜 자리 이름', () => {
  it('개념 블록은 블록 id, 문제 글은 문제id:칸 — 표시와 자리 이름이 서로 오간다', () => {
    expect(markKey({ blockId: 'b1' })).toBe('b1');
    expect(markKey({ quizId: 'q1', quizPart: 'c2' })).toBe('q1:c2');
    expect(markTarget('b1')).toEqual({ blockId: 'b1' });
    expect(markTarget(quizMarkKey('q1', 'x0'))).toEqual({ quizId: 'q1', quizPart: 'x0' });
  });
});
