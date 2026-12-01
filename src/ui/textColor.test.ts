import { describe, expect, test } from 'vitest';
import { groupColors, type ColorMd } from './textColor';

const para = (...children: ColorMd[]): ColorMd => ({ type: 'paragraph', children });
const text = (value: string): ColorMd => ({ type: 'text', value });

describe('글자 색 {색}…{/}', () => {
  test('같은 줄 안의 표시를 색 노드로 묶는다 (굵게가 섞여도)', () => {
    const p = para(text('앞 {red}빨간 '), { type: 'strong', children: [text('굵게')] }, text('{/} 뒤'));
    groupColors(p, true);
    expect(p.children!.map((c) => c.type)).toEqual(['text', 'wwColor', 'text']);
    const c = p.children![1]!;
    expect(c.color).toBe('red');
    expect(c.children!.map((x) => x.type)).toEqual(['text', 'strong']);
    expect(c.data?.hProperties).toEqual({ className: ['ui-tc', 'ui-tc-red'] });
  });
  test('짝이 없거나 모르는 색은 글자 그대로', () => {
    const p = para(text('셸 ${HOME} {1..5} {red}닫지 않음 {/} 하나 더 {/}'));
    groupColors(p);
    expect(p.children!.filter((c) => c.type === 'wwColor')).toHaveLength(1);
    const plain = (n: ColorMd): string => n.value ?? (n.children ?? []).map(plain).join('');
    expect(plain(p)).toBe('셸 ${HOME} {1..5} 닫지 않음  하나 더 {/}');
  });
});
