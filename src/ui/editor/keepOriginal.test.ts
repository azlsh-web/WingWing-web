import { describe, expect, test } from 'vitest';
import { makeKeeper, type TopSpan } from './keepOriginal';

// 편집기 대신: 블록 = 원래 글 조각, "정규화"는 목록 기호를 -로 바꾸고 끝 공백을 지우는 것으로 흉내 낸다
const norm = (s: string) => s.replace(/^\* /gm, '- ').trimEnd();
function split(md: string): { spans: TopSpan[]; nodes: string[] } {
  const spans: TopSpan[] = [];
  const re = /[^\n]+(?:\n[^\n]+)*/g;
  for (const m of md.matchAll(re)) spans.push({ start: m.index, end: m.index + m[0].length });
  return { spans, nodes: spans.map((s) => md.slice(s.start, s.end)) };
}
const keeper = (md: string) => { const { spans, nodes } = split(md); return makeKeeper({ original: md, spans, nodes, one: norm }); };

describe('안 고친 문단은 원래 글 그대로', () => {
  const md = '첫 문단\n\n* 별 목록\n* 둘째\n\n\n셋째 문단  \n';
  test('그대로 저장하면 한 글자도 안 바뀐다', () => {
    expect(keeper(md)(split(md).nodes, () => 'X')).toBe(md);
  });
  test('한 문단만 고치면 그 문단만 정규화된 새 글', () => {
    const next = ['첫 문단 고침', ...split(md).nodes.slice(1)];
    expect(keeper(md)(next, () => 'X')).toBe('첫 문단 고침\n\n* 별 목록\n* 둘째\n\n\n셋째 문단  \n');
  });
  test('문단을 지우거나 넣어도 나머지는 그대로', () => {
    const [a, b] = split(md).nodes;
    expect(keeper(md)([a!, '새 문단', b!], () => 'X')).toBe('첫 문단\n\n새 문단\n\n* 별 목록\n* 둘째\n');
  });
  test('짝을 못 지으면 통째로 새로 쓴다', () => {
    const k = makeKeeper({ original: md, spans: [], nodes: ['a'], one: norm });
    expect(k(['a'], () => '통째')).toBe('통째');
  });
  test('다 지우면 빈 글', () => {
    expect(keeper(md)([], () => 'X')).toBe('');
  });
});
