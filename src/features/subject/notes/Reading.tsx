/**
 * 2열 본문 — 단원마다 카드 하나. v2: 필기 항목(▸) → 그 아래 🐾 펫쌤 설명 → 출처 쪽, 🎧는 펫쌤 설명을 읽는다.
 * v1 옛 과목: 테두리 없는 브릿지 글 → 개념 Box(그림 먼저). 🎧는 브릿지와 숨긴 구어체를 읽는다.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { History, Pencil, Play } from 'lucide-react';
import type { BlockRevision, Id, MasteryStat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { isItemized, pageLabel, type Piece } from '../../../core';
import { useData } from '../../../data/DataProvider';
import { Markdown, MasteryRing } from '../../../ui';

import type { Unit } from './content';
import { UnitEdit, UnitHistory, UnitTitle } from './Edit';
import { MediaList, useAddImageToBlock } from '../images';
import { PenTool } from './PenTool';
import { useListen } from './Listen';
import { useSubjectView } from './view';

/** mediaKeys로 위에 먼저 보여 준 그림은 본문에서 한 번 더 그리지 않는다 */
function stripShown(markdown: string, keys: string[]) {
  if (!keys.length) return markdown;
  return markdown.replace(/!\[[^\]]*\]\(fig:([A-Za-z0-9_-]+)\)/g, (m, key: string) => (keys.includes(key) ? '' : m));
}


type Props = {
  snap: SubjectSnapshot;
  units: Unit[];
  title: string;
  mastery: Map<Id, MasteryStat>;
  urls: Map<string, string>; // 그림 key → 화면용 URL (빈 자리는 없음)
  activeUnitId: Id | null;
  focusUnitId: Id | null; // 들어올 때 이 단원으로 스크롤
  onActiveUnit: (id: Id) => void;
  /** 있으면 단원마다 오른쪽(3열 자리)에 이것을 나란히 그린다 — 포스트잇이 그 단원 옆에 줄을 맞춰 선다 */
  renderSide?: (node: TreeNode) => ReactNode;
  /** 🎧 듣기 버튼을 그릴 머리줄 자리 */
  listenHost: HTMLElement | null;
};

export function Reading({ snap, units, title, mastery, urls, activeUnitId, focusUnitId, onActiveUnit, renderSide, listenHost }: Props) {
  const root = useRef<HTMLDivElement>(null);
  // 🎧 듣기 조작은 머리줄(🪄 왼쪽)에 그린다
  const listen = useListen(root, units, listenHost);
  const { showNotes } = useSubjectView();

  // 화면 위쪽에 걸린 개념 Box를 "지금 보는 단원"으로 삼아 3열 포스트잇을 맞춘다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const id = top?.target.getAttribute('data-unit');
      if (id) onActiveUnit(id);
    }, { root: el.closest('.col-scroll'), rootMargin: '0px 0px -55% 0px' });
    el.querySelectorAll('[data-unit]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [units, onActiveUnit]);

  useEffect(() => {
    if (focusUnitId) root.current?.querySelector(`[data-unit="${focusUnitId}"]`)?.scrollIntoView({ block: 'start' });
  }, [focusUnitId]);


  const row = (key: string, main: ReactNode, side: ReactNode) => renderSide
    ? <div className="read-row" key={key}><div className="read-main">{main}</div><div className="read-side">{side}</div></div>
    : <Fragment key={key}>{main}</Fragment>;

  return (
    <div className={`read ${renderSide ? 'with-side' : ''} ${showNotes ? '' : 'notes-folded'} ${listen.playing ? 'listening' : ''}`} ref={root}>
      {/* 3열을 나란히 그릴 때는 한 줄 = [2열 내용 | 3열 자리] */}
      {row('head', (
        <header className="read-head">
          <h1>{title}</h1>
        </header>
      ), null)}
      {units.map((u) => (
        <UnitView key={u.node.id} unit={u} snap={snap} urls={urls} stat={mastery.get(u.node.id)} onListen={listen.startFrom}
          active={activeUnitId === u.node.id} onActive={() => onActiveUnit(u.node.id)}
          side={renderSide ? renderSide(u.node) ?? null : undefined} />
      ))}
      {renderSide && row('tail', <div className="read-tail" />, null)}
      <PenTool root={root} snap={snap} onPostit={onActiveUnit} />
      {listen.node}
    </div>
  );
}

/** 블록 하나(브릿지 또는 개념 Box)와 그 오른쪽 바깥 세로 도구 줄: ✏️ 고치기 · 🕘 버전 기록 (포스트잇은 3열에서) */
function BlockFrame({ node, rev, part, subjectId, urls, onActive, onListen, withTitle = true, open = false, children }: {
  node: TreeNode; rev?: BlockRevision; part: 'bridge' | 'concept' | 'item' | 'supplement'; subjectId: Id; urls: Map<string, string>;
  /** ✏️에서 단원 제목도 고칠지 (v2 항목은 첫 항목에서만) */
  withTitle?: boolean;
  onActive: () => void; children: ReactNode;
  /** 🎧 이 블록부터 듣기 (읽을 글이 있을 때만) */
  onListen?: () => void;
  /** 접힌 화면에서도 이 블록은 펼쳐 둔다 (🐾를 눌러 연 펫쌤 설명) */
  open?: boolean;
}) {
  const { canEdit } = useSubjectView();
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const done = () => setMode('view');
  const label = part === 'bridge' ? '설명' : part === 'supplement' ? '펫쌤 설명' : part === 'item' ? '항목' : '개념';
  // 펫쌤 설명은 글만 있는 블록이라 브릿지 편집칸(설명)으로 고친다
  const blocks = part === 'bridge' || part === 'supplement' ? { bridge: rev } : { concept: rev };
  if (rev && canEdit && mode === 'edit') return <UnitEdit node={node} {...blocks} withTitle={withTitle} subjectId={subjectId} assets={urls} onDone={done} />;
  if (rev && mode === 'history') return <UnitHistory node={node} {...blocks} subjectId={subjectId} assets={urls} onDone={done} />;
  return (
    <div className={`blk blk-${part} ${open ? 'open' : ''}`}>
      {children}
      {rev && (canEdit || onListen) && (
        <div className="unit-rail" aria-label={`${node.label} ${label} 도구`}>
          {canEdit && <button onClick={() => { onActive(); setMode('edit'); }} title={`${label} 고치기`} aria-label={`${node.label} ${label} 고치기`}><Pencil size={15} aria-hidden /></button>}
          {canEdit && <button onClick={() => { onActive(); setMode('history'); }} title={`${label} 버전 기록`} aria-label={`${node.label} ${label} 버전 기록`}><History size={15} aria-hidden /></button>}
          {onListen && <button onClick={() => { onActive(); onListen(); }} title="이 블록부터 듣기" aria-label={`${node.label} ${label}부터 듣기`}><Play size={15} aria-hidden /></button>}
        </div>
      )}
    </div>
  );
}

/** 단원 하나: 브릿지 → 개념 Box */
function UnitView({ unit, snap, urls, stat, active, onActive, side, onListen }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; active: boolean;
  onActive: () => void;
  /** 3열 자리에 그릴 것(포스트잇). 있으면 [브릿지 | 빈칸] / [개념 Box | 포스트잇] 두 줄로 놓아 개념 Box 옆에 맞춘다 */
  side?: ReactNode;
  /** 🎧 블록부터 듣기 */
  onListen?: ((blockId: Id) => void) | null;
}) {
  const { node, bridge, concept } = unit;
  const subjectId = snap.subject.id;
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const { showNotes } = useSubjectView();
  const bridgeEl = bridge && (
        <BlockFrame node={node} rev={bridge} part="bridge" subjectId={subjectId} urls={urls} onActive={onActive} open={bridgeOpen}
          onListen={onListen && bridge.markdown.trim() ? () => onListen(bridge.blockId) : undefined}>
          <div className="read-bridge" data-bridge={node.id}>
            {bridge.markdown.trim() ? <div data-mark-block={bridge.blockId}><Markdown markdown={stripShown(bridge.markdown, bridge.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div> : <p className="muted ed-empty">설명이 비어 있어요. 오른쪽 ✏️로 적을 수 있어요.</p>}
          </div>
        </BlockFrame>
  );
  const conceptEl = (
      <BlockFrame node={node} rev={concept} part="concept" subjectId={subjectId} urls={urls} onActive={onActive}
        onListen={onListen && concept && unit.speech?.markdown.trim() ? () => onListen(concept.blockId) : undefined}>
        <ConceptBox node={node} concept={concept} snap={snap} urls={urls} stat={stat} onActive={onActive} />
      </BlockFrame>
  );
  const notesEl = isItemized(unit.blocks) && (
    <ItemsBox unit={unit} snap={snap} urls={urls} stat={stat} onActive={onActive} onListen={onListen}
      bridgeToggle={bridge && !showNotes ? { open: bridgeOpen, toggle: () => setBridgeOpen(!bridgeOpen) } : undefined} />
  );
  if (side !== undefined) {
    return (
      <section className={`read-unit with-side ${active ? 'active' : ''}`}>
        {bridgeEl && <><div className="read-main">{bridgeEl}</div><div className="read-side" /></>}
        <div className="read-main">{notesEl || conceptEl}</div>
        <div className="read-side">{side}</div>
      </section>
    );
  }
  return (
    <section className={`read-unit ${active ? 'active' : ''}`}>
      {bridgeEl}
      {notesEl || conceptEl}
    </section>
  );
}

/** 개념 Box: 그림이 맨 위, 그다음 요약. 어디서든 캡처를 Ctrl+V/끌어놓으면 그림이 더해진다 */
function ConceptBox({ node, concept, snap, urls, stat, onActive }: {
  node: TreeNode; concept?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat;
  onActive: () => void;
}) {
  const subjectId = snap.subject.id;
  const add = useAddImageToBlock(subjectId, concept);
  return (
    <article className={`read-box ${add.over ? 'drop-over' : ''}`} data-unit={node.id} tabIndex={-1} onClick={onActive} {...add.handlers}>
      <header className="read-box-head">
        <MasteryRing stat={stat} />
        <UnitTitle node={node} />
      </header>
      {concept ? (
        <>
          <MediaList keys={concept.mediaKeys} assets={snap.assets} urls={urls} />
          <div data-mark-block={concept.blockId}><Markdown markdown={stripShown(concept.markdown, concept.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div>
          {add.busy && <p className="read-paste-hint" role="status">그림 올리는 중…</p>}
        </>
      ) : <p className="muted">아직 내용이 없어요.</p>}
    </article>
  );
}

/** 출처 쪽: 누르면 원본 파일을 새 창으로 그 쪽에 연다 (PDF 뷰어의 #page=) */
function Sources({ rev, snap }: { rev: BlockRevision; snap: SubjectSnapshot }) {
  const port = useData();
  if (!rev.sources?.length) return null;
  const open = async (materialId: Id, page: number) => {
    const m = snap.materials.find((x) => x.id === materialId);
    if (!m) return;
    page += m.pageOffset ?? 0; // 책 쪽 → PDF 쪽
    const part = m.fileParts?.findIndex((p) => page >= p.from && page <= p.through) ?? -1;
    const url = await port.getMaterialFileUrl(m, part >= 0 ? part : undefined);
    const piece = part >= 0 ? m.fileParts?.[part] : undefined; // 조각 파일은 1쪽부터 다시 센다
    const local = piece ? page - piece.from + 1 : page;
    if (url) window.open(`${url}#page=${local}`, '_blank', 'noopener');
  };
  return (
    <p className="read-src">
      {rev.sources.map((s, i) => {
        const m = snap.materials.find((x) => x.id === s.materialId);
        return (
          <button key={i} onClick={(e) => { e.stopPropagation(); void open(s.materialId, s.from); }} disabled={!m?.storagePath}
            title={m?.storagePath ? '원본 쪽 열기' : '원본 파일이 없어요'}>
            {m ? m.name.replace(/\.[a-z0-9]+$/i, '') : '자료'} {pageLabel(s.from, s.through)}
          </button>
        );
      })}
    </p>
  );
}

/** 🐾 펫쌤 설명 하나 (항목 아래) */
function Supplement({ node, piece, snap, urls, onActive, onListen, open }: {
  node: TreeNode; piece: Piece; snap: SubjectSnapshot; urls: Map<string, string>; onActive: () => void; onListen?: ((blockId: Id) => void) | null; open: boolean;
}) {
  const { rev, block } = piece;
  const emph = block.note?.style === 'emphasis';
  return (
    <BlockFrame node={node} rev={rev} part="supplement" subjectId={snap.subject.id} urls={urls} onActive={onActive} withTitle={false} open={open}
      onListen={onListen && rev.markdown.trim() ? () => onListen(block.id) : undefined}>
      <div className={`read-supp ${emph ? 'emph' : ''}`}>
        {emph && <span className="read-supp-tag" aria-label="수업 강조">⭐</span>}
        <div data-mark-block={block.id}><Markdown markdown={rev.markdown} resolveAsset={(k) => urls.get(k)} /></div>
      </div>
    </BlockFrame>
  );
}

/** v2 단원 카드: 제목 → 항목(▸)마다 [그림·본문·출처] → 그 항목의 펫쌤 설명 */
function ItemsBox({ unit, snap, urls, stat, onActive, onListen, bridgeToggle }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; onActive: () => void; onListen?: ((blockId: Id) => void) | null;
  /** 설명을 접어 둔 화면: 단원 들어가며 설명 펼치기 */
  bridgeToggle?: { open: boolean; toggle: () => void };
}) {
  const { node, blocks } = unit;
  const { showNotes } = useSubjectView();
  const [opened, setOpened] = useState<Set<Id>>(new Set());
  const flip = (id: Id) => setOpened((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const subjectId = snap.subject.id;
  const add = useAddImageToBlock(subjectId, unit.concept);
  return (
    <article className={`read-box read-items ${add.over ? 'drop-over' : ''}`} data-unit={node.id} tabIndex={-1} onClick={onActive} {...add.handlers}>
      <header className="read-box-head">
        <MasteryRing stat={stat} />
        <UnitTitle node={node} />
        {bridgeToggle && <button className={`note-toggle ${bridgeToggle.open ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); bridgeToggle.toggle(); }} aria-expanded={bridgeToggle.open} title="이 단원 들어가며 설명" aria-label={`${node.label} 들어가며 설명 ${bridgeToggle.open ? '접기' : '보기'}`}>🐾</button>}
      </header>
      {blocks.items.map((item, i) => (
        <Fragment key={item.block.id}>
          <BlockFrame node={node} rev={item.rev} part="item" subjectId={subjectId} urls={urls} onActive={onActive} withTitle={i === 0}>
            <div className="read-item">
              <MediaList keys={item.rev.mediaKeys} assets={snap.assets} urls={urls} />
              <div data-mark-block={item.block.id}><Markdown markdown={stripShown(item.rev.markdown, item.rev.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div>
              <Sources rev={item.rev} snap={snap} />
              {!showNotes && item.supplements.length > 0 && (
                <button className={`note-toggle ${opened.has(item.block.id) ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); flip(item.block.id); }}
                  aria-expanded={opened.has(item.block.id)} title="풀어 쓴 설명" aria-label={`풀어 쓴 설명 ${opened.has(item.block.id) ? '접기' : '보기'}`}>🐾</button>
              )}
            </div>
          </BlockFrame>
          {item.supplements.map((p) => <Supplement key={p.block.id} node={node} piece={p} snap={snap} urls={urls} onActive={onActive} onListen={onListen} open={opened.has(item.block.id)} />)}
        </Fragment>
      ))}
      {blocks.looseSupplements.map((p) => <Supplement key={p.block.id} node={node} piece={p} snap={snap} urls={urls} onActive={onActive} onListen={onListen} open={false} />)}
      {add.busy && <p className="read-paste-hint" role="status">그림 올리는 중…</p>}
    </article>
  );
}
