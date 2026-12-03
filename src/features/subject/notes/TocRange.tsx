import { useState } from 'react';
import { unitsInScope } from '../../../core';
import type { Id, TreeNode } from '../../../types/schema';
import { Button, TreeCheck } from '../../../ui';
import './TocRange.css';

export function TocRange({ tree, initial, onApply }: {
  tree: TreeNode[];
  initial: Id[];
  onApply: (ids: Id[]) => void;
}) {
  const [picked, setPicked] = useState(initial);
  const count = picked.length ? unitsInScope(tree, picked).length : 0;
  return (
    <>
      <TreeCheck tree={tree} value={picked} label="문제 풀이 범위" onChange={setPicked} />
      <div className="toc-footer toc-range-actions">
        <span role="status">{count}개 단원 선택</span>
        <Button size="small" variant="primary" disabled={!count} onClick={() => onApply(picked)}>이 범위로 문제 풀기</Button>
      </div>
    </>
  );
}
