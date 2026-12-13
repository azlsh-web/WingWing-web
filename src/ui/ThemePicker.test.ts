/** ⚙️ 테마 칸 문구 (2026-12-13): 배경 움직임에 '미완성 실험' 경고를 붙이지 않고, 견본 점의 뜻을 한 줄로 알려 준다 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ThemePicker } from './ThemePicker';

describe('테마 칸', () => {
  const html = renderToStaticMarkup(createElement(ThemePicker));
  it('배경 움직임에 미완성 · 실험 경고가 없다', () => {
    expect(html).toContain('배경 움직임');
    expect(html).not.toMatch(/미완성|실험|체험판/);
  });
  it('견본의 작은 점이 포인트 색이라는 범례가 있다', () => {
    expect(html).toContain('포인트(작은 점) 색');
  });
});
