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

/** 수업에서 뺀 가지 — 생성 검사(workflow/check)가 그 아래 문제를 거절한다. 화면은 시험 범위로만 거른다 */
export const isDroppedUnit = (node: { label: string }) => /\(수업에서 뺌\)\s*$/.test(node.label);

/** 과목 화면(개념 · 문제집 · 목차 · 문제 만들기)이 보여 줄 목차 = 시험 범위로 고른 가지만. 고른 게 없으면 전체.
 * 시험 범위 하나로만 거른다 — 수업에서 뺀 가지도 범위 안이면 보인다 (사용자 2026-12-01) */
export function examScopeTree(tree: TreeNode[], scopeIds: readonly Id[] = []): TreeNode[] {
  // 장을 다시 반영해 시험 범위 ID가 전부 바뀐 과목도 기존 내용을 열 수 있어야 한다.
  const knownScope = scopeIds.filter((id) => findNode(tree, id));
  const allowedUnits = knownScope.length ? new Set(unitsInScope(tree, knownScope).map((node) => node.id)) : undefined;
  const prune = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((node) => {
    if (node.kind === 'unit') return !allowedUnits || allowedUnits.has(node.id) ? [node] : [];
    const children = prune(node.children);
    return children.length ? [{ ...node, children }] : [];
  });
  return prune(tree);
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

/**
 * 체크 트리 상태. 고른 노드는 그 아래 전체가 골라진 것으로 보고,
 * 자식이 모두 골라진 부모도 골라진 것으로 본다(예전에 절을 하나씩 고른 기록도 장이 체크로 보이게).
 */
export function scopeChecks(tree: TreeNode[], picked: Id[]): { checked: Set<Id>; partial: Set<Id> } {
  const want = new Set(picked);
  const checked = new Set<Id>();
  const partial = new Set<Id>();
  const visit = (n: TreeNode, inherited: boolean): { all: boolean; any: boolean } => {
    const self = inherited || want.has(n.id);
    const kids = n.children.map((c) => visit(c, self));
    const all = self || (kids.length > 0 && kids.every((k) => k.all));
    const any = all || kids.some((k) => k.any);
    if (all) checked.add(n.id); else if (any) partial.add(n.id);
    return { all, any };
  };
  tree.forEach((n) => visit(n, false));
  return { checked, partial };
}

/** 체크 상태 → 저장할 id: 통째로 골라진 가장 위 노드만. 나중에 그 아래 단원이 늘어도 범위에 들어간다. */
export function compactScope(tree: TreeNode[], checked: Set<Id>): Id[] {
  const out: Id[] = [];
  const walk = (n: TreeNode) => { if (checked.has(n.id)) out.push(n.id); else n.children.forEach(walk); };
  tree.forEach(walk);
  return out;
}

/** 노드 하나를 켜거나 끈 뒤의 범위. 켜면 그 아래 전체, 끄면 그 아래 전체와 위의 체크까지 푼다. */
export function toggleScope(tree: TreeNode[], picked: Id[], id: Id): Id[] {
  const { checked } = scopeChecks(tree, picked);
  const node = findNode(tree, id);
  if (!node) return picked;
  const on = !checked.has(id);
  const sub = (n: TreeNode): Id[] => [n.id, ...n.children.flatMap(sub)];
  for (const x of sub(node)) { if (on) checked.add(x); else checked.delete(x); }
  if (!on) {
    // 위의 체크는 '아래 전부'라는 뜻이라 하나라도 빠지면 함께 푼다
    const trail = (nodes: TreeNode[], up: Id[]): Id[] | null => {
      for (const n of nodes) {
        if (n.id === id) return up;
        const r = trail(n.children, [...up, n.id]);
        if (r) return r;
      }
      return null;
    };
    for (const a of trail(tree, []) ?? []) checked.delete(a);
  }
  // 형제가 모두 켜졌으면 부모도 켜진 것으로 다시 계산해 가장 위만 남긴다
  return compactScope(tree, scopeChecks(tree, compactScope(tree, checked)).checked);
}
