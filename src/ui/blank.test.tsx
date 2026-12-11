import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from './index';

describe('빈칸(셀로판지 판) 핵심어', () => {
  it('켜면 굵은 · 형광 핵심어를 판 색 글자 칸으로(누르기 없음), 끄면 그대로 둔다', () => {
    const md = '핵심은 **커널**이고 ==셸==도 있다';
    const on = renderToStaticMarkup(<Markdown markdown={md} blank />);
    expect(on.match(/class="ui-blank"/g)?.length).toBe(2);
    expect(on).toContain('<strong class="ui-blank">커널</strong>');
    expect(on).toContain('<mark class="ui-blank">셸</mark>');
    // 눌러서 확인하던 빨간 필름은 없앴다
    expect(on).not.toContain('role="button"');
    const off = renderToStaticMarkup(<Markdown markdown={md} />);
    expect(off).not.toContain('ui-blank');
  });
});

describe('그림 주소', () => {
  it('fig:키만 그리고, 바깥 주소 그림은 불러오지 않는다', () => {
    const html = renderToStaticMarkup(<Markdown markdown={'![안](fig:a)\n\n![밖](https://evil.example/p.png?d=1)'} resolveAsset={(key) => `/asset/${key}`} />);
    expect(html).toContain('/asset/a');
    expect(html).not.toContain('evil.example');
    expect(html).toContain('그림 없음');
  });
});
