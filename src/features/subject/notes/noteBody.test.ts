import { describe, expect, test } from 'vitest';
import { appendFig, figKeys, removeFig, withLooseFirst } from './noteBody';

describe('포스트잇 본문: 글·그림 입력 순서', () => {
  test('순서 정보 없는 예전 그림은 맨 위', () => {
    expect(withLooseFirst('글', ['a', 'b'])).toBe('![](fig:a)\n\n![](fig:b)\n\n글');
    expect(withLooseFirst('![](fig:a)\n\n글', ['a'])).toBe('![](fig:a)\n\n글');
    expect(figKeys(withLooseFirst('', ['a']))).toEqual(['a']);
  });
  test('저장된 본문에 더하기·빼기', () => {
    expect(appendFig('글', 'a')).toBe('글\n\n![](fig:a)');
    expect(appendFig('', 'a')).toBe('![](fig:a)');
    expect(removeFig('글\n\n![](fig:a)\n\n끝', 'a')).toBe('글\n\n끝');
  });
});
