import { describe, expect, it } from 'vitest';
import { findOccurrence, occurrenceAt, spanOf, trimSpan } from './pen';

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
  it('앞뒤 공백은 덜어 낸다', () => {
    expect(trimSpan('  군집 ', 0, 5)).toEqual({ start: 2, end: 4 });
  });
});
