import { describe, expect, it } from 'vitest';
import type { TreeNode } from '../types/schema';
import { quizUnitsInScope, scopeChecks, toggleScope, unitsInScope } from './tree';

// 장 c1(절 s1(단원 u1,u2), 절 s2(단원 u3)), 장 c2(절 s3)
const n = (id: string, kind: TreeNode['kind'], children: TreeNode[] = []): TreeNode =>
  ({ id, kind, children } as unknown as TreeNode);
const tree = [
  n('c1', 'chapter', [n('s1', 'section', [n('u1', 'unit'), n('u2', 'unit')]), n('s2', 'section', [n('u3', 'unit')])]),
  n('c2', 'chapter', [n('s3', 'section')]),
];

describe('범위 체크 트리', () => {
  it('장을 고르면 그 아래 전체가 체크되고 저장은 장 하나', () => {
    const picked = toggleScope(tree, [], 'c1');
    expect(picked).toEqual(['c1']);
    const { checked } = scopeChecks(tree, picked);
    expect([...checked].sort()).toEqual(['c1', 's1', 's2', 'u1', 'u2', 'u3']);
  });

  it('아래 하나를 빼면 위 체크가 풀리고 나머지는 남는다', () => {
    const picked = toggleScope(tree, ['c1'], 'u1');
    expect(picked).toEqual(['u2', 's2']);
    const { checked, partial } = scopeChecks(tree, picked);
    expect(checked.has('c1')).toBe(false);
    expect(partial.has('c1')).toBe(true);
    expect(partial.has('s1')).toBe(true);
  });

  it('형제를 모두 고르면 부모로 합쳐진다', () => {
    expect(toggleScope(tree, ['s1'], 's2')).toEqual(['c1']);
  });

  it('다시 누르면 꺼진다', () => {
    expect(toggleScope(tree, ['c1', 'c2'], 'c1')).toEqual(['c2']);
  });
});

describe('수업에서 뺀 단원', () => {
  const u = (id: string, label: string): TreeNode => ({ id, kind: 'unit', label, children: [] } as unknown as TreeNode);
  const t = [{ id: 'c', kind: 'chapter', label: '7장', children: [u('a', '7.2.3 소진화'), u('b', '7.2.4 유전자형과 표현형 변이의 유지 (수업에서 뺌)')] } as unknown as TreeNode];

  it('읽기 범위엔 남고 문제 범위에선 빠진다', () => {
    expect(unitsInScope(t, ['c']).map((x) => x.id)).toEqual(['a', 'b']);
    expect(quizUnitsInScope(t, ['c']).map((x) => x.id)).toEqual(['a']);
  });

  it('뺀 단원만 고르면 풀 문제 범위가 비어 있다', () => {
    expect(quizUnitsInScope(t, ['b'])).toEqual([]);
  });
});
