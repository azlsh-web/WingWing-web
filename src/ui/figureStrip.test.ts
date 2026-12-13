import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { Markdown, preloadMarkdown } from './index';

// 그리는 본체는 나중에 받는다 — 받아 둔 뒤에는 기다림 없이 바로 그린다
beforeAll(() => preloadMarkdown());

const resolve = (key: string) => (key === 'i17-a01-9' ? undefined : `/asset/${key}`);
const html = (markdown: string) => renderToStaticMarkup(createElement(Markdown, { markdown, resolveAsset: resolve }));
/** 학습 화면 개념 본문(LearningContent)처럼 그린다 */
const concept = (markdown: string) => renderToStaticMarkup(createElement(Markdown, { markdown, resolveAsset: resolve, figureStrip: 'concept' }));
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

// 실제 9장 뼈대의 항목 하나(a03) — 그림 줄이 글머리 바로 뒤에 빈 줄 없이 붙어 있다
const a03 = [
  '**오파린-할데인 가설과 밀러-유레이 모의실험** — 환원적 원시대기에서 유기분자가 합성되었다는 가설이다.',
  '- 1953년 유레이와 밀러는 밀폐된 장치에 불꽃 방전을 가했다.',
  '- 일주일 뒤 수집된 용액에서 다양한 유기화합물이 발견되었다.',
  '![그림 9.1 밀러-유레이 실험장치](fig:c9-01)',
  '![밀러-유레이 실험장치](fig:i9-a03-1)',
  '![환원적 원시대기](fig:i9-a03-2)',
].join('\n');

describe('개념 본문 그림 띠 (figureStrip: concept)', () => {
  it('교재 그림까지 한 띠로 모으고, 띠는 목록 밖(맨 위 블록)에 두며 글머리 글은 그대로 둔다', () => {
    const out = concept(a03);
    expect(count(out, /class="ui-fig-strip"/g)).toBe(1);
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(3);
    expect(out).not.toContain('class="ui-fig"');
    // 교재 그림 먼저, 학습 그림은 글 순서대로
    const at = (key: string) => out.indexOf(`/asset/${key}"`);
    expect(at('c9-01')).toBeLessThan(at('i9-a03-1'));
    expect(at('i9-a03-1')).toBeLessThan(at('i9-a03-2'));
    // 띠는 목록이 끝난 뒤, 목록 항목 안이 아니다
    expect(out.indexOf('</ul>')).toBeLessThan(out.indexOf('ui-fig-strip'));
    expect(out).toContain('<li>일주일 뒤 수집된 용액에서 다양한 유기화합물이 발견되었다.</li>');
    expect(out).toContain('<figcaption>그림 9.1 밀러-유레이 실험장치</figcaption>');
  });

  it('글 가운데 있는 교재 그림도 빼서 끝의 띠 맨 앞에 둔다', () => {
    const out = concept([
      '**체형의 대칭성** — 해면동물은 비대칭이다.',
      '- 방사대칭: 바퀴살 모양이다.',
      '![그림 9.26 체형의 대칭 양상](fig:c9-26)',
      '- 좌우대칭: 두화가 일어났다.',
      '',
      '![방사대칭 · 좌우대칭](fig:i9-f03-1)',
      '![두화](fig:i9-f03-2)',
    ].join('\n'));
    expect(count(out, /class="ui-fig-strip"/g)).toBe(1);
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(3);
    expect(out).not.toContain('class="ui-fig"');
    expect(out.indexOf('/asset/c9-26"')).toBeLessThan(out.indexOf('/asset/i9-f03-1"'));
    // 띠는 마지막 그림 자리(끝) — 앞의 글은 모두 띠 위에
    expect(out.indexOf('두화가 일어났다.')).toBeLessThan(out.indexOf('ui-fig-strip'));
    expect(out).toContain('방사대칭: 바퀴살 모양이다.');
  });

  it('학습 그림 없이 교재 그림·도식만 있는 개념도 띠로 묶는다', () => {
    const out = concept('- 체강은 빈 공간이다.\n![체강 비교](fig:d9-coelom-protostome)\n![그림 9.27 체강](fig:c9-27)');
    expect(count(out, /class="ui-fig-strip"/g)).toBe(1);
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(2);
    expect(out.indexOf('/asset/d9-coelom-protostome"')).toBeLessThan(out.indexOf('/asset/c9-27"'));
    expect(out).toContain('<li>체강은 빈 공간이다.</li>');
  });

  it('그림만 있던 글머리는 빈 항목으로 남기지 않는다', () => {
    const out = concept('- 글 하나\n- ![교재](fig:c9-30)');
    expect(count(out, /<li>/g)).toBe(1);
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(1);
  });

  it('마지막 그림 뒤에 글이 이어지면 띠 뒤 문단으로 둔다', () => {
    const out = concept('앞 글\n![교재](fig:c9-31)\n![학습](fig:i9-a31-1)\n뒤 글');
    expect(out.indexOf('앞 글')).toBeLessThan(out.indexOf('ui-fig-strip'));
    expect(out.indexOf('ui-fig-strip')).toBeLessThan(out.indexOf('뒤 글'));
  });

  it('제목이나 항목 표시(▸ 키)로 나뉜 다른 개념의 그림은 섞지 않는다', () => {
    const out = concept([
      '▸ a01 {교재 178}',
      '- 첫 개념',
      '![첫 교재](fig:c9-40)',
      '![첫 학습](fig:i9-a01-1)',
      '',
      '▸ a02 {교재 179}',
      '- 둘째 개념',
      '![둘째 학습](fig:i9-a02-1)',
      '',
      '### 다음 단원',
      '![셋째 교재](fig:c9-41)',
    ].join('\n'));
    expect(count(out, /class="ui-fig-strip"/g)).toBe(3);
    const strips = out.split('class="ui-fig-strip"').slice(1);
    expect(strips[0]).toContain('/asset/c9-40"');
    expect(strips[0]).toContain('/asset/i9-a01-1"');
    expect(strips[0]).not.toContain('/asset/i9-a02-1"');
    expect(out.indexOf('둘째 개념')).toBeLessThan(out.indexOf('/asset/i9-a02-1"'));
    expect(out.indexOf('다음 단원')).toBeLessThan(out.indexOf('/asset/c9-41"'));
  });

  it('기본(개념 본문이 아닌 곳: 문제·펫쌤 설명)은 교재 그림을 글 자리에 그대로 둔다', () => {
    const stem = html('다음 그림에서 A는 무엇인가?\n\n![그림 9.1 밀러-유레이 실험장치](fig:c9-01)\n\n보기를 고르시오.');
    expect(stem).not.toContain('ui-fig-strip');
    expect(stem).toContain('class="ui-fig"');
    expect(stem.indexOf('무엇인가?')).toBeLessThan(stem.indexOf('/asset/c9-01'));
    expect(stem.indexOf('/asset/c9-01')).toBeLessThan(stem.indexOf('보기를 고르시오.'));
    // 같은 글도 기본 모드면 학습 그림만 띠, 교재 그림은 띠 밖
    const out = html(a03);
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(2);
    expect(out.indexOf('/asset/c9-01')).toBeLessThan(out.indexOf('ui-fig-strip'));
  });

  it('띠 안에서 못 찾은 그림은 "그림 없음"으로 남긴다', () => {
    const out = concept('![교재](fig:c9-01)\n![없음](fig:i17-a01-9)');
    expect(count(out, /class="ui-fig-thumb"/g)).toBe(1);
    expect(out).toContain('그림 없음: 없음');
  });
});
