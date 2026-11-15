/** 1열 목차: 숙련도 링만 깔끔하게. 과목명 옆 ✏️로 목차 고치기(이름 바꾸기·지우기) */
import { useState, type ReactNode } from 'react';
import { ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { Id, MasteryStat, TreeNode } from '../../../types/schema';
import { Button, MasteryRing, Modal, useToast } from '../../../ui';
import { useSubjectView } from './view';

/** 목차 고치기에서 노드 하나: 이름 칸 + 지우기 */
function EditRow({ node, onDelete, onRename }: { node: TreeNode; onDelete: () => void; onRename: (label: string) => void }) {
  const [value, setValue] = useState(node.label);
  const commit = () => { const v = value.trim(); if (v && v !== node.label) onRename(v); else setValue(node.label); };
  return (
    <>
      <input className="toc-edit" value={value} aria-label={`${node.label} 이름`} onChange={(e) => setValue(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setValue(node.label); }} />
      <button className="toc-del" onClick={onDelete} aria-label={`${node.label} 지우기`} title="지우기"><Trash2 size={14} aria-hidden /></button>
    </>
  );
}

const count = (n: TreeNode): number => n.children.reduce((s, c) => s + 1 + count(c), 0);

type Props = {
  tree: TreeNode[];
  mastery: Map<Id, MasteryStat>;
  selectedId: Id | null;
  openIds: Set<Id>; // 선택한 노드와 그 조상. 선택이 바뀔 때 조상을 한 번 펼친다
  onSelect: (id: Id | null) => void;
  /** 맨 위 과목명. 누르면 전체 범위 */
  title: string;
  subjectId: Id;
  footer?: ReactNode;
};

export function Toc({ tree, mastery, selectedId, openIds, onSelect, title, subjectId, footer }: Props) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const { canEdit } = useSubjectView();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState<TreeNode | null>(null);
  const [busy, setBusy] = useState(false);

  async function rename(node: TreeNode, label: string) {
    try { await port.renameNode(node.id, label); await refresh(subjectId); }
    catch { toast('이름을 바꾸지 못했어요.', 'error'); }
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

  const render = (node: TreeNode, depth: number): ReactNode => {
    const hasKids = node.children.length > 0;
    const open = hasKids && !closed.has(node.id);
    // 접혀서 고른 단원이 안 보이면 장 이름 옆 점으로 알린다
    const hidesSelected = hasKids && !open && isAncestor(node.id);
    return (
      <li key={node.id} role="treeitem" aria-expanded={hasKids ? open : undefined} aria-selected={selectedId === node.id}>
        <div className={`toc-row ${node.kind} ${selectedId === node.id ? 'on' : ''}`} style={{ paddingLeft: 6 + depth * 14 }}>
          {hasKids ? (
            <button className={`toc-caret ${open ? 'open' : ''}`} aria-label={open ? '접기' : '펼치기'} tabIndex={-1} onClick={() => toggle(node.id)}><ChevronRight size={14} aria-hidden /></button>
          ) : <span className="toc-caret" />}
          {editing ? <EditRow key={node.label} node={node} onRename={(v) => void rename(node, v)} onDelete={() => setDeleting(node)} /> : (
            <>
              <button className="toc-label" onClick={() => onSelect(node.id)}>{node.label}{hidesSelected && <span aria-label="안에 고른 단원이 있음"> •</span>}</button>
              <MasteryRing stat={mastery.get(node.id)} />
            </>
          )}
        </div>
        {open && <ul role="group">{node.children.map((c) => render(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <nav className="toc" aria-label="목차">
      <div className="toc-top">
        <button className={`toc-all ${selectedId === null ? 'on' : ''}`} onClick={() => onSelect(null)} title="과목 전체 보기">{title}</button>
        {canEdit && tree.length > 0 && (editing
          ? <Button size="small" variant="primary" onClick={() => setEditing(false)}>완료</Button>
          : <button className="toc-edit-btn" onClick={() => setEditing(true)} aria-label="목차 고치기" title="목차 고치기: 이름 바꾸기·지우기"><Pencil size={14} aria-hidden /></button>)}
      </div>
      {editing && <p className="toc-hint muted">이름을 바로 고치고, 🗑로 지워요.</p>}
      {tree.length ? <ul role="tree" className="toc-tree">{tree.map((n) => render(n, 0))}</ul> : <p className="toc-empty muted">아직 목차가 없어요.</p>}
      {footer && <div className="toc-footer">{footer}</div>}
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
