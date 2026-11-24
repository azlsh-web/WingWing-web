import type { TreeNode } from '../../../types/schema';
import { NodeLabel } from './NodeLabel';

/** 단원 제목. 시험 제외 항목이 있으면 제목 왼쪽에 ⊘ — 열자마자 "이건 시험에 안 나온다"가 보이게 (자세한 범위는 본문 표시) */
export function UnitTitle({ node, excluded }: { node: TreeNode; excluded?: 'all' | 'some' }) {
  return (
    <h2 className="ed-h2">
      {excluded && <span className="ed-excluded">{excluded === 'some' ? '⊘ 일부 시험 제외' : '⊘ 시험 제외'}</span>}
      <NodeLabel label={node.label} />
    </h2>
  );
}
