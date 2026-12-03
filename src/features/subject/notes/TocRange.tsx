import { useState } from 'react';
import { compactScope, scopeChecks, unitsInScope, unitsUnder } from '../../../core';
import type { Id, TreeNode } from '../../../types/schema';
import { Button, TreeCheck } from '../../../ui';
import './TocRange.css';

type Endpoint = { id: Id; label: string; first: Id; last: Id };

function endpoints(nodes: TreeNode[], parents: string[] = []): Endpoint[] {
  return nodes.flatMap((node) => {
    const path = [...parents, node.label];
    const units = unitsUnder(node);
    if (!units.length) return [];
    return [
      { id: node.id, label: path.join(' › '), first: units[0]!.id, last: units.at(-1)!.id },
      ...endpoints(node.children, path),
    ];
  });
}

export function TocRange({ tree, initial, onApply }: {
  tree: TreeNode[];
  initial: Id[];
  onApply: (ids: Id[]) => void;
}) {
  const [picked, setPicked] = useState(initial);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const options = endpoints(tree);
  const units = unitsInScope(tree);
  const count = picked.length ? unitsInScope(tree, picked).length : 0;

  function selectInterval(startId: Id, endId: Id) {
    const from = options.find(({ id }) => id === startId);
    const to = options.find(({ id }) => id === endId);
    if (!from || !to) return;
    const indexOf = (id: Id) => units.findIndex((unit) => unit.id === id);
    const first = Math.min(indexOf(from.first), indexOf(to.first));
    const last = Math.max(indexOf(from.last), indexOf(to.last));
    const ids = units.slice(first, last + 1).map(({ id }) => id);
    setPicked(compactScope(tree, scopeChecks(tree, ids).checked));
  }

  const choices = options.map(({ id, label }) => <option key={id} value={id}>{label}</option>);
  return (
    <>
      <div className="toc-range-ends">
        <label>시작<select value={start} onChange={(event) => {
          setStart(event.target.value);
          selectInterval(event.target.value, end);
        }}>
          <option value="">시작 위치 선택</option>
          {choices}
        </select></label>
        <label>끝<select value={end} onChange={(event) => {
          setEnd(event.target.value);
          selectInterval(start, event.target.value);
        }}>
          <option value="">끝 위치 선택</option>
          {choices}
        </select></label>
      </div>
      <TreeCheck tree={tree} value={picked} label="문제 풀이 범위" collapsible onChange={(ids) => {
        setStart('');
        setEnd('');
        setPicked(ids);
      }} />
      <div className="toc-footer toc-range-actions">
        <span role="status">{count}개 단원 선택</span>
        <Button size="small" variant="primary" disabled={!count} onClick={() => onApply(picked)}>이 범위로 문제 풀기</Button>
      </div>
    </>
  );
}
