import type { Id, TreeNode, TreeNodeRow } from '../types/schema';

/**
 * 같은 부모끼리 position 순서로 정렬한다. 문자열 비교(localeCompare 아님)여야 fractional index가 맞다.
 * position이 같으면 id로 갈라 언제나 같은 순서가 나오게 한다.
 */
export function comparePosition(a: { position: string; id?: string }, b: { position: string; id?: string }): number {
  if (a.position < b.position) return -1;
  if (a.position > b.position) return 1;
  const ai = a.id ?? '';
  const bi = b.id ?? '';
  return ai < bi ? -1 : ai > bi ? 1 : 0;
}

/**
 * DB의 평평한 행을 화면용 중첩 트리로 만든다.
 * 부모를 잃은 행(부모가 지워졌거나 다른 과목)은 숨기지 않고 최상위 뒤에 붙인다 — 내용이 사라져 보이는 것보다 낫다.
 * 순환 참조는 한 번 방문한 노드를 다시 내려가지 않아 끊는다.
 */
export function buildTree(rows: TreeNodeRow[]): TreeNode[] {
  const ids = new Set(rows.map((r) => r.id));
  const byParent = new Map<Id | null, TreeNodeRow[]>();
  const roots: TreeNodeRow[] = [];
  const orphans: TreeNodeRow[] = [];
  for (const row of rows) {
    if (row.parentId === null) roots.push(row);
    else if (!ids.has(row.parentId) || row.parentId === row.id) orphans.push(row);
    else {
      const list = byParent.get(row.parentId) ?? [];
      list.push(row);
      byParent.set(row.parentId, list);
    }
  }
  const visited = new Set<Id>();
  const make = (list: TreeNodeRow[]): TreeNode[] =>
    [...list]
      .sort(comparePosition)
      .filter((row) => !visited.has(row.id) && visited.add(row.id))
      .map((row) => ({ ...row, children: make(byParent.get(row.id) ?? []) }));
  const tree = [...make(roots), ...make(orphans)];
  // 순환에만 걸린 행(최상위에서 닿지 않음)도 최상위로 꺼낸다
  const stranded = rows.filter((r) => !visited.has(r.id));
  return stranded.length ? [...tree, ...make(stranded)] : tree;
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

/** 루트부터 해당 노드의 부모까지 (자기 자신 제외). 순환이 있어도 멈춘다. */
export function ancestorsOf(rows: TreeNodeRow[], id: Id): TreeNodeRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const chain: TreeNodeRow[] = [];
  const seen = new Set<Id>([id]);
  let current = byId.get(id)?.parentId ?? null;
  while (current && !seen.has(current)) {
    const row = byId.get(current);
    if (!row) break;
    seen.add(current);
    chain.unshift(row);
    current = row.parentId;
  }
  return chain;
}
