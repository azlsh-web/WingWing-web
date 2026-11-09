/**
 * 학습 뷰: 1열 목차(TocPanel) + 2열 학습(LearnColumn).
 * [L0 임시 구현] ajou-bio-demo의 TableOfContents를 옮긴 최소 버전. C3가 완성한다. props 계약은 src/app/contracts.ts.
 */
import { useMemo, useState } from 'react';
import type { LearnColumnProps, TocPanelProps } from '../../app/contracts';
import { buildTree, computeMastery, findNode, unitsInScope } from '../../core';
import { useAssetUrls, useSubjectSnapshot } from '../../data/DataProvider';
import type { Id, MasteryStat, PromptInput, TreeNode } from '../../types/schema';
import { MasteryBadge, Markdown } from '../../ui';
import { AIRoundTrip } from '../ai-roundtrip';
import './learn.css';

/** PDF 하나를 고른다. 페이지 수는 통합(L1) 때 D3의 loadPdf로 채운다 */
function pickMaterial(subjectId: Id): () => Promise<PromptInput | null> {
  return () =>
    new Promise((resolve) => {
      const el = document.createElement('input');
      el.type = 'file';
      el.accept = 'application/pdf';
      el.onchange = () => {
        const file = el.files?.[0];
        resolve(file ? { subjectId, action: 'UPSERT_SKELETON', material: { name: file.name, pageCount: 0 } } : null);
      };
      el.oncancel = () => resolve(null);
      el.click();
    });
}

function containsSelected(node: TreeNode, selected: Id | null): boolean {
  return node.children.some((c) => c.id === selected || containsSelected(c, selected));
}

function TocNode({ node, selected, onSelect, openIds, onToggle, mastery }: {
  node: TreeNode;
  selected: Id | null;
  onSelect: (id: Id) => void;
  openIds: Set<Id>;
  onToggle: (id: Id) => void;
  mastery: Map<Id, MasteryStat>;
}) {
  const hasChildren = node.children.length > 0;
  const open = openIds.has(node.id);
  return (
    <li className={selected === node.id ? 'selected-range' : undefined}>
      <div className={`toc-row kind-${node.kind}`}>
        <button className="toc-arrow" onClick={() => onToggle(node.id)} aria-label={open ? '접기' : '펼치기'} disabled={!hasChildren}>
          {hasChildren ? (open ? '▼' : '▶') : ''}
        </button>
        <button className="toc-label" onClick={() => onSelect(node.id)} aria-current={selected === node.id}>
          {node.label}
          {!open && containsSelected(node, selected) && ' •'}
        </button>
        <MasteryBadge stat={mastery.get(node.id)} />
      </div>
      {hasChildren && open && (
        <ol>
          {node.children.map((c) => (
            <TocNode key={c.id} node={c} selected={selected} onSelect={onSelect} openIds={openIds} onToggle={onToggle} mastery={mastery} />
          ))}
        </ol>
      )}
    </li>
  );
}

export function TocPanel({ subjectId, selectedNodeId, onSelectNode }: TocPanelProps) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  const tree = useMemo(() => buildTree(snap?.nodes ?? []), [snap]);
  const mastery = useMemo(() => computeMastery(tree, snap?.quizzes ?? [], snap?.attempts ?? []), [tree, snap]);
  const [openIds, setOpenIds] = useState<Set<Id>>(() => new Set());

  const toggle = (id: Id) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <nav className="toc-panel" aria-label="목차">
      {tree.length > 0 && (
        <div className="toc-actions">
          <AIRoundTrip input={{ subjectId, action: 'UPSERT_SKELETON' }} prepare={pickMaterial(subjectId)} label="+ 새 강의노트 추가" />
        </div>
      )}
      <ol className={selectedNodeId === null ? 'toc-root selected-range' : 'toc-root'}>
        {tree.map((n) => (
          <TocNode key={n.id} node={n} selected={selectedNodeId} onSelect={onSelectNode} openIds={openIds} onToggle={toggle} mastery={mastery} />
        ))}
      </ol>
    </nav>
  );
}

export function LearnColumn({ subjectId, selectedNodeId }: LearnColumnProps) {
  const { data: snap, isLoading } = useSubjectSnapshot(subjectId);
  const urls = useAssetUrls(subjectId);
  const tree = useMemo(() => buildTree(snap?.nodes ?? []), [snap]);
  if (isLoading || !snap) return <p>불러오는 중…</p>;

  if (tree.length === 0) {
    return (
      <div className="learn-empty">
        <AIRoundTrip
          input={{ subjectId, action: 'UPSERT_SKELETON' }}
          prepare={pickMaterial(subjectId)}
          label="📄 첫 강의노트/교재로 뼈대 만들기"
          variant="primary"
        />
      </div>
    );
  }

  const scope = selectedNodeId ? [selectedNodeId] : null;
  const units = unitsInScope(tree, scope);
  const title = selectedNodeId ? findNode(tree, selectedNodeId)?.label : snap.subject.name;
  const content = (unitId: Id, kind: 'bridge' | 'concept') => {
    const block = snap.blocks.find((b) => b.nodeId === unitId && b.kind === kind);
    return block ? snap.revisions[block.id] : undefined;
  };

  return (
    <article className="learn-column">
      <h2>{title}</h2>
      {units.map((u) => {
        const bridge = content(u.id, 'bridge');
        const concept = content(u.id, 'concept');
        return (
          <section key={u.id} className="learn-unit" aria-label={u.label}>
            {bridge && (
              <div className="learn-bridge">
                <Markdown markdown={bridge.markdown} resolveAsset={(k) => urls.get(k)} />
              </div>
            )}
            <div className="learn-concept">
              <h3>{u.label}</h3>
              {concept ? <Markdown markdown={concept.markdown} resolveAsset={(k) => urls.get(k)} /> : <p className="muted">아직 내용이 없습니다.</p>}
            </div>
          </section>
        );
      })}
    </article>
  );
}
