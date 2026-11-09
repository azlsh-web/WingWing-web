/** 학습 뷰: 목차 범위를 고르고 브릿지와 개념을 읽는다. */
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { LearnColumnProps, TocPanelProps } from '../../app/contracts';
import { buildTree, computeMastery, findNode, unitsInScope } from '../../core';
import { useAssetUrls, useSubjectSnapshot } from '../../data/DataProvider';
import type { BlockRevision, Id, MasteryStat, PromptInput, SubjectSnapshot, TreeNode } from '../../types/schema';
import { MasteryBadge, Markdown } from '../../ui';
import { AIRoundTrip } from '../ai-roundtrip';
import './learn.css';

/** 원본은 AI에 직접 첨부한다. PDF 페이지 수 연결은 L1의 D3 통합에서 맡는다. */
function pickMaterial(subjectId: Id): () => Promise<PromptInput | null> {
  return () => new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf';
    input.onchange = () => {
      const file = input.files?.[0];
      resolve(file ? { subjectId, action: 'UPSERT_SKELETON', material: { name: file.name, pageCount: 0 } } : null);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

function containsSelected(node: TreeNode, selected: Id | null): boolean {
  return node.children.some((child) => child.id === selected || containsSelected(child, selected));
}

type TocNodeProps = {
  node: TreeNode;
  selected: Id | null;
  inRange: boolean;
  onSelect: (id: Id) => void;
  collapsed: Set<Id>;
  onToggle: (id: Id) => void;
  mastery: Map<Id, MasteryStat>;
  register: (id: Id, button: HTMLButtonElement | null) => void;
  onNavigate: (event: KeyboardEvent<HTMLButtonElement>, node: TreeNode) => void;
};

function TocNode(props: TocNodeProps) {
  const { node, selected, onSelect, collapsed, onToggle, mastery, register, onNavigate } = props;
  const hasChildren = node.children.length > 0;
  const open = !collapsed.has(node.id);
  const inRange = props.inRange || selected === node.id;
  const hiddenSelection = !open && containsSelected(node, selected);
  return (
    <li>
      <div className={`toc-row kind-${node.kind}${inRange ? ' toc-in-range' : ''}${selected === node.id ? ' toc-selected' : ''}`}>
        {hasChildren ? (
          <button type="button" className="toc-arrow" onClick={() => onToggle(node.id)}
            aria-label={`${node.label} ${open ? '접기' : '펼치기'}`} aria-expanded={open}>
            <span aria-hidden="true">{open ? '⌄' : '›'}</span>
          </button>
        ) : <span className="toc-arrow" aria-hidden="true" />}
        <button type="button" className="toc-label" ref={(button) => register(node.id, button)}
          onKeyDown={(event) => onNavigate(event, node)} onClick={() => onSelect(node.id)}
          aria-current={selected === node.id ? 'true' : undefined}>
          {node.label}
          {hiddenSelection && <span className="toc-hidden-selection" aria-label="하위 항목 선택됨"> •</span>}
        </button>
        <MasteryBadge stat={mastery.get(node.id)} />
      </div>
      {hasChildren && open && (
        <ol>{node.children.map((child) => <TocNode key={child.id} {...props} node={child} inRange={inRange} />)}</ol>
      )}
    </li>
  );
}

export function TocPanel({ subjectId, selectedNodeId, onSelectNode }: TocPanelProps) {
  const { data: snap, isLoading, isError, refetch } = useSubjectSnapshot(subjectId);
  const tree = useMemo(() => buildTree(snap?.nodes ?? []), [snap]);
  const mastery = useMemo(() => computeMastery(tree, snap?.quizzes ?? [], snap?.attempts ?? []), [tree, snap]);
  const [collapsed, setCollapsed] = useState<Set<Id>>(() => new Set());
  const buttons = useRef(new Map<Id, HTMLButtonElement>());
  const visible: TreeNode[] = [];
  const visit = (nodes: TreeNode[]) => nodes.forEach((node) => {
    visible.push(node);
    if (!collapsed.has(node.id)) visit(node.children);
  });
  visit(tree);
  const toggle = (id: Id) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const navigate = (event: KeyboardEvent<HTMLButtonElement>, node: TreeNode) => {
    const index = visible.findIndex((item) => item.id === node.id);
    let target: Id | undefined;
    switch (event.key) {
      case 'ArrowDown': target = visible[index + 1]?.id; break;
      case 'ArrowUp': target = visible[index - 1]?.id; break;
      case 'Home': target = visible[0]?.id; break;
      case 'End': target = visible.at(-1)?.id; break;
      case 'ArrowRight':
        if (node.children.length && collapsed.has(node.id)) toggle(node.id);
        else target = node.children[0]?.id;
        break;
      case 'ArrowLeft':
        if (node.children.length && !collapsed.has(node.id)) toggle(node.id);
        else target = node.parentId ?? undefined;
        break;
      default: return;
    }
    event.preventDefault();
    if (target) buttons.current.get(target)?.focus();
  };

  return (
    <nav className="toc-panel" aria-label="학습 목차">
      {isLoading ? <p role="status">목차를 불러오는 중…</p> : isError ? (
        <div role="alert"><p>목차를 불러오지 못했습니다.</p><button type="button" onClick={() => void refetch()}>다시 시도</button></div>
      ) : tree.length > 0 && <>
        <div className="toc-actions">
          <AIRoundTrip input={{ subjectId, action: 'UPSERT_SKELETON' }} prepare={pickMaterial(subjectId)} label="+ 새 강의노트 추가" />
        </div>
        <div className="toc-heading"><h2>목차</h2><span>{unitsInScope(tree).length}개 학습 단원</span></div>
        <button type="button" className="toc-all" onClick={() => onSelectNode(null)} aria-current={selectedNodeId === null ? 'true' : undefined}>과목 전체 보기</button>
        <p className="toc-help">↑↓ 이동 · ←→ 접기/펼치기 · Enter 범위 선택</p>
        <ol className="toc-root">
          {tree.map((node) => <TocNode key={node.id} node={node} selected={selectedNodeId} inRange={selectedNodeId === null}
            onSelect={onSelectNode} collapsed={collapsed} onToggle={toggle} mastery={mastery} onNavigate={navigate}
            register={(id, button) => { if (button) buttons.current.set(id, button); else buttons.current.delete(id); }} />)}
        </ol>
      </>}
    </nav>
  );
}

function ReadingContent({ revision, snap, urls }: { revision: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string> }) {
  return <>
    {revision.mediaKeys.length > 0 && <div className="learn-figures">
      {[...new Set(revision.mediaKeys)].map((key) => {
        const asset = snap.assets.find((item) => item.key === key);
        const url = urls.get(key);
        const caption = asset?.caption ?? key;
        return <figure key={key}>
          {url ? <img src={url} alt={caption} loading="lazy" /> : <p className="learn-muted" role="status">{asset ? '그림을 불러오는 중' : '그림 없음'}: {caption}</p>}
          {asset?.caption && <figcaption>{asset.caption}</figcaption>}
        </figure>;
      })}
    </div>}
    {/* 위에서 이미 보여 준 그림은 본문에서 다시 그리지 않는다 */}
    <Markdown
      markdown={revision.markdown.replace(/!\[[^\]]*\]\(fig:([\w-]+)\)\n?/g, (m, key: string) => (revision.mediaKeys.includes(key) ? '' : m))}
      resolveAsset={(key) => urls.get(key)}
    />
  </>;
}

export function LearnColumn({ subjectId, selectedNodeId }: LearnColumnProps) {
  const { data: snap, isLoading, isError, refetch } = useSubjectSnapshot(subjectId);
  const urls = useAssetUrls(subjectId);
  const tree = useMemo(() => buildTree(snap?.nodes ?? []), [snap]);
  if (isError) return <div className="learn-message" role="alert"><p>학습 내용을 불러오지 못했습니다.</p><button type="button" onClick={() => void refetch()}>다시 시도</button></div>;
  if (isLoading || !snap) return <p role="status">학습 내용을 불러오는 중…</p>;
  if (tree.length === 0) return <div className="learn-empty">
    <AIRoundTrip input={{ subjectId, action: 'UPSERT_SKELETON' }} prepare={pickMaterial(subjectId)} label="📄 첫 강의노트/교재로 뼈대 만들기" variant="primary" />
  </div>;

  const units = unitsInScope(tree, selectedNodeId ? [selectedNodeId] : null);
  const title = selectedNodeId ? findNode(tree, selectedNodeId)?.label : snap.subject.name;
  const content = (unitId: Id, kind: 'bridge' | 'concept') => {
    const block = snap.blocks.find((item) => item.nodeId === unitId && item.kind === kind);
    return block ? snap.revisions[block.id] : undefined;
  };
  return <article className="learn-column" aria-label="학습 내용">
    <header className="learn-heading"><p className="learn-muted">{selectedNodeId ? '선택한 범위' : '과목 전체'} · {units.length}개 학습 단원</p><h2>{title ?? '선택한 단원을 찾을 수 없습니다'}</h2></header>
    {units.length === 0 && <p className="learn-message">이 범위에는 아직 학습 단원이 없습니다. 목차에서 다른 범위를 선택해 주세요.</p>}
    {units.map((unit) => {
      const bridge = content(unit.id, 'bridge');
      const concept = content(unit.id, 'concept');
      return <section key={unit.id} className="learn-unit" aria-label={unit.label}>
        <h3 className="learn-unit-title">{unit.label}</h3>
        {bridge && <div className="learn-bridge" aria-label={`${unit.label} 브릿지`}><ReadingContent revision={bridge} snap={snap} urls={urls} /></div>}
        <div className="learn-concept" aria-label={`${unit.label} 개념`}>
          {concept ? <ReadingContent revision={concept} snap={snap} urls={urls} /> : <p className="learn-muted">아직 개념 내용이 없습니다.</p>}
        </div>
      </section>;
    })}
  </article>;
}
