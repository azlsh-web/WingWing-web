/**
 * 범위 체크 트리 — 장·절·단원을 고르는 곳은 모두 이것을 쓴다.
 * 위를 고르면 아래가 모두 함께 골라지고, 아래를 하나 빼면 위의 체크가 풀린다(반쯤 체크로 보인다).
 * 값은 '통째로 골라진 가장 위 노드' id 목록이라 그대로 scopeNodeIds·unitsInScope에 넣으면 된다.
 */
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { scopeChecks, toggleScope } from '../core';
import type { Id, TreeNode } from '../types/schema';
import { NodeLabel } from './NodeLabel';
import './TreeCheck.css';

export function TreeCheck({ tree, value, onChange, units = true, extra, label, collapsible = false }: {
  tree: TreeNode[];
  value: Id[];
  onChange: (ids: Id[]) => void;
  /** false면 장·절까지만 보여 준다 (단원은 고른 장·절을 따라간다) */
  units?: boolean;
  /** 줄 끝에 붙일 것 (예: 문제 수) */
  extra?: (n: TreeNode) => ReactNode;
  label?: string;
  collapsible?: boolean;
}) {
  const [expanded, setExpanded] = useState<Set<Id>>(() => new Set());
  const { checked, partial } = scopeChecks(tree, value);
  const shown = (nodes: TreeNode[]) => units ? nodes : nodes.filter((n) => n.kind !== 'unit');
  const render = (nodes: TreeNode[]): ReactNode => shown(nodes).map((n) => {
    const kids = shown(n.children);
    const open = !collapsible || expanded.has(n.id);
    const row = (
      <label className="tc-row">
        <input type="checkbox" checked={checked.has(n.id)}
          ref={(el) => { if (el) el.indeterminate = partial.has(n.id); }}
          onChange={() => onChange(toggleScope(tree, value, n.id))} />
        <span className={n.kind === 'unit' ? 'tc-unit' : 'tc-group'}><NodeLabel label={n.label} /></span>
        {extra?.(n)}
      </label>
    );
    return (
      <li key={n.id}>
        {collapsible ? <div className="tc-branch">
          {kids.length ? <button type="button" className="tc-caret" aria-expanded={open}
            aria-label={`${n.label} ${open ? '접기' : '펼치기'}`} onClick={() => setExpanded((prev) => {
              const next = new Set(prev);
              if (next.has(n.id)) next.delete(n.id);
              else next.add(n.id);
              return next;
            })}><ChevronRight size={14} aria-hidden /></button> : <span className="tc-caret" />}
          {row}
        </div> : row}
        {open && kids.length > 0 && <ul>{render(kids)}</ul>}
      </li>
    );
  });
  const allIds = tree.map((n) => n.id);
  const allOn = tree.length > 0 && tree.every((n) => checked.has(n.id));
  return (
    <div className="tc-wrap">
      <div className="tc-bulk">
        <button type="button" className="link" disabled={allOn} onClick={() => onChange(allIds)}>모두 선택</button>
        <button type="button" className="link" disabled={value.length === 0} onClick={() => onChange([])}>모두 해제</button>
      </div>
      <ul className="tc" aria-label={label}>{render(tree)}</ul>
    </div>
  );
}
