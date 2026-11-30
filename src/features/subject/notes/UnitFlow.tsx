import { Fragment, useMemo, type ReactNode } from 'react';
import { ancestorsOf } from '../../../core';
import type { Id, TreeNodeRow } from '../../../types/schema';
import { NodeLabel } from '../../../ui';
import type { Unit } from './content';

/** 단원마다 범위 아래의 묶음 줄(장·절·소단원·소주제…) — 앞 단원과 달라지는 층부터 제목을 다시 보여 준다. 깊이는 정해져 있지 않다 */
function groupHeads(nodes: TreeNodeRow[], units: Unit[], scopeId: Id | null | undefined) {
  let prev: { id: Id; label: string }[] = [];
  return units.map((u) => {
    const chain = ancestorsOf(nodes, u.node.id);
    const chainBelow = chain.slice(chain.findIndex((n) => n.id === scopeId) + 1);
    let same = 0;
    while (same < chainBelow.length && prev[same]?.id === chainBelow[same]!.id) same++;
    prev = chainBelow;
    return chainBelow.slice(same).map((n, i) => ({ id: n.id, label: n.label, depth: same + i }));
  });
}

/** 개념과 문제집에 같은 목차 제목과 이동 지점을 그린다. */
export function UnitFlow({ nodes, units, scopeId, children }: {
  nodes: TreeNodeRow[];
  units: Unit[];
  scopeId?: Id | null;
  children: (unit: Unit) => ReactNode;
}) {
  const headings = useMemo(() => groupHeads(nodes, units, scopeId), [nodes, units, scopeId]);
  return headings.map((heads, i) => (
    <Fragment key={units[i]!.node.id}>
      {heads.map((h) => (
        <p key={h.id} data-group={h.id} className={'read-group d' + Math.min(h.depth, 3)} role="heading" aria-level={Math.min(h.depth + 2, 6)}>
          <NodeLabel label={h.label} />
        </p>
      ))}
      {children(units[i]!)}
    </Fragment>
  ));
}
