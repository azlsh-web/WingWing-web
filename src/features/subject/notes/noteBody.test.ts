import { describe, expect, test } from 'vitest';
import { appendFig, figKeys, fromEditable, insertAt, removeFig, toEditable, withLooseFirst } from './noteBody';

describe('포스트잇 본문: 글·그림 입력 순서', () => {
  test('고칠 때는 [그림 N], 저장하면 다시 그림 줄', () => {
    const md = '앞 글\n\n![](fig:s/notes/u/a)\n\n가운데\n\n![](fig:s/notes/u/b)';
    const { text, keys } = toEditable(md);
    expect(text).toBe('앞 글\n[그림 1]\n가운데\n[그림 2]');
    expect(keys).toEqual(['s/notes/u/a', 's/notes/u/b']);
    expect(fromEditable(text, keys)).toEqual({ markdown: md, used: keys });
  });
  test('[그림 N]을 지우면 그 그림이 빠지고, 없는 번호는 글자로 남는다', () => {
    const { markdown, used } = fromEditable('글\n[그림 2]\n[그림 7]', ['a', 'b']);
    expect(used).toEqual(['b']);
    expect(markdown).toBe('글\n\n![](fig:b)\n\n[그림 7]');
  });
  test('순서 정보 없는 예전 그림은 맨 위', () => {
    expect(withLooseFirst('글', ['a', 'b'])).toBe('![](fig:a)\n\n![](fig:b)\n\n글');
    expect(withLooseFirst('![](fig:a)\n\n글', ['a'])).toBe('![](fig:a)\n\n글');
    expect(figKeys(withLooseFirst('', ['a']))).toEqual(['a']);
  });
  test('한 줄 바꿈으로 적어도 그림은 따로 문단', () => {
    expect(fromEditable('앞 글\n[그림 1]\n뒤 글', ['a']).markdown).toBe('앞 글\n\n![](fig:a)\n\n뒤 글');
  });
  test('커서 자리에 넣으면 자기 줄에', () => {
    expect(insertAt('가나', 1, '[그림 1]')).toEqual({ text: '가\n[그림 1]\n나', caret: 9 });
    expect(insertAt('', 0, '[그림 1]')).toEqual({ text: '[그림 1]', caret: 6 });
    expect(insertAt('가\n', 2, '[그림 1]').text).toBe('가\n[그림 1]');
  });
  test('저장된 본문에 더하기·빼기', () => {
    expect(appendFig('글', 'a')).toBe('글\n\n![](fig:a)');
    expect(appendFig('', 'a')).toBe('![](fig:a)');
    expect(removeFig('글\n\n![](fig:a)\n\n끝', 'a')).toBe('글\n\n끝');
  });
});
