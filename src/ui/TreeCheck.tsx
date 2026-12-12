/**
 * 범위 체크 트리 — 장·절·단원을 고르는 곳은 모두 이것을 쓴다.
 * 위를 고르면 아래가 모두 함께 골라지고, 아래를 하나 빼면 위의 체크가 풀린다(반쯤 체크로 보인다).
 * 값은 '통째로 골라진 가장 위 노드' id 목록이라 그대로 scopeNodeIds·unitsInScope에 넣으면 된다.
 */
import type { ReactNode } from 'react';
import { scopeChecks, toggleScope } from '../core';
import type { Id, TreeNode } from '../types/schema';
import { NodeLabel } from './NodeLabel';
import './TreeCheck.css';

/** 모두 선택 · 모두 해제 두 버튼 — 목차처럼 다른 줄에 두고 싶으면 TreeCheck에 bulk={false}를 주고 이것을 따로 둔다 */
export function TreeCheckBulk({ tree, value, onChange }: { tree: TreeNode[]; value: Id[]; onChange: (ids: Id[]) => void }) {
  const { checked } = scopeChecks(tree, value);
  const allOn = tree.length > 0 && tree.every((n) => checked.has(n.id));
  return (
    <div className="tc-bulk">
      <button type="button" className="link" disabled={allOn} onClick={() => onChange(tree.map((n) => n.id))}>모두 선택</button>
      <button type="button" className="link" disabled={value.length === 0} onClick={() => onChange([])}>모두 해제</button>
    </div>
  );
}

export function TreeCheck({ tree, value, onChange, units = true, extra, label, bulk = true }: {
  tree: TreeNode[];
  value: Id[];
  onChange: (ids: Id[]) => void;
  /** false면 장·절까지만 보여 준다 (단원은 고른 장·절을 따라간다) */
  units?: boolean;
  /** 줄 끝에 붙일 것 (예: 문제 수) */
  extra?: (n: TreeNode) => ReactNode;
  label?: string;
  /** false면 모두 선택 · 모두 해제를 그리지 않는다 (TreeCheckBulk를 따로 둘 때) */
  bulk?: boolean;
}) {
  const { checked, partial } = scopeChecks(tree, value);
  const shown = (nodes: TreeNode[]) => units ? nodes : nodes.filter((n) => n.kind !== 'unit');
  const render = (nodes: TreeNode[]): ReactNode => shown(nodes).map((n) => {
    const kids = shown(n.children);
    return (
      <li key={n.id}>
        <label className="tc-row">
          <input type="checkbox" checked={checked.has(n.id)}
            ref={(el) => { if (el) el.indeterminate = partial.has(n.id); }}
            onChange={() => onChange(toggleScope(tree, value, n.id))} />
          <span className={n.kind === 'unit' ? 'tc-unit' : 'tc-group'}><NodeLabel label={n.label} /></span>
          {extra?.(n)}
        </label>
        {kids.length > 0 && <ul>{render(kids)}</ul>}
      </li>
    );
  });
  return (
    <div className="tc-wrap">
      {bulk && <TreeCheckBulk tree={tree} value={value} onChange={onChange} />}
      <ul className="tc" aria-label={label}>{render(tree)}</ul>
    </div>
  );
}
