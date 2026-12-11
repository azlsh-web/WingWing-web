import { describe, expect, it } from 'vitest';
import { cleanAnswer } from './askText';

describe('AI 답에서 그림과 바깥 주소를 걷어낸다', () => {
  it('그림은 설명 글자만 남는다 (그려지는 순간 요청이 나가므로)', () => {
    expect(cleanAnswer('앞 ![몰래](https://evil.example/x.png?q=secret) 뒤')).toBe('앞 몰래 뒤');
    expect(cleanAnswer('![](https://evil.example/a)')).toBe('');
    expect(cleanAnswer('![그림](fig:k1)')).toBe('그림');
  });
  it('참조 방식 그림 · 링크도 남지 않는다', () => {
    const out = cleanAnswer('![a][one] 그리고 [여기][one]\n\n[one]: https://evil.example/p');
    expect(out).not.toMatch(/evil|\]\[|\]:/);
    expect(out).toContain('a 그리고 여기');
  });
  it('링크는 글자만, 맨 주소는 지운다', () => {
    expect(cleanAnswer('[눌러 보세요](https://evil.example/login)')).toBe('눌러 보세요');
    expect(cleanAnswer('자세한 건 https://evil.example/a?b=1 에서')).toBe('자세한 건 (주소 생략) 에서');
    expect(cleanAnswer('<https://evil.example> 또는 www.evil.example/x')).toBe('(주소 생략) 또는 (주소 생략)');
  });
  it('보통 글 · 수식 · 표 · 형광펜은 그대로', () => {
    const md = '**정답은 2번**이에요.\n\n- $a^2 + b^2$\n- ==중요== [1]\n\n| 가 | 나 |\n|---|---|\n| 1 | 2 |';
    expect(cleanAnswer(md)).toBe(md);
  });
});
