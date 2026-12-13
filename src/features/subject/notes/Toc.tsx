/** 목차에서 읽을 위치로 이동하거나 공부 범위(개념 · 문제집이 같이 따름)를 고른다. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronRight, ListChecks, Pencil, Trash2 } from 'lucide-react';
import { scopeChecks } from '../../../core';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { Id, MasteryStat, TreeNode } from '../../../types/schema';
import { Button, Modal, NodeLabel, TreeCheck, TreeCheckBulk, useToast } from '../../../ui';
import { useSubjectView } from './view';

/** 목차 고치기에서 노드 하나: 이름 칸 + 지우기 */
/** 이름은 내 화면에만 바뀌고, 비우면 원래 이름으로 (onRename('')). onDelete는 과목 주인만 */
function EditRow({ node, onDelete, onRename }: { node: TreeNode; onDelete?: () => void; onRename: (label: string) => void }) {
  const [value, setValue] = useState(node.label);
  const commit = () => { const v = value.trim(); if (v !== node.label) onRename(v); else setValue(node.label); };
  return (
    <>
      <input className="toc-edit" value={value} aria-label={`${node.label} 이름`} onChange={(e) => setValue(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setValue(node.label); }} />
      {onDelete && <button className="toc-del" onClick={onDelete} aria-label={`${node.label} 지우기`} title="지우기"><Trash2 size={14} aria-hidden /></button>}
    </>
  );
}

const count = (n: TreeNode): number => n.children.reduce((s, c) => s + 1 + count(c), 0);

type Props = {
  tree: TreeNode[];
  mastery: Map<Id, MasteryStat>;
  selectedId: Id | null;
  openIds: Set<Id>; // 선택한 노드와 그 조상. 선택이 바뀔 때 조상을 한 번 펼친다
  /** 2열에서 지금 화면 위쪽에 걸린 개념 박스의 단원. 목차 왼쪽 막대로 보여 준다 */
  viewingId?: Id | null;
  onSelect: (id: Id | null) => void;
  workbookScope?: Id[];
  onWorkbookScope?: (ids: Id[]) => void;
  /** 맨 위 과목명. 누르면 개념 맨 위로 */
  title: string;
  subjectId: Id;
  footer?: ReactNode;
  /** 맨 위 줄 양끝 (폰: 왼쪽 ⌂ · 오른쪽 ⚙) */
  lead?: ReactNode;
  trail?: ReactNode;
  /** 맨 위 줄은 그대로 두고 그 아래를 덮는 판 (폰: ⚙ 설정) */
  cover?: ReactNode;
  /** 클로즈북 풀이·컨닝 중엔 목차 순간이동을 잠근다 */
  locked?: boolean;
};

/** 루트에서 id까지 거치는 노드 id들 (자신 포함). 없으면 빈 배열 */
function pathTo(nodes: TreeNode[], id: Id): Id[] {
  for (const n of nodes) {
    if (n.id === id) return [n.id];
    const sub = pathTo(n.children, id);
    if (sub.length) return [n.id, ...sub];
  }
  return [];
}

export function Toc({ tree, selectedId, openIds, viewingId, onSelect, workbookScope, onWorkbookScope, title, subjectId, footer, lead, trail, cover, locked = false }: Props) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const { canEdit, mine } = useSubjectView();
  const [editing, setEditing] = useState(false);
  const [draftScope, setDraftScope] = useState<Id[] | null>(null);
  const picking = draftScope !== null;
  const [deleting, setDeleting] = useState<TreeNode | null>(null);
  const [busy, setBusy] = useState(false);
  // 순서 옮기기: 끄는 동안(또는 저장이 끝날 때까지) 그 부모의 형제 순서를 화면에서 먼저 바꿔 보여 준다
  const [order, setOrder] = useState<{ parentId: Id | null; ids: Id[]; dragId: Id | null } | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const orderRef = useRef(order);
  useEffect(() => { orderRef.current = order; }, [order]);

  async function rename(node: TreeNode, label: string) {
    // 누구 과목이든 내 화면 이름만 (비우면 원래 이름으로)
    try { await (label ? mine?.save({ nodeId: node.id }, label) : mine?.revert({ nodeId: node.id })); }
    catch { toast('이름을 바꾸지 못했어요.', 'error'); }
  }
  async function saveOrder(parentId: Id | null, ids: Id[], focusId?: Id) {
    setOrder({ parentId, ids, dragId: null });
    try { await port.reorderNodes(subjectId, parentId, ids); await refresh(subjectId); }
    catch { toast('순서를 저장하지 못했어요.', 'error'); }
    finally {
      setOrder(null);
      // 키보드로 옮겼으면 옮긴 줄의 ⠿에 그대로 머문다
      if (focusId) requestAnimationFrame(() => navRef.current?.querySelector<HTMLElement>(`[data-grip="${focusId}"]`)?.focus());
    }
  }
  const sortedKids = (parentId: Id | null, kids: TreeNode[]) =>
    order && order.parentId === parentId ? order.ids.map((id) => kids.find((k) => k.id === id)).filter((k): k is TreeNode => !!k) : kids;
  // ⠿를 누른 채 위아래로 끌면 같은 부모 안에서 자리가 바뀌고, 놓으면 저장 (홈의 과목 순서와 같은 손놀림)
  function onGripDown(e: ReactPointerEvent, parentId: Id | null, kids: TreeNode[], id: Id) {
    e.preventDefault();
    setOrder({ parentId, ids: kids.map((k) => k.id), dragId: id });
  }
  const dragging = order?.dragId ?? null;
  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      const cur = orderRef.current;
      if (!cur?.dragId) return;
      const rows = cur.ids.map((id) => navRef.current?.querySelector<HTMLElement>(`[data-row="${id}"]`));
      const others = cur.ids.filter((id) => id !== cur.dragId);
      // 놓을 자리 = 포인터보다 가운데가 위에 있는 (끄는 줄을 뺀) 형제 수
      const at = others.filter((id) => { const r = rows[cur.ids.indexOf(id)]?.getBoundingClientRect(); return r ? r.top + r.height / 2 < e.clientY : false; }).length;
      const next = [...others.slice(0, at), cur.dragId, ...others.slice(at)];
      if (next.join() !== cur.ids.join()) setOrder({ ...cur, ids: next });
    };
    const up = () => {
      const cur = orderRef.current;
      if (cur) void saveOrder(cur.parentId, cur.ids);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 끄는 동안 한 번만 건다(최신 순서는 ref로 읽는다)
  }, [dragging]);
  function onGripKey(e: ReactKeyboardEvent, parentId: Id | null, kids: TreeNode[], id: Id) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const ids = kids.map((k) => k.id);
    const i = ids.indexOf(id), j = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (j < 0 || j >= ids.length || order) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void saveOrder(parentId, ids, id);
  }

  async function remove(node: TreeNode) {
    setBusy(true);
    try {
      await port.deleteNode(node.id);
      await refresh(subjectId);
      if (selectedId === node.id) onSelect(null);
      toast(`${node.label}을 지웠어요.`);
      setDeleting(null);
    } catch { toast('지우지 못했어요.', 'error'); }
    finally { setBusy(false); }
  }
  const [closed, setClosed] = useState<Set<Id>>(new Set());
  const toggle = (id: Id) => setClosed((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  // 고른 단원의 위 장·절. 고른 항목 자신은 빼서, 장을 골라도 저절로 펼치지 않는다
  const isAncestor = (id: Id) => id !== selectedId && openIds.has(id);
  // 선택이 바뀌는 순간에만 위 장·절을 한 번 펼친다. 늘 펼쳐 두면 화살표로 접을 수 없다
  const [prevSelected, setPrevSelected] = useState(selectedId);
  if (prevSelected !== selectedId) {
    setPrevSelected(selectedId);
    setClosed((prev) => new Set([...prev].filter((id) => !isAncestor(id))));
  }

  const visibleTree = useMemo(() => {
    if (editing || workbookScope === undefined) return tree;
    const { checked, partial } = scopeChecks(tree, workbookScope);
    const prune = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((node) => {
      if (checked.has(node.id)) return [node];
      if (partial.has(node.id)) return [{ ...node, children: prune(node.children) }];
      return [];
    });
    return prune(tree);
  }, [editing, tree, workbookScope]);
  const viewingPath = new Set(viewingId ? pathTo(visibleTree, viewingId) : []);
  // 표시는 하나만: 2열에서 지금 읽는 단원이 있으면 그 줄, 없으면(문제집 탭 등) 고른 줄
  const marked = viewingId ?? selectedId;

  // 읽는 단원이 바뀌면 1열도 그 줄이 보이게 따라 내려간다 (아래 고정된 파일 진행 칸에 가리지 않게)
  useEffect(() => {
    if (!viewingId || editing || picking) return;
    const nav = navRef.current;
    const sc = nav?.querySelector<HTMLElement>('.toc-body');
    const row = nav?.querySelector<HTMLElement>('.toc-row.on');
    if (!sc || !row || sc.scrollHeight <= sc.clientHeight) return;
    const box = sc.getBoundingClientRect(), r = row.getBoundingClientRect();
    const foot = nav?.querySelector<HTMLElement>('.toc-footer')?.offsetHeight ?? 0;
    const pad = 24;
    if (r.top < box.top + pad) sc.scrollTop -= box.top + pad - r.top;
    else if (r.bottom > box.bottom - foot - pad) sc.scrollTop += r.bottom - (box.bottom - foot - pad);
  }, [viewingId, editing, picking, closed, visibleTree]);

  const render = (node: TreeNode, depth: number, parentId: Id | null, siblings: TreeNode[]): ReactNode => {
    const hasKids = node.children.length > 0;
    const open = hasKids && !closed.has(node.id);
    // 접혀서 고른 단원이 안 보이면 장 이름 옆 점으로 알린다
    const hidesSelected = !viewingId && hasKids && !open && isAncestor(node.id);
    // 보는 단원이 접힌 장·절 안에 있으면 보이는 가장 가까운 위 줄에 막대를 옮긴다
    const viewing = !editing && !!viewingId && (node.id === viewingId || (hasKids && !open && viewingPath.has(node.id)));
    const on = viewingId ? viewing : selectedId === node.id;
    return (
      <li key={node.id} role="treeitem" aria-expanded={hasKids ? open : undefined} aria-selected={selectedId === node.id}>
        <div data-row={node.id} className={`toc-row ${node.kind} ${on ? 'on' : ''} ${dragging === node.id ? 'dragging' : ''}`} style={{ paddingLeft: 6 + depth * 14 }}>
          {hasKids ? (
            <button className={`toc-caret ${open ? 'open' : ''}`} aria-label={open ? '접기' : '펼치기'} tabIndex={-1} onClick={() => toggle(node.id)}><ChevronRight size={14} aria-hidden /></button>
          ) : <span className="toc-caret" />}
          {editing && canEdit && siblings.length > 1 && (
            <button className="toc-grip" data-grip={node.id} aria-label={`${node.label} 순서 옮기기 (위·아래 화살표)`} title="끌어서 순서 옮기기"
              onPointerDown={(e) => onGripDown(e, parentId, siblings, node.id)} onKeyDown={(e) => onGripKey(e, parentId, siblings, node.id)}>⠿</button>
          )}
          {editing ? <EditRow key={node.label} node={node} onRename={(v) => void rename(node, v)} onDelete={canEdit ? () => setDeleting(node) : undefined} /> : (
            <>
              <button className="toc-label" disabled={locked} title={locked ? '클로즈북 풀이 중에는 목차를 이동할 수 없어요' : undefined}
                onClick={() => onSelect(node.id)} aria-current={viewing ? 'location' : undefined}>{<NodeLabel label={node.label} />}{hidesSelected && <span aria-label="안에 고른 단원이 있음"> •</span>}</button>
            </>
          )}
        </div>
        {open && <ul role="group">{sortedKids(node.id, node.children).map((c, _i, all) => render(c, depth + 1, node.id, all))}</ul>}
      </li>
    );
  };

  return (
    <nav ref={navRef} className={`toc ${dragging ? 'sorting' : ''} ${locked ? 'locked' : ''}`} aria-label="목차">
      <div className="toc-top">
        {lead}
        <button className={`toc-all ${marked === null ? 'on' : ''}`} disabled={locked || picking}
          onClick={() => onSelect(null)} title={locked ? '클로즈북 풀이 중에는 목차를 이동할 수 없어요' : '맨 위로'}>{title}</button>
        {!cover && !picking && (canEdit || mine) && tree.length > 0 && (editing
          ? <Button size="small" variant="primary" onClick={() => setEditing(false)}>완료</Button>
          : <button className="toc-edit-btn" onClick={() => setEditing(true)} aria-label="목차 고치기" title={canEdit ? '목차 고치기: 이름 바꾸기·순서 옮기기·지우기' : '목차 이름 고치기'}><Pencil size={14} aria-hidden /></button>)}
        {trail}
      </div>
      {!cover && !editing && !locked && onWorkbookScope && tree.length > 0 && <div className="toc-range">
        <Button className="toc-range-toggle" size="small" variant="primary"
          title={picking ? '고른 장 · 절 · 단원만 개념 · 문제집에 보여요' : '개념 · 문제집에서 공부할 장 · 절 · 단원을 골라요'} onClick={() => {
          if (draftScope === null) {
            setDraftScope(workbookScope ?? tree.map(({ id }) => id));
            return;
          }
          onWorkbookScope(draftScope);
          setDraftScope(null);
        }}>
          {/* '범위 수정'은 무엇을 고치는지 몰라서 (2026-12-13): 고르기 → 이 범위로 보기 */}
          <ListChecks size={16} aria-hidden /> {picking ? '이 범위로 보기' : '공부 범위 고르기'}
        </Button>
        {/* 모두 선택 · 모두 해제는 공부 범위 버튼 오른쪽 — 목차를 내려도 늘 보인다 (사용자 2026-12-13) */}
        {draftScope !== null && <TreeCheckBulk tree={tree} value={draftScope} onChange={setDraftScope} />}
      </div>}
      {cover ?? <div className="toc-body">
        {locked && <p className="toc-hint muted">클로즈북 풀이 중에는 목차 이동이 잠겨요.</p>}
        {editing && <p className="toc-hint muted">{canEdit ? '이름은 내 화면에만 바뀌고, 비우면 원래 이름으로. ⠿ 순서와 🗑 지우기는 모두에게 바뀌어요.' : '이름을 고치면 내 화면에만 바뀌어요. 비우면 원래 이름으로.'}</p>}
        {draftScope !== null && !locked && onWorkbookScope
          ? <TreeCheck tree={tree} value={draftScope} label="공부 범위" onChange={setDraftScope} bulk={false} />
          : visibleTree.length
            ? <ul role="tree" className="toc-tree">{sortedKids(null, visibleTree).map((n, _i, all) => render(n, 0, null, all))}</ul>
            : <p className="toc-empty muted">{tree.length ? '선택한 범위가 없어요.' : '아직 목차가 없어요.'}</p>}
        {!picking && footer && <div className="toc-footer">{footer}</div>}
      </div>}
      <Modal open={!!deleting} title="목차에서 지울까요?" onClose={() => !busy && setDeleting(null)}
        actions={<>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>취소</Button>
          <Button variant="danger" disabled={busy} onClick={() => deleting && void remove(deleting)}>{busy ? '지우는 중…' : '지우기'}</Button>
        </>}>
        <p><strong>{deleting?.label}</strong>{deleting && count(deleting) > 0 ? ` 아래 ${count(deleting)}개 항목까지` : ''} 설명·개념·포스트잇이 함께 지워져요. 풀이 기록이 있는 문제는 기록을 남기고 숨겨요.</p>
      </Modal>
    </nav>
  );
}
