import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { Markdown, preloadMarkdown } from './index';

// 그리는 본체는 나중에 받는다 — 받아 둔 뒤에는 기다림 없이 바로 그린다
beforeAll(() => preloadMarkdown());

const resolve = (key: string) => (key === 'i17-a01-9' ? undefined : `/asset/${key}`);
const html = (markdown: string) => renderToStaticMarkup(createElement(Markdown, { markdown, resolveAsset: resolve }));
const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0;

describe('학습 그림 띠', () => {
  it('개념 끝에 이어진 학습 그림은 한 줄 띠로 묶고, 교재 그림은 띠 밖에 그대로 둔다', () => {
    const out = html([
      '- 예: 굴토끼 24마리가 퍼졌다.',
      '![그림 17.1 굴토끼](fig:c17-01)',
      '![생물과 환경](fig:i17-a01-1)',
      '![굴토끼의 증가](fig:i17-a01-2)',
      '![굴토끼 피해](fig:i17-a01-3)',
    ].join('\n'));
    expect(count(out, /class="ui-fig-strip"/g)).toBe(1);
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(3);
    expect(out).toContain('<figcaption>굴토끼의 증가</figcaption>');
    // 교재 그림은 같은 배율 그림(.ui-fig)으로, 띠 앞에
    expect(out).toContain('class="ui-fig"');
    expect(out.indexOf('/asset/c17-01')).toBeLessThan(out.indexOf('ui-fig-strip'));
    // 글은 그대로
    expect(out).toContain('굴토끼 24마리가 퍼졌다.');
  });

  it('학습 그림이 없는 문단은 바꾸지 않는다', () => {
    const out = html('![도식](fig:d17-levels)\n![교재](fig:c17-02)');
    expect(out).not.toContain('ui-fig-strip');
    expect(count(out, /class="ui-fig"/g)).toBe(2);
  });

  it('띠 안에서 못 찾은 그림은 "그림 없음"으로 남기고 나머지는 그린다', () => {
    const out = html('![있음](fig:i17-a01-1)\n![없음](fig:i17-a01-9)');
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(1);
    expect(out).toContain('그림 없음: 없음');
  });

  it('띠 뒤에 글이 이어지면 글 문단으로 다시 나눈다', () => {
    const out = html('![하나](fig:i9-a01-1)\n![둘](fig:i9-a01-2)\n다음 줄 글');
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(2);
    expect(out.indexOf('ui-fig-strip')).toBeLessThan(out.indexOf('다음 줄 글'));
  });
});
