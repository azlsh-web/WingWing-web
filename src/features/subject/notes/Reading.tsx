/**
 * 2열 본문 — 단원마다 카드 하나. v2: 필기 항목(▸) → 그 아래 🐾 펫쌤 설명 → 출처 쪽, 🎧는 펫쌤 설명을 읽는다.
 * v1 옛 과목: 테두리 없는 브릿지 글 → 개념 Box(그림 먼저). 🎧는 브릿지와 숨긴 구어체를 읽는다.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { History, Pencil, Play } from 'lucide-react';
import { DEFAULT_VOICE, isPetVoice, type BlockRevision, type ContentBlock, type Id, type MasteryStat, type PetVoice, type SubjectSnapshot, type TreeNode } from '../../../types/schema';
import { ancestorsOf, isItemized, pageLabel, type Piece } from '../../../core';
import { BlankContext, Markdown, NodeLabel } from '../../../ui';

import type { Unit } from './content';
import { UnitEdit, UnitHistory, UnitTitle } from './Edit';
import { MediaList, useAddImageToBlock } from '../images';
import { PenTool } from './PenTool';
import { NoteAnchors } from './NoteAnchors';
import { NoteBoard, UnitNoteTools } from './NoteBoard';
import { endNoteDraft } from './noteStore';
import { useListen } from './Listen';
import { useSubjectView } from './view';
import { PetFace } from './Pet';
import { LearningContent } from './LearningContent';
import { learningFlags } from './learningFlags';
import { computeScrollTop, pickActiveUnit } from './readingScroll';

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


export type ScrollCommand = {
  /** 단원·장·절로 이동할 때의 대상 노드 id (null이면 맨 위로) */
  unitId?: Id | null;
  /** 특정 블록(🔍·문제 항목)으로 이동할 때의 블록 id */
  blockId?: Id;
  align?: 'start' | 'center';
  /** 이 숫자가 바뀔 때만 한 번 순간이동한다 — 화면을 고정하지 않는다 */
  nonce: number;
};

type Props = {
  highlightBlockIds?: Id[];
  /** 컨닝: 비추는 항목만 보이고 나머지는 흐리게 (설계 지도 F5 "그 항목만") */
  veilOthers?: boolean;
  snap: SubjectSnapshot;
  units: Unit[];
  title: string;
  mastery: Map<Id, MasteryStat>;
  urls: Map<string, string>; // 그림 key → 화면용 URL (빈 자리는 없음)
  activeUnitId: Id | null;
  /** 바뀔 때(nonce 증가)만 한 번 해당 위치로 순간이동 */
  scrollCmd?: ScrollCommand | null;
  onActiveUnit: (id: Id) => void;
  /** 🎧 듣기 버튼을 그릴 왼쪽 줄(폰은 아래 막대) 자리 */
  listenHost: HTMLElement | null;
  /** 과목이 바뀌면 듣기 · 새 포스트잇 초안을 정리 */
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

export function Reading({ snap, units, title, mastery, urls, activeUnitId, scrollCmd, onActiveUnit, listenHost, scopeKey, scopeId, highlightBlockIds, veilOthers }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const { showNotes } = useSubjectView();
  // 🎧 듣기는 ⚙️에서 펫쌤을 켰을 때만. 듣는 중에 끄면 범위 열쇠가 바뀌어 바로 멈춘다
  const listen = useListen(root, units, showNotes ? listenHost : null, showNotes ? scopeKey : 'pet-off');

  // 화면 상단에 걸린 개념 Box를 "지금 보는 단원"으로 삼는다 (목차 표시 · 이어 읽기 · 문제 기본 범위)
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const sc = scrollerOf(el);
    let frame = 0;
    let lastId: Id | null = null;
    const syncActive = () => {
      const boxRect = sc ? sc.getBoundingClientRect() : null;
      const viewTop = boxRect ? boxRect.top : 0;
      const viewHeight = sc ? sc.clientHeight : window.innerHeight;
      if (viewHeight <= 0) return;
      const atTop = (sc ? sc.scrollTop : window.scrollY) <= 2;
      const boxes = [...el.querySelectorAll<HTMLElement>('[data-unit]')].map((n) => {
        const r = n.getBoundingClientRect();
        return { id: n.dataset.unit ?? '', top: r.top, bottom: r.bottom };
      }).filter((b) => b.id && (b.bottom - b.top > 0 || b.top !== 0));
      const next = pickActiveUnit(boxes, viewTop, viewHeight, atTop);
      if (next && next !== lastId) {
        lastId = next;
        onActiveUnit(next);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(syncActive);
    };
    const target: HTMLElement | Window = sc ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    if (sc) ro.observe(sc);
    syncActive();
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener('scroll', schedule);
      ro.disconnect();
    };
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

  // 순간이동 명령(nonce가 바뀔 때만 1회 실행): 스크롤을 잠그거나 되돌리지 않는다
  const lastScrollNonce = useRef<number | null>(null);
  useEffect(() => {
    const rootEl = root.current;
    if (!rootEl || !scrollCmd || lastScrollNonce.current === scrollCmd.nonce) return;
    lastScrollNonce.current = scrollCmd.nonce;
    const sc = scrollerOf(rootEl);
    const jumpTo = () => {
      if (scrollCmd.blockId) {
        const blockEl = rootEl.querySelector<HTMLElement>(`[data-mark-block="${scrollCmd.blockId}"]`);
        if (blockEl) {
          const r = blockEl.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return;
          const box = sc ? sc.getBoundingClientRect() : { top: 0, height: window.innerHeight };
          const top = computeScrollTop(sc ? sc.scrollTop : window.scrollY, r.top, r.height, box.top, box.height, 16, scrollCmd.align ?? 'center');
          if (sc) sc.scrollTo({ top });
          else window.scrollTo({ top });
          return;
        }
      }
      if (!scrollCmd.unitId) {
        if (sc) sc.scrollTo({ top: 0 });
        else window.scrollTo({ top: 0 });
        return;
      }
      const targetEl = rootEl.querySelector<HTMLElement>(`[data-unit="${scrollCmd.unitId}"], [data-group="${scrollCmd.unitId}"]`);
      if (!targetEl) return;
      const r = targetEl.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      const box = sc ? sc.getBoundingClientRect() : { top: 0, height: window.innerHeight };
      const marginTop = parseFloat(getComputedStyle(targetEl).scrollMarginTop) || 16;
      const top = computeScrollTop(sc ? sc.scrollTop : window.scrollY, r.top, r.height, box.top, box.height, marginTop, scrollCmd.align ?? 'start');
      if (sc) sc.scrollTo({ top });
      else window.scrollTo({ top });
    };
    jumpTo();
  }, [scrollCmd]);

  // 풀이 · 컨닝할 때 묻는 항목만 시각적으로 비춘다 — 스크롤 위치는 건드리지 않는다
  const highlightKey = highlightBlockIds?.join(',') ?? '';
  useEffect(() => {
    const rootEl = root.current;
    if (!rootEl || !highlightKey) return;
    const ids = highlightKey.split(',');
    const targets = [...rootEl.querySelectorAll<HTMLElement>('[data-mark-block]')].filter((el) => ids.includes(el.dataset.markBlock ?? ''));
    targets.forEach((el) => el.classList.add('quiz-peek-item'));
    // 컨닝: 비추는 항목까지 가는 길의 옆 가지를 모두 흐린다 (항목 안은 그대로)
    const veiled: Element[] = [];
    if (veilOthers && targets.length) {
      const path = new Set<Element>();
      for (const t of targets) for (let el: Element | null = t; el && el !== rootEl; el = el.parentElement) path.add(el);
      const walk = (parent: Element) => {
        for (const child of parent.children) {
          if (targets.includes(child as HTMLElement)) continue;
          if (path.has(child)) walk(child);
          else veiled.push(child);
        }
      };
      walk(rootEl);
      // class가 아니라 data 속성 — 스크롤로 "지금 보는 단원"이 바뀌어 React가 className을 다시 써도 지워지지 않게
      veiled.forEach((el) => el.setAttribute('data-peek-veil', ''));
    }
    return () => { targets.forEach((el) => el.classList.remove('quiz-peek-item')); veiled.forEach((el) => el.removeAttribute('data-peek-veil')); };
  }, [highlightKey, veilOthers]);

  // 범위를 바꾸거나 과목을 나가면 쓰던 새 포스트잇 칸을 닫는다 (칸은 과목 밖 저장소에 있다). 펼친 포스트잇은 기억한 대로 둔다
  useEffect(() => () => endNoteDraft(), [scopeKey, snap.subject.id]);


  return (
    <div className={`read ${showNotes ? '' : 'notes-folded'} ${listen.playing ? 'listening' : ''}`} ref={root}>
      <header className="read-head">
        <h1>{title}</h1>
      </header>
      {groupHeads(snap, units, scopeId).flatMap((heads, i) => {
        const u = units[i]!;
        return [
          ...heads.map((h) => <p key={`g-${h.id}`} data-group={h.id} className={`read-group d${Math.min(h.depth, 3)}`} role="heading" aria-level={Math.min(h.depth + 2, 6)}><NodeLabel label={h.label} /></p>),
          <UnitView key={u.node.id} unit={u} snap={snap} urls={urls} stat={mastery.get(u.node.id)} onListen={showNotes ? listen.startFrom : null}
          active={activeUnitId === u.node.id} onActive={() => onActiveUnit(u.node.id)} />,
        ];
      })}
      <PenTool root={root} snap={snap} onPostit={onActiveUnit} />
      <NoteAnchors root={root} subjectId={snap.subject.id} />
      <NoteBoard root={root} snap={snap} urls={urls} />
      {listen.node}
      {listen.jump}
    </div>
  );
}

/** 블록 하나(브릿지 또는 개념 Box)와 그 오른쪽 바깥 세로 도구 줄: ✏️ 고치기 · 🕘 버전 기록 (포스트잇은 문구 첫 글자 왼쪽 위 아이콘 — NoteBoard) */
function BlockFrame({ node, rev, part, subjectId, urls, onActive, onListen, withTitle = true, children }: {
  node: TreeNode; rev?: BlockRevision; part: 'bridge' | 'concept' | 'item' | 'supplement'; subjectId: Id; urls: Map<string, string>;
  /** ✏️에서 단원 제목도 고칠지 (v2 항목은 첫 항목에서만) */
  withTitle?: boolean;
  onActive: () => void; children: ReactNode;
  /** 🎧 이 블록부터 듣기 (읽을 글이 있을 때만) */
  onListen?: () => void;
}) {
  const { canEdit, blank: blankMode } = useSubjectView();
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const done = () => setMode('view');
  // 빈칸 연습: 머리줄 버튼 하나가 켜고 끈다(과목 전체). 가리는 곳은 개념·항목의 굵은 핵심어만
  const blank = !!blankMode && !!rev && (part === 'item' || part === 'concept');
  const label = part === 'bridge' ? '설명' : part === 'supplement' ? '펫쌤 설명' : part === 'item' ? '항목' : '개념';
  // 펫쌤 설명은 글만 있는 블록이라 브릿지 편집칸(설명)으로 고친다
  const blocks = part === 'bridge' || part === 'supplement' ? { bridge: rev } : { concept: rev };
  if (rev && canEdit && mode === 'edit') return <UnitEdit node={node} {...blocks} withTitle={withTitle} subjectId={subjectId} assets={urls} onDone={done} />;
  if (rev && mode === 'history') return <UnitHistory node={node} {...blocks} subjectId={subjectId} assets={urls} onDone={done} />;
  return (
    <div className={`blk blk-${part}`}>
      <BlankContext.Provider value={blank}>{children}</BlankContext.Provider>
      {rev && (canEdit || onListen) && (
        <div className="unit-rail" aria-label={`${node.label} ${label} 도구`}>
          {canEdit && <button onClick={() => { onActive(); setMode('edit'); }} title={`${label} 고치기`} aria-label={`${node.label} ${label} 고치기`}><Pencil size={15} aria-hidden /></button>}
          {canEdit && <button onClick={() => { onActive(); setMode('history'); }} title={`${label} 버전 기록`} aria-label={`${node.label} ${label} 버전 기록`}><History size={15} aria-hidden /></button>}
          {onListen && <button className="rail-play" onClick={() => { onActive(); onListen(); }} title="이 블록부터 듣기" aria-label={`${node.label} ${label}부터 듣기`}><Play size={15} aria-hidden /></button>}
        </div>
      )}
    </div>
  );
}

/** 단원 하나: 브릿지 → 개념 Box */
function UnitView({ unit, snap, urls, stat, active, onActive, onListen }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; active: boolean;
  onActive: () => void;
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
        <UnitNoteTools snap={snap} nodeId={node.id} label={node.label} />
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
        <UnitNoteTools snap={snap} nodeId={node.id} label={node.label} />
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
