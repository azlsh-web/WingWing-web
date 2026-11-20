import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { Markdown } from './index';
const render = (markdown: string) => renderToStaticMarkup(createElement(Markdown, { markdown }));

// 실습 장의 터미널 기록(```console)이 bash 창처럼 프롬프트·명령·출력·에러·주석으로 나뉘는지
describe('Markdown console 블록', () => {
  const md = ['```console', '~/lab1030$ fadd 100', 'bash: 100+: syntax error', '~/lab1030$ echo $?', '1', '~/lab1030$ # (vi) 고침', '```'].join('\n');
  const html = render(md);

  it('프롬프트 경로와 명령을 따로 칠한다', () => {
    expect(html).toContain('<pre class="ui-term">');
    expect(html).toContain('<span class="t-path">~/lab1030</span>$ <span class="t-cmd">fadd 100</span>');
  });
  it('에러 줄·주석 줄·출력 줄을 가른다', () => {
    expect(html).toContain('<span class="t-line t-err">bash: 100+: syntax error</span>');
    expect(html).toContain('<span class="t-comment"># (vi) 고침</span>');
    expect(html).toContain('<span class="t-line ">1</span>');
  });
  it('다른 코드 블록은 그대로', () => {
    expect(render('```bash\necho hi\n```')).toContain('<pre><code class="language-bash">echo hi');
  });
});
