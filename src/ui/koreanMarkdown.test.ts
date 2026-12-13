import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { Markdown, preloadMarkdown } from './index';

type Props = Parameters<typeof Markdown>[0];
const render = (props: Props) => renderToStaticMarkup(createElement(Markdown, props));

// 실제 글에서 깨져 보이던 모양 (2026-12-13) — 굵게 141곳 · 물결 취소선 41곳 · 선지 수식 171곳
describe('한국어 글 마크다운', () => {
  beforeAll(() => preloadMarkdown());
  it('닫는 ** 앞이 괄호, 뒤가 한글이어도 굵게', () => {
    const html = render({ markdown: '**뇌간(뇌줄기, brain stem)**은 중뇌로, **대뇌겉질(대뇌피질, cerebral cortex)**은 회색질 층이다' });
    expect(html).toContain('<strong>뇌간(뇌줄기, brain stem)</strong>은');
    expect(html).toContain('<strong>대뇌겉질(대뇌피질, cerebral cortex)</strong>은');
    expect(html).not.toContain('**');
  });

  it('물결 하나는 범위(10~50%)이고 취소선이 아니다. ~~두 개~~만 취소선', () => {
    const html = render({ markdown: '총 생산성의 10~50%를 쓰고 50~90%를 남긴다. ~~지운 말~~' });
    expect(html).toContain('10~50%를 쓰고 50~90%를');
    expect(html.match(/<del>/g)?.length).toBe(1);
    expect(html).toContain('<del>지운 말</del>');
  });

  it('한 줄 글(선지)은 span 안에 수식 · 코드를 그린다', () => {
    const html = render({ inline: true, markdown: '$\\text{Na}^+$ 펌프와 `git apply`' });
    expect(html.startsWith('<span class="ui-markdown ui-md-inline">')).toBe(true);
    expect(html).not.toMatch(/<(div|p)[ >]/);
    expect(html).toContain('class="katex"');
    expect(html).toContain('<code>git apply</code>');
  });
});
