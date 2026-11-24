import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { TreeNode } from '../../../types/schema';
import { UnitTitle } from './UnitTitle';

const node = { id: 'n', subjectId: 's', parentId: null, position: 'a0', kind: 'unit', label: '작업 파일 복원(git restore)', children: [] } as TreeNode;

describe('단원 제목의 시험 제외 표시', () => {
  test('전부 제외면 제목 왼쪽에 ⊘ 시험 제외', () => {
    const html = renderToString(createElement(UnitTitle, { node, excluded: 'all' }));
    expect(html).toMatch(/<h2[^>]*><span class="ed-excluded">⊘ 시험 제외<\/span>작업 파일 복원/);
  });
  test('일부만이면 ⊘ 일부 시험 제외, 없으면 표시 없음', () => {
    expect(renderToString(createElement(UnitTitle, { node, excluded: 'some' }))).toContain('⊘ 일부 시험 제외');
    expect(renderToString(createElement(UnitTitle, { node }))).not.toContain('ed-excluded');
  });
});
