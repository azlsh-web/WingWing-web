import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { Markdown, ansiSegments, preloadMarkdown } from './index';

// 그리는 본체는 나중에 받는다 — 받아 둔 뒤에는 기다림 없이 바로 그린다
beforeAll(() => preloadMarkdown());

const render = (markdown: string) => renderToStaticMarkup(createElement(Markdown, { markdown }));
const E = '\u001b';

// 실습 장의 터미널 기록(```console)은 기록에 담긴 터미널 색(ANSI)을 그대로 그린다
describe('Markdown console 블록', () => {
  const prompt = `${E}[01;32mfoss054@ajousw${E}[00m:${E}[01;34m~/lab1030${E}[00m$ ls`;
  const md = ['```console', prompt, `test.sh  ${E}[01;32mio${E}[0m  ${E}[01;36mslink${E}[0m`, '```'].join('\n');
  let html = '';
  beforeAll(() => { html = render(md); });

  it('프롬프트: 굵은 초록 사용자@호스트, 굵은 파란 경로 (굵게 + 기본색 = 밝은 색)', () => {
    expect(html).toContain('<pre class="ui-term">');
    expect(html).toContain('<span class="t-fg10 t-bold">foss054@ajousw</span>:<span class="t-fg12 t-bold">~/lab1030</span>$ ls');
  });
  it('ls 결과의 색도 그대로', () => {
    expect(html).toContain('<span class="t-fg14 t-bold">slink</span>');
  });
  it('색 코드를 조각으로 나눈다', () => {
    expect(ansiSegments(`a${E}[31mb${E}[0mc`).map((s) => [s.text, s.pen.fg])).toEqual([['a', undefined], ['b', 1], ['c', undefined]]);
  });
  it('다른 코드 블록은 그대로', () => {
    expect(render('```bash\necho hi\n```')).toContain('<pre><code class="language-bash">echo hi');
  });
});
