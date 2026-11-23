import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from './index';

describe('빈칸 연습', () => {
  it('켜면 굵은 핵심어를 눌러 볼 수 있는 빈칸으로, 끄면 그대로 둔다', () => {
    const md = '핵심은 **커널**이고 ==셸==도 있다';
    const on = renderToStaticMarkup(<Markdown markdown={md} blank />);
    expect(on.match(/ui-blank/g)?.length).toBe(2);
    expect(on).toContain('role="button"');
    const off = renderToStaticMarkup(<Markdown markdown={md} />);
    expect(off).not.toContain('ui-blank');
  });
});
