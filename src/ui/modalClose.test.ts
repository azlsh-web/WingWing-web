import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Modal } from './index';

const render = (closeButton?: boolean) =>
  renderToStaticMarkup(createElement(Modal, { open: true, title: '과목 관리', onClose: () => {}, closeButton, children: createElement('p', null, '내용') }));

describe('공용 창 × 닫기', () => {
  it('closeButton을 켠 창만 × 단추가 있다', () => {
    expect(render(true)).toContain('aria-label="닫기"');
    expect(render(true)).toContain('ui-modal-body has-x');
    expect(render()).not.toContain('aria-label="닫기"');
    expect(render(false)).not.toContain('has-x');
  });
  it('×는 맨 뒤 순서 — 창이 열릴 때 첫 초점이 내용에 간다', () => {
    const html = render(true);
    expect(html.indexOf('내용')).toBeLessThan(html.indexOf('aria-label="닫기"'));
  });
});
