import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { LineChanges } from './LineChanges';

const html = (before: string, after: string) => renderToString(createElement(LineChanges, { before, after }));

describe('🕘 달라진 줄', () => {
  test('더한 줄 · 뺀 줄 수와 줄마다 색 칸(기호 + 화면 읽기 글)', () => {
    const out = html('가\n나\n다', '가\n너\n다\n라');
    expect(out).toContain('더한 줄 2개');
    expect(out).toContain('뺀 줄 1개');
    expect(out.match(/<li class="ed-diff-add"/g)).toHaveLength(2);
    expect(out.match(/<li class="ed-diff-del"/g)).toHaveLength(1);
    expect(out.match(/<li class="ed-diff-same"/g)).toHaveLength(2);
    expect(out).toMatch(/<li class="ed-diff-del"><span class="ed-diff-sign" aria-hidden="true">-<\/span><span class="sr-only">뺀 줄: <\/span>나<\/li>/);
  });

  test('바뀐 곳에서 먼 같은 줄은 접어 개수만', () => {
    const before = Array.from({ length: 10 }, (_, i) => `줄${i + 1}`).join('\n');
    const out = html(before, before.replace('줄9', '줄9!'));
    expect(out).toContain('같은 줄 6개');
    expect(out).not.toContain('>줄1<');
  });

  test('글이 같으면 같다고만', () => {
    expect(html('가', '가')).toContain('바로 앞 버전과 글이 같아요.');
  });
});
