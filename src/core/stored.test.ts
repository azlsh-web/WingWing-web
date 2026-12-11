import { describe, expect, it } from 'vitest';
import { isRecord, storedJson, storedObject } from './stored';

describe('저장소에서 읽은 값은 모양을 확인하고 쓴다', () => {
  it('storedJson — 없거나 깨진 글자는 undefined, 나머지는 아직 모르는 값', () => {
    expect(storedJson(null)).toBeUndefined();
    expect(storedJson('')).toBeUndefined();
    expect(storedJson('{"id":')).toBeUndefined();
    expect(storedJson('null')).toBeNull();
    expect(storedJson('["a"]')).toEqual(['a']);
  });
  it('storedObject — 객체면 그대로, 배열 · null · 글자 · 깨진 값은 null (as 단언이면 그대로 통과하던 값들)', () => {
    expect(storedObject('{"a":1}')).toEqual({ a: 1 });
    expect(storedObject('[1]')).toBeNull();
    expect(storedObject('null')).toBeNull();
    expect(storedObject('"x"')).toBeNull();
    expect(storedObject('{')).toBeNull();
    expect(storedObject(null)).toBeNull();
  });
  it('isRecord', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
  });
});
