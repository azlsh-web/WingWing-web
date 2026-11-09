/** 1열 목차. 학습 모드는 숙련도 링만, 자료 준비 모드는 단원별 문제 수와 맨 아래 "원본 자료 추가". */
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Lens } from '../../app/contracts';
import type { Id, MasteryStat, TreeNode } from '../../types/schema';
import { MasteryRing } from '../../ui';

type Props = {
  tree: TreeNode[];
  lens: Lens;
  mastery: Map<Id, MasteryStat>;
  quizCount: Map<Id, number>;
  selectedId: Id | null;
  openIds: Set<Id>; // 선택한 노드의 조상은 늘 펼친다
  onSelect: (id: Id | null) => void;
  footer?: ReactNode;
};

export function Toc({ tree, lens, mastery, quizCount, selectedId, openIds, onSelect, footer }: Props) {
  const [closed, setClosed] = useState<Set<Id>>(new Set());
  const toggle = (id: Id) => setClosed((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const render = (node: TreeNode, depth: number): ReactNode => {
    const hasKids = node.children.length > 0;
    const open = hasKids && (!closed.has(node.id) || openIds.has(node.id));
    const count = quizCount.get(node.id) ?? 0;
    return (
      <li key={node.id} role="treeitem" aria-expanded={hasKids ? open : undefined} aria-selected={selectedId === node.id}>
        <div className={`toc-row ${node.kind} ${selectedId === node.id ? 'on' : ''}`} style={{ paddingLeft: 6 + depth * 14 }}>
          {hasKids ? (
            <button className={`toc-caret ${open ? 'open' : ''}`} aria-label={open ? '접기' : '펼치기'} tabIndex={-1} onClick={() => toggle(node.id)}><ChevronRight size={14} aria-hidden /></button>
          ) : <span className="toc-caret" />}
          <button className="toc-label" onClick={() => onSelect(node.id)}>{node.label}</button>
          {lens === 'study' ? <MasteryRing stat={mastery.get(node.id)} /> : node.kind === 'unit' && (
            <span className={`toc-count ${count ? '' : 'zero'}`} title={count ? `문제 ${count}개` : '문제 없음'}>{count || '문제 0'}</span>
          )}
        </div>
        {open && <ul role="group">{node.children.map((c) => render(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <nav className="toc" aria-label="목차">
      <button className={`toc-all ${selectedId === null ? 'on' : ''}`} onClick={() => onSelect(null)}>전체 범위</button>
      {tree.length ? <ul role="tree" className="toc-tree">{tree.map((n) => render(n, 0))}</ul> : <p className="toc-empty muted">아직 목차가 없어요.</p>}
      {lens === 'study' && tree.length > 0 && <p className="toc-legend muted"><MasteryRing stat={{ nodeId: '', correct: 1, wrong: 0, unsolved: 0, status: 'done' }} />모두 정답 <MasteryRing stat={{ nodeId: '', correct: 1, wrong: 0, unsolved: 1, status: 'neutral' }} />일부 <MasteryRing stat={{ nodeId: '', correct: 0, wrong: 0, unsolved: 1, status: 'neutral' }} />안 풂</p>}
      {footer && <div className="toc-footer">{footer}</div>}
    </nav>
  );
}
