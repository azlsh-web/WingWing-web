/** 1열 목차: 숙련도 링만 깔끔하게. 맨 아래에 AI 입구 버튼(footer). */
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Id, MasteryStat, TreeNode } from '../../types/schema';
import { MasteryRing } from '../../ui';

type Props = {
  tree: TreeNode[];
  mastery: Map<Id, MasteryStat>;
  /** 가장 최근 AI 반영으로 생기거나 바뀐 단원 */
  fresh?: Set<Id>;
  selectedId: Id | null;
  openIds: Set<Id>; // 선택한 노드의 조상은 늘 펼친다
  onSelect: (id: Id | null) => void;
  /** 맨 위 과목명. 누르면 전체 범위 */
  title: string;
  footer?: ReactNode;
};

export function Toc({ tree, mastery, fresh, selectedId, openIds, onSelect, title, footer }: Props) {
  const [closed, setClosed] = useState<Set<Id>>(new Set());
  const toggle = (id: Id) => setClosed((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const render = (node: TreeNode, depth: number): ReactNode => {
    const hasKids = node.children.length > 0;
    const open = hasKids && (!closed.has(node.id) || openIds.has(node.id));
    return (
      <li key={node.id} role="treeitem" aria-expanded={hasKids ? open : undefined} aria-selected={selectedId === node.id}>
        <div className={`toc-row ${node.kind} ${selectedId === node.id ? 'on' : ''}`} style={{ paddingLeft: 6 + depth * 14 }}>
          {hasKids ? (
            <button className={`toc-caret ${open ? 'open' : ''}`} aria-label={open ? '접기' : '펼치기'} tabIndex={-1} onClick={() => toggle(node.id)}><ChevronRight size={14} aria-hidden /></button>
          ) : <span className="toc-caret" />}
          <button className="toc-label" onClick={() => onSelect(node.id)}>{node.label}{fresh?.has(node.id) && <span className="toc-fresh" title="방금 AI로 생기거나 바뀐 단원"> ✨</span>}</button>
          <MasteryRing stat={mastery.get(node.id)} />
        </div>
        {open && <ul role="group">{node.children.map((c) => render(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <nav className="toc" aria-label="목차">
      <button className={`toc-all ${selectedId === null ? 'on' : ''}`} onClick={() => onSelect(null)} title="과목 전체 보기">{title}</button>
      {tree.length ? <ul role="tree" className="toc-tree">{tree.map((n) => render(n, 0))}</ul> : <p className="toc-empty muted">아직 목차가 없어요.</p>}
      {tree.length > 0 && <p className="toc-legend muted"><MasteryRing stat={{ nodeId: '', correct: 1, wrong: 0, unsolved: 0, status: 'done' }} />모두 정답 <MasteryRing stat={{ nodeId: '', correct: 1, wrong: 0, unsolved: 1, status: 'neutral' }} />일부 <MasteryRing stat={{ nodeId: '', correct: 0, wrong: 0, unsolved: 1, status: 'neutral' }} />안 풂</p>}
      {footer && <div className="toc-footer">{footer}</div>}
    </nav>
  );
}
