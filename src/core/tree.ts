import type { Id, TreeNode, TreeNodeRow } from '../types/schema';

/** 같은 부모끼리 position 순서로 정렬한다. 문자열 비교(localeCompare 아님)여야 fractional index가 맞다. */
export function comparePosition(a: { position: string }, b: { position: string }): number {
  if (a.position < b.position) return -1;
  if (a.position > b.position) return 1;
  return 0;
}

/** DB의 평평한 행을 화면용 중첩 트리로 만든다. */
export function buildTree(rows: TreeNodeRow[]): TreeNode[] {
  const byParent = new Map<Id | null, TreeNodeRow[]>();
  for (const row of rows) {
    const list = byParent.get(row.parentId) ?? [];
    list.push(row);
    byParent.set(row.parentId, list);
  }
  const make = (parentId: Id | null): TreeNode[] =>
    [...(byParent.get(parentId) ?? [])]
      .sort(comparePosition)
      .map((row) => ({ ...row, children: make(row.id) }));
  return make(null);
}

export function findNode(nodes: TreeNode[], id: Id): TreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return null;
}

/** 노드 아래의 unit을 목차 순서대로 (자기 자신이 unit이면 자기 자신). */
export function unitsUnder(node: TreeNode): TreeNode[] {
  if (node.kind === 'unit') return [node];
  return node.children.flatMap(unitsUnder);
}

/** 범위(노드 id 목록, 각 노드 = 그 아래 전체) 안의 unit. scope가 없거나 비면 전체. 중복 없이 목차 순서. */
export function unitsInScope(tree: TreeNode[], scopeIds?: Id[] | null): TreeNode[] {
  const all = tree.flatMap(unitsUnder);
  if (!scopeIds || scopeIds.length === 0) return all;
  const wanted = new Set<Id>();
  for (const id of scopeIds) {
    const node = findNode(tree, id);
    if (node) unitsUnder(node).forEach((u) => wanted.add(u.id));
  }
  return all.filter((u) => wanted.has(u.id));
}

/** 루트부터 해당 노드의 부모까지 (자기 자신 제외). */
export function ancestorsOf(rows: TreeNodeRow[], id: Id): TreeNodeRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const chain: TreeNodeRow[] = [];
  let current = byId.get(id)?.parentId ?? null;
  while (current) {
    const row = byId.get(current);
    if (!row) break;
    chain.unshift(row);
    current = row.parentId;
  }
  return chain;
}
