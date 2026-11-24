/**
 * 2열 본문 — 단원마다 카드 하나. v2: 필기 항목(▸) → 그 아래 🐾 펫쌤 설명 → 출처 쪽, 🎧는 펫쌤 설명을 읽는다.
 * v1 옛 과목: 테두리 없는 브릿지 글 → 개념 Box(그림 먼저). 🎧는 브릿지와 숨긴 구어체를 읽는다.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { History, Pencil, Play, SquareDashed } from 'lucide-react';
import { DEFAULT_VOICE, isPetVoice, type BlockRevision, type ContentBlock, type Id, type MasteryStat, type PetVoice, type SubjectSnapshot, type TreeNode } from '../../../types/schema';
import { ancestorsOf, isItemized, pageLabel, type Piece } from '../../../core';
import { BlankContext, Markdown, NodeLabel } from '../../../ui';

import type { Unit } from './content';
import { UnitEdit, UnitHistory, UnitTitle } from './Edit';
import { MediaList, useAddImageToBlock } from '../images';
import { PenTool } from './PenTool';
import { NoteAnchors } from './NoteAnchors';
import { useListen } from './Listen';
import { useSubjectView } from './view';
import { PetFace } from './Pet';
import { LearningContent } from './LearningContent';
import { learningFlags } from './learningFlags';

const isExcluded = (markdown: string) => learningFlags(markdown).flags.some((f) => f.label === '시험 제외');
/** 항목 전부가 시험 제외면 'all', 일부만이면 'some' */
const excludedOf = (markdowns: string[]): 'all' | 'some' | undefined => {
  const n = markdowns.filter(isExcluded).length;
  return n === 0 ? undefined : n === markdowns.length ? 'all' : 'some';
};

/** 설명 옆 얼굴: 그 설명을 쓴 쌤. 목소리 없는 설명(🪄 AI·수업 강조)은 고른 쌤 얼굴로 */
function useFaceOf(): (b?: ContentBlock) => PetVoice {
  const picked = useSubjectView().voice ?? DEFAULT_VOICE;
  return (b) => (isPetVoice(b?.note?.voice) ? b.note.voice : picked);
}
import { PageViewer, type PageTarget } from './PageViewer';

/** mediaKeys로 위에 먼저 보여 준 그림은 본문에서 한 번 더 그리지 않는다 */
function stripShown(markdown: string, keys: string[]) {
  if (!keys.length) return markdown;
  return markdown.replace(/!\[[^\]]*\]\(fig:([A-Za-z0-9_-]+)\)/g, (m, key: string) => (keys.includes(key) ? '' : m));
}


type Props = {
  highlightBlockIds?: Id[];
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
  /** 목차에서 고른 것 — 바뀌면 듣기를 처음으로 (같은 절 안의 다른 단원을 골라도) */
  scopeKey?: string;
  /** 지금 읽는 범위 노드(없으면 과목 전체). 이 아래의 묶음 제목만 단원 위에 보여 준다 */
  scopeId?: Id | null;
};

/** 단원마다 범위 아래의 묶음 줄(장·절·소단원·소주제…) — 앞 단원과 달라지는 층부터 제목을 다시 보여 준다. 깊이는 정해져 있지 않다 */
function groupHeads(snap: SubjectSnapshot, units: Unit[], scopeId: Id | null | undefined) {
  let prev: { id: Id; label: string }[] = [];
  return units.map((u) => {
    const chain = ancestorsOf(snap.nodes, u.node.id);
    const chainBelow = chain.slice(chain.findIndex((n) => n.id === scopeId) + 1);
    let same = 0;
    while (same < chainBelow.length && prev[same]?.id === chainBelow[same]!.id) same++;
    prev = chainBelow;
    return chainBelow.slice(same).map((n, i) => ({ id: n.id, label: n.label, depth: same + i }));
  });
}

/** 2열을 실제로 스크롤하는 칸. 폰처럼 칸이 펼쳐져 창이 스크롤되면 null */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  const sc = el.closest<HTMLElement>('.col-scroll');
  return sc && getComputedStyle(sc).overflowY !== 'visible' ? sc : null;
}

export function Reading({ snap, units, title, mastery, urls, activeUnitId, focusUnitId, onActiveUnit, renderSide, listenHost, scopeKey, scopeId, highlightBlockIds }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const { showNotes } = useSubjectView();
  // 🎧 듣기는 ⚙️에서 펫쌤을 켰을 때만. 듣는 중에 끄면 범위 열쇠가 바뀌어 바로 멈춘다
  const listen = useListen(root, units, showNotes ? listenHost : null, showNotes ? scopeKey : 'pet-off');

  // 화면 위쪽에 걸린 개념 Box를 "지금 보는 단원"으로 삼아 3열 포스트잇을 맞춘다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // PC는 2열 칸이 스크롤되고, 폰은 칸이 펼쳐져 창 전체가 스크롤된다(위 머리줄은 고정)
    const sc = scrollerOf(el);
    const head = sc ? 0 : document.querySelector<HTMLElement>('.subject-top')?.offsetHeight ?? 0;
    const io = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const id = top?.target.getAttribute('data-unit');
      if (id) onActiveUnit(id);
    }, { root: sc, rootMargin: `-${head}px 0px -55% 0px` });
    el.querySelectorAll('[data-unit]').forEach((n) => io.observe(n));
    // 맨 위로 올리면 첫 단원 — 첫 상자가 화면 위쪽 절반 아래에서 시작하면 위 감시가 못 잡는다
    const onTop = () => {
      if ((sc ? sc.scrollTop : window.scrollY) > 2) return;
      const id = el.querySelector('[data-unit]')?.getAttribute('data-unit');
      if (id) onActiveUnit(id);
    };
    const target: HTMLElement | Window = sc ?? window;
    target.addEventListener('scroll', onTop, { passive: true });
    return () => { io.disconnect(); target.removeEventListener('scroll', onTop); };
  }, [units, onActiveUnit]);

  // 브라우저 확대·축소(창 크기가 바뀜)로 글이 다시 흐르면 보던 곳이 밀린다 → 맨 위에 보이던 블록을 같은 높이에 다시 맞춘다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const sc: HTMLElement | null = el.closest<HTMLElement>('.col-scroll') ?? document.scrollingElement as HTMLElement | null;
    if (!sc) return;
    const topOf = () => (sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top);
    let anchor: { node: Element; offset: number } | null = null;
    let frame = 0;
    let locked = false; // 다시 맞추는 동안에는 새 위치를 기억하지 않는다
    const remember = () => {
      if (locked) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const top = topOf();
        const node = [...el.querySelectorAll('[data-mark-block]')].find((n) => n.getBoundingClientRect().bottom > top + 1);
        anchor = node ? { node, offset: node.getBoundingClientRect().top - top } : null;
      });
    };
    const restore = () => {
      if (!anchor?.node.isConnected) return;
      locked = true;
      cancelAnimationFrame(frame);
      requestAnimationFrame(() => {
        if (anchor) sc.scrollTop += anchor.node.getBoundingClientRect().top - topOf() - anchor.offset;
        requestAnimationFrame(() => { locked = false; });
      });
    };
    const scrollTarget: HTMLElement | Window = sc === document.scrollingElement ? window : sc;
    scrollTarget.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('resize', restore);
    remember();
    return () => {
      cancelAnimationFrame(frame);
      scrollTarget.removeEventListener('scroll', remember);
      window.removeEventListener('resize', restore);
    };
  }, [units]);

  useEffect(() => {
    if (!focusUnitId) return;
    const el = root.current?.querySelector(`[data-unit="${focusUnitId}"]`);
    // 장·절을 고르면 그 범위의 맨 위(제목)부터 — 상자가 없는 id라 그냥 두면 앞 범위의 스크롤 위치가 남는다
    if (el) el.scrollIntoView({ block: 'start' });
    else if (root.current) (scrollerOf(root.current) ?? window).scrollTo({ top: 0 });
  }, [focusUnitId]);

  // 컨닝할 때 묻는 항목만 비추고 첫 항목으로 간다.
  // 배열은 그릴 때마다 새로 만들어지니, 같은 항목이면 다시 스크롤하지 않게 문자열로 비교한다
  const highlightKey = highlightBlockIds?.join(',') ?? '';
  useEffect(() => {
    const rootEl = root.current;
    if (!rootEl || !highlightKey) return;
    const ids = highlightKey.split(',');
    const targets = [...rootEl.querySelectorAll<HTMLElement>('[data-mark-block]')].filter((el) => ids.includes(el.dataset.markBlock ?? ''));
    targets.forEach((el) => el.classList.add('quiz-peek-item'));
    targets[0]?.scrollIntoView({ block: 'center' });
    return () => targets.forEach((el) => el.classList.remove('quiz-peek-item'));
  }, [highlightKey]);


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
      {groupHeads(snap, units, scopeId).flatMap((heads, i) => {
        const u = units[i]!;
        return [
          ...heads.map((h) => row(`g-${h.id}`, <p className={`read-group d${Math.min(h.depth, 3)}`} role="heading" aria-level={Math.min(h.depth + 2, 6)}><NodeLabel label={h.label} /></p>, null)),
          <UnitView key={u.node.id} unit={u} snap={snap} urls={urls} stat={mastery.get(u.node.id)} onListen={showNotes ? listen.startFrom : null}
          active={activeUnitId === u.node.id} onActive={() => onActiveUnit(u.node.id)}
          side={renderSide ? renderSide(u.node) ?? null : undefined} />,
        ];
      })}
      {renderSide && row('tail', <div className="read-tail" />, null)}
      <PenTool root={root} snap={snap} onPostit={onActiveUnit} />
      <NoteAnchors root={root} subjectId={snap.subject.id} />
      {listen.node}
      {listen.jump}
    </div>
  );
}

/** 블록 하나(브릿지 또는 개념 Box)와 그 오른쪽 바깥 세로 도구 줄: ✏️ 고치기 · 🕘 버전 기록 (포스트잇은 3열에서) */
function BlockFrame({ node, rev, part, subjectId, urls, onActive, onListen, withTitle = true, children }: {
  node: TreeNode; rev?: BlockRevision; part: 'bridge' | 'concept' | 'item' | 'supplement'; subjectId: Id; urls: Map<string, string>;
  /** ✏️에서 단원 제목도 고칠지 (v2 항목은 첫 항목에서만) */
  withTitle?: boolean;
  onActive: () => void; children: ReactNode;
  /** 🎧 이 블록부터 듣기 (읽을 글이 있을 때만) */
  onListen?: () => void;
}) {
  const { canEdit } = useSubjectView();
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const done = () => setMode('view');
  const [blank, setBlank] = useState(false); // 빈칸 연습: 이 블록의 굵은 핵심어를 가린다
  const blankable = !!rev && (part === 'item' || part === 'concept');
  const label = part === 'bridge' ? '설명' : part === 'supplement' ? '펫쌤 설명' : part === 'item' ? '항목' : '개념';
  // 펫쌤 설명은 글만 있는 블록이라 브릿지 편집칸(설명)으로 고친다
  const blocks = part === 'bridge' || part === 'supplement' ? { bridge: rev } : { concept: rev };
  if (rev && canEdit && mode === 'edit') return <UnitEdit node={node} {...blocks} withTitle={withTitle} subjectId={subjectId} assets={urls} onDone={done} />;
  if (rev && mode === 'history') return <UnitHistory node={node} {...blocks} subjectId={subjectId} assets={urls} onDone={done} />;
  return (
    <div className={`blk blk-${part}`}>
      <BlankContext.Provider value={blank}>{children}</BlankContext.Provider>
      {rev && (canEdit || onListen || blankable) && (
        <div className="unit-rail" aria-label={`${node.label} ${label} 도구`}>
          {canEdit && <button onClick={() => { onActive(); setMode('edit'); }} title={`${label} 고치기`} aria-label={`${node.label} ${label} 고치기`}><Pencil size={15} aria-hidden /></button>}
          {canEdit && <button onClick={() => { onActive(); setMode('history'); }} title={`${label} 버전 기록`} aria-label={`${node.label} ${label} 버전 기록`}><History size={15} aria-hidden /></button>}
          {onListen && <button className="rail-play" onClick={() => { onActive(); onListen(); }} title="이 블록부터 듣기" aria-label={`${node.label} ${label}부터 듣기`}><Play size={15} aria-hidden /></button>}
          {blankable && <button className="rail-blank" aria-pressed={blank} onClick={() => { onActive(); setBlank((v) => !v); }} title={blank ? '빈칸 채우기 끄기' : '빈칸 채우기 (핵심어를 가려요)'} aria-label={`${node.label} ${label} 빈칸 채우기`}><SquareDashed size={15} aria-hidden /></button>}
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
  const faceOf = useFaceOf();
  const { node, bridge, concept } = unit;
  const subjectId = snap.subject.id;
  const bridgeEl = bridge && (
        <BlockFrame node={node} rev={bridge} part="bridge" subjectId={subjectId} urls={urls} onActive={onActive}
          onListen={onListen && bridge.markdown.trim() ? () => onListen(bridge.blockId) : undefined}>
          <div className="read-bridge" data-bridge={node.id}>
            <PetFace voice={faceOf(unit.blocks.bridge?.block)} size={32} />
            {bridge.markdown.trim() ? <div data-mark-block={bridge.blockId} data-pen-off=""><Markdown markdown={stripShown(bridge.markdown, bridge.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div> : <p className="muted ed-empty">설명이 비어 있어요. 오른쪽 ✏️로 적을 수 있어요.</p>}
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
    <ItemsBox unit={unit} snap={snap} urls={urls} stat={stat} onActive={onActive} onListen={onListen} />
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
function ConceptBox({ node, concept, snap, urls, onActive }: {
  node: TreeNode; concept?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat;
  onActive: () => void;
}) {
  const subjectId = snap.subject.id;
  const add = useAddImageToBlock(subjectId, concept);
  return (
    <article className={`read-box ${add.over ? 'drop-over' : ''}`} data-unit={node.id} tabIndex={-1} onClick={onActive} {...add.handlers}>
      <header className="read-box-head">
        <UnitTitle node={node} excluded={concept && isExcluded(concept.markdown) ? 'all' : undefined} />
      </header>
      {concept ? (
        <>
          <MediaList keys={concept.mediaKeys} assets={snap.assets} urls={urls} />
          <div data-mark-block={concept.blockId}><LearningContent markdown={stripShown(concept.markdown, concept.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div>
          {add.busy && <p className="read-paste-hint" role="status">그림 올리는 중…</p>}
        </>
      ) : <p className="muted">아직 내용이 없어요.</p>}
    </article>
  );
}

/** 출처 쪽: 항목 끝에 작게 붙는다(⚙️에서 켤 때만). 누르면 그 쪽만 사이트 안 창에 그린다(PageViewer) */
function Sources({ rev, snap }: { rev: BlockRevision; snap: SubjectSnapshot }) {
  const { showSources } = useSubjectView();
  const [open, setOpen] = useState<PageTarget | null>(null);
  if (!showSources || !rev.sources?.length) return null;
  return (
    <p className="read-src">
      {rev.sources.map((s, i) => {
        const m = snap.materials.find((x) => x.id === s.materialId);
        return (
          <button key={i} onClick={(e) => { e.stopPropagation(); if (m) setOpen({ material: m, from: s.from, through: s.through }); }} disabled={!m?.storagePath}
            title={m?.storagePath ? '이 쪽 보기' : '원본 파일이 없어요'}>
            {m ? m.name.replace(/\.[a-z0-9]+$/i, '') : '자료'} {pageLabel(s.from, s.through)}
          </button>
        );
      })}
      {open && <PageViewer target={open} onClose={() => setOpen(null)} />}
    </p>
  );
}

/** 🐾 펫쌤 설명 하나 (항목 아래) */
function Supplement({ node, piece, snap, urls, onActive, onListen }: {
  node: TreeNode; piece: Piece; snap: SubjectSnapshot; urls: Map<string, string>; onActive: () => void; onListen?: ((blockId: Id) => void) | null;
}) {
  const { rev, block } = piece;
  const faceOf = useFaceOf();
  const emph = block.note?.style === 'emphasis';
  const lecture = block.note?.style === 'lecture' ? block.note : null;
  return (
    <BlockFrame node={node} rev={rev} part="supplement" subjectId={snap.subject.id} urls={urls} onActive={onActive} withTitle={false}
      onListen={onListen && rev.markdown.trim() ? () => onListen(block.id) : undefined}>
      {lecture ? (
        // 🪄 v3 수업 블록: 바로 위 기본 설명과 같은 쌤이라 얼굴은 다시 그리지 않고, 날짜와 ⭐(시험·중요라고 하신 것)만
        <div className={`read-supp lecture ${lecture.star ? 'star' : ''}`}>
          <p className="read-lec-head">{mmdd(lecture.lectureDate)} 수업{lecture.star && <span role="img" aria-label="시험·중요"> ⭐</span>}</p>
          <div data-mark-block={block.id} data-pen-off=""><Markdown markdown={rev.markdown} resolveAsset={(k) => urls.get(k)} /></div>
        </div>
      ) : (
      <div className={`read-supp ${emph ? 'emph' : ''}`}>
        <PetFace voice={faceOf(block)} size={32} />
        {emph && <span className="read-supp-tag" aria-label="수업 강조">⭐</span>}
        <div data-mark-block={block.id} data-pen-off=""><Markdown markdown={rev.markdown} resolveAsset={(k) => urls.get(k)} /></div>
      </div>
      )}
    </BlockFrame>
  );
}

/** "2026-10-30" → "10/30" */
const mmdd = (date?: string) => (date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : '');

/** v2 단원 카드: 제목 → 항목(▸)마다 [그림·본문·출처] → 그 항목의 펫쌤 설명 */
function ItemsBox({ unit, snap, urls, onActive, onListen }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; onActive: () => void; onListen?: ((blockId: Id) => void) | null;
}) {
  const { node, blocks } = unit;
  const subjectId = snap.subject.id;
  const add = useAddImageToBlock(subjectId, unit.concept);
  return (
    <article className={`read-box read-items ${add.over ? 'drop-over' : ''}`} data-unit={node.id} tabIndex={-1} onClick={onActive} {...add.handlers}>
      <header className="read-box-head">
        <UnitTitle node={node} excluded={excludedOf(blocks.items.map((it) => it.rev.markdown))} />
      </header>
      {blocks.items.map((item, i) => (
        <Fragment key={item.block.id}>
          {/* 소주제(노트의 > 줄): 이 항목부터 다음 소주제까지를 묶는 문장 */}
          {item.block.note?.group && <p className="read-topic">{item.block.note.group}</p>}
          <BlockFrame node={node} rev={item.rev} part="item" subjectId={subjectId} urls={urls} onActive={onActive} withTitle={i === 0}>
            <div className="read-item">
              <MediaList keys={item.rev.mediaKeys} assets={snap.assets} urls={urls} />
              <div data-mark-block={item.block.id}><LearningContent markdown={stripShown(item.rev.markdown, item.rev.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div>
              <Sources rev={item.rev} snap={snap} />
            </div>
          </BlockFrame>
          {item.supplements.map((p) => <Supplement key={p.block.id} node={node} piece={p} snap={snap} urls={urls} onActive={onActive} onListen={onListen} />)}
        </Fragment>
      ))}
      {blocks.looseSupplements.map((p) => <Supplement key={p.block.id} node={node} piece={p} snap={snap} urls={urls} onActive={onActive} onListen={onListen} />)}
      {add.busy && <p className="read-paste-hint" role="status">그림 올리는 중…</p>}
    </article>
  );
}
