/**
 * 2열 본문 — 단원마다 카드 하나. v2: 필기 항목(▸) → 그 아래 🐾 펫쌤 설명 → 출처 쪽, 🎧는 펫쌤 설명을 읽는다.
 * v1 옛 과목: 테두리 없는 브릿지 글 → 개념 Box(그림 먼저). 🎧는 브릿지와 숨긴 구어체를 읽는다.
 */
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { History, Pencil, Play } from 'lucide-react';
import { DEFAULT_VOICE, isPetVoice, type BlockRevision, type ContentBlock, type Id, type MasteryStat, type PetVoice, type SubjectSnapshot, type TreeNode } from '../../../types/schema';
import { ancestorsOf, isItemized, type Piece } from '../../../core';
import { BlankContext } from '../../../ui';

import { supplementLabel, unitExclusion, type Unit } from './content';
import { UnitEdit, UnitHistory, UnitTitle } from './Edit';
import { useAddImageToBlock } from '../images';
import { PenTool } from './PenTool';
import { PostitTool } from './PostitTool';
import { NoteAnchors } from './NoteAnchors';
import { NoteBoard } from './NoteBoard';
import { endNoteDraft } from './noteStore';
import { useListen, type ListenCtl } from './Listen';
import { allowScroll, keepScroll } from './scrollKeeper';
import { computeScrollTop, pickActiveUnit } from './readingScroll';
import { UnitFlow } from './UnitFlow';
import { editedByMe, useSubjectView } from './view';
import { PetFace } from './Pet';
import { WorkedExample } from './WorkedExample';
import { ReadingPiece } from './ReadingPiece';

/** 설명 옆 얼굴: 그 설명을 쓴 쌤. 목소리 없는 설명(🪄 AI·수업 강조)은 고른 쌤 얼굴로 */
function useFaceOf(): (b?: ContentBlock) => PetVoice {
  const picked = useSubjectView().voice ?? DEFAULT_VOICE;
  return (b) => (isPetVoice(b?.note?.voice) ? b.note.voice : picked);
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
  snap: SubjectSnapshot;
  units: Unit[];
  title: string;
  mastery: Map<Id, MasteryStat>;
  urls: Map<string, string>; // 그림 key → 화면용 URL (빈 자리는 없음)
  activeUnitId: Id | null;
  scrollCmd?: ScrollCommand;
  onActiveUnit: (id: Id) => void;
  /** 🎧를 그릴 자리 (개념 칸 오른쪽 아래에 떠 있다). 없으면 듣기 없음 */
  listenHost: HTMLElement | null;
  /** 📒 문제집 칸 — 펜툴이 문제 글에도 칠한다 */
  penExtra?: HTMLElement | null;
  /** 포스트잇 붙이기를 켰나 (개념 오른쪽 아래 버튼) — 끄는 길은 onPostitOff */
  postitOn?: boolean;
  onPostitOff?: () => void;
  /** 바깥에서 멈추기 · 듣는 중 알림 (index.tsx) */
  listen?: ListenCtl;
  /** 목차에서 고른 것 — 바뀌면 듣기를 처음으로 (같은 절 안의 다른 단원을 골라도) */
  scopeKey?: string;
  /** 지금 읽는 범위 노드(없으면 과목 전체). 이 아래의 묶음 제목만 단원 위에 보여 준다 */
  scopeId?: Id | null;
};

const noop = () => {};

/** 2열을 실제로 스크롤하는 칸. 폰처럼 칸이 펼쳐져 창이 스크롤되면 null */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  const sc = el.closest<HTMLElement>('.col-scroll');
  return sc && getComputedStyle(sc).overflowY !== 'visible' ? sc : null;
}

export function Reading({ snap, units, title, mastery, urls, activeUnitId, scrollCmd, onActiveUnit, listenHost, penExtra, postitOn = false, onPostitOff, listen: listenCtl, scopeKey, scopeId, highlightBlockIds }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const { showNotes, readOnly } = useSubjectView();
  // 처음 펼칠 때 설명을 그린다. 한 번 연 뒤에는 접어도 편집 중인 상태를 보존한다.
  const [notesMounted, setNotesMounted] = useState(showNotes);
  if (showNotes && !notesMounted) setNotesMounted(true);
  // 🎧 듣기는 ⚙️에서 펫쌤을 켰을 때만. 듣는 중에 끄면 범위 열쇠가 바뀌어 바로 멈춘다. 컨닝 중(읽기 전용)엔 🎧 · ▶ 없음 (풀이 중엔 원래 없다)
  const listenAt = showNotes && !readOnly ? listenHost : null;
  const listen = useListen(root, units, listenAt, showNotes ? scopeKey : 'pet-off', listenCtl);
  // 단원 80여 개에 늘 같은 함수를 넘긴다 — startFrom은 그릴 때마다 새로 생겨, 그대로 넘기면 UnitView memo가 깨져 화면이 바뀔 때마다 모든 단원을 다시 그린다 (INP)
  const startFromRef = useRef(listen.startFrom);
  useLayoutEffect(() => { startFromRef.current = listen.startFrom; });
  const listenFrom = useCallback((blockId: Id) => startFromRef.current?.(blockId), []);
  // 목차 · 🔍로 옮기면 듣기도 그곳으로 (순간이동 명령 effect가 부른다, 2026-12-13)
  const relocateRef = useRef(listen.relocate);
  const nodesRef = useRef(snap.nodes);
  useLayoutEffect(() => { relocateRef.current = listen.relocate; nodesRef.current = snap.nodes; });
  const canListen = showNotes && !!listen.startFrom;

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

  // 보던 자리는 손이나 누른 이동만 바꾼다 — 그림이 늦게 뜨거나 글이 다시 흘러도 같은 블록을 같은 높이에 (scrollKeeper.ts)
  useEffect(() => {
    const el = root.current;
    return el ? keepScroll(el) : undefined;
  }, []);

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
    allowScroll();
    jumpTo();
    // 듣는 중이면 듣기도 옮긴다: 그대로 두면 다음 문장에서 읽던 곳으로 화면이 끌려 돌아갔다 (2026-12-13)
    const nodes = nodesRef.current;
    relocateRef.current?.({ unitId: scrollCmd.unitId, blockId: scrollCmd.blockId }, (u) => ancestorsOf(nodes, u).map((n) => n.id));
  }, [scrollCmd]);

  // 풀이 · 컨닝할 때 묻는 항목만 시각적으로 비춘다 — 스크롤 위치는 건드리지 않는다
  const highlightKey = highlightBlockIds?.join(',') ?? '';
  useEffect(() => {
    const rootEl = root.current;
    if (!rootEl || !highlightKey) return;
    const ids = highlightKey.split(',');
    const targets = [...rootEl.querySelectorAll<HTMLElement>('[data-mark-block]')].filter((el) => ids.includes(el.dataset.markBlock ?? ''));
    // 컨닝 중에도 나머지를 흐리지 않는다 — 개념 전체가 보이고 그 항목만 비춘다 (사용자 2026-11-28, 예전 F5 "그 항목만"을 대신함)
    targets.forEach((el) => el.classList.add('quiz-peek-item'));
    return () => { targets.forEach((el) => el.classList.remove('quiz-peek-item')); };
  }, [highlightKey]);

  // 범위를 바꾸거나 과목을 나가면 쓰던 새 포스트잇 칸을 닫는다 (칸은 과목 밖 저장소에 있다). 펼친 포스트잇은 기억한 대로 둔다
  useEffect(() => () => endNoteDraft(), [scopeKey, snap.subject.id]);


  return (
    <div className={`read ${showNotes ? '' : 'notes-folded'} ${listen.playing ? 'listening' : ''} ${readOnly ? 'read-only' : ''}`} ref={root}>
      <header className="read-head">
        <h1>{title}</h1>
      </header>
      <UnitFlow nodes={snap.nodes} units={units} scopeId={scopeId}>{(unit) => (
        <UnitView unit={unit} snap={snap} urls={urls} stat={mastery.get(unit.node.id)} onListen={canListen ? listenFrom : null} notesMounted={notesMounted}
          active={activeUnitId === unit.node.id} onActiveUnit={onActiveUnit} />
      )}</UnitFlow>
      <PenTool root={root} extra={penExtra} snap={snap} />
      <PostitTool root={root} on={postitOn} onOff={onPostitOff ?? noop} onPostit={onActiveUnit} />
      <NoteAnchors root={root} subjectId={snap.subject.id} />
      <NoteBoard root={root} snap={snap} urls={urls} />
      {listen.node}
      {listen.jump}
    </div>
  );
}

/** 블록 하나(브릿지 또는 개념 Box)와 그 오른쪽 바깥 세로 도구 줄: ✏️ 고치기 · 🕘 버전 기록 (포스트잇은 문구 첫 글자 왼쪽 위 아이콘 — NoteBoard). 컨닝 중(읽기 전용)엔 도구 줄 없음.
 *  ✏️로 고친 블록엔 "내가 고침" 표시(누르면 🕘), 🕘 기록은 블록을 그대로 둔 채 그 아래에 연다 (12-13) */
function BlockFrame({ node, rev, part, subjectId, urls, onActive, onListen, withTitle = true, children }: {
  node: TreeNode; rev?: BlockRevision; part: 'bridge' | 'concept' | 'item' | 'supplement'; subjectId: Id; urls: Map<string, string>;
  /** ✏️에서 단원 제목도 고칠지 (v2 항목은 첫 항목에서만) */
  withTitle?: boolean;
  onActive: () => void; children: ReactNode;
  /** 🎧 이 블록부터 듣기 (읽을 글이 있을 때만) */
  onListen?: () => void;
}) {
  const { blankUnits, readOnly, mine } = useSubjectView();
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  // ✏️·🕘: 누구 과목이든 내 화면 글과 내 버전
  const canWrite = !!mine;
  const done = () => setMode('view');
  const toggleHistory = () => { onActive(); setMode((m) => (m === 'history' ? 'view' : 'history')); };
  // 빈칸(셀로판지 판): 시작한 범위의 단원만, 개념 · 항목의 핵심어(굵게 · 형광)만 판 색 글자로. 펫쌤 설명은 그대로
  const blank = !!rev && (part === 'item' || part === 'concept') && !!blankUnits?.has(node.id);
  const label = part === 'bridge' ? '설명' : part === 'supplement' ? '펫쌤 설명' : part === 'item' ? '항목' : '개념';
  // 펫쌤 설명은 글만 있는 블록이라 브릿지 편집칸(설명)으로 고친다
  const blocks = part === 'bridge' || part === 'supplement' ? { bridge: rev } : { concept: rev };
  // 내가 고친 글: 이 블록 글, 또는 개념 ✏️에서 함께 고치는 단원 제목 → "내가 고침" 표시
  const edited = !!rev && editedByMe(mine?.edited, { blockId: rev.blockId, nodeId: node.id, part, withTitle });
  // 이미 열어 둔 고치기 · 버전 기록은 컨닝(읽기 전용) 동안에도 닫지 않는다 — 쓰던 글이 날아가지 않게. 새로 여는 ✏️ · 🕘만 숨긴다
  if (rev && canWrite && mode === 'edit') return <UnitEdit node={node} {...blocks} withTitle={withTitle} subjectId={subjectId} assets={urls} onDone={done} />;
  const history = !!rev && canWrite && mode === 'history';
  return (
    <div className={`blk blk-${part}`}>
      <BlankContext.Provider value={blank}>{children}</BlankContext.Provider>
      {edited && (readOnly
        ? <span className="blk-mine">✏️ 내가 고침</span>
        : <button type="button" className="blk-mine" aria-pressed={history} onClick={toggleHistory}
            title="내가 고친 글이에요. 누르면 버전 기록을 봐요" aria-label={`${node.label} ${label}: 내가 고친 글, 버전 기록 ${history ? '닫기' : '열기'}`}>✏️ 내가 고침</button>)}
      {rev && !readOnly && (canWrite || onListen) && (
        <div className="unit-rail" aria-label={`${node.label} ${label} 도구`}>
          {canWrite && <button className="rail-edit" onClick={() => { onActive(); setMode('edit'); }} title={`${label} 고치기`} aria-label={`${node.label} ${label} 고치기`}><Pencil size={15} aria-hidden /></button>}
          {canWrite && <button className="rail-edit" onClick={toggleHistory} aria-pressed={history} title={`${label} 버전 기록`} aria-label={`${node.label} ${label} 버전 기록`}><History size={15} aria-hidden /></button>}
          {onListen && <button className="rail-play" onClick={() => { onActive(); onListen(); }} title="이 블록부터 듣기" aria-label={`${node.label} ${label}부터 듣기`}><Play size={15} aria-hidden /></button>}
        </div>
      )}
      {history && <UnitHistory node={node} {...blocks} withTitle={withTitle} subjectId={subjectId} assets={urls} onDone={done} />}
    </div>
  );
}

/** 단원 하나: 브릿지 → 개념 Box */
const UnitView = memo(function UnitView({ unit, snap, urls, stat, active, onActiveUnit, onListen, notesMounted }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; active: boolean;
  onActiveUnit: (id: Id) => void; notesMounted: boolean;
  /** 🎧 블록부터 듣기 */
  onListen?: ((blockId: Id) => void) | null;
}) {
  const faceOf = useFaceOf();
  const { node, bridge, concept } = unit;
  const { showSources } = useSubjectView();
  const onActive = () => onActiveUnit(node.id);
  const subjectId = snap.subject.id;
  const bridgeEl = notesMounted && bridge && (
        <BlockFrame node={node} rev={bridge} part="bridge" subjectId={subjectId} urls={urls} onActive={onActive}
          onListen={onListen && bridge.markdown.trim() ? () => onListen(bridge.blockId) : undefined}>
          <div className="read-bridge" data-bridge={node.id} data-pen-box="">
            <PetFace voice={faceOf(unit.blocks.bridge?.block)} size={32} />
            {bridge.markdown.trim() ? <div><ReadingPiece bridge rev={bridge} assets={snap.assets} materials={snap.materials} urls={urls} showSources={showSources} /></div> : <p className="muted ed-empty">설명이 비어 있어요. 오른쪽 ✏️로 적을 수 있어요.</p>}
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
    <ItemsBox unit={unit} snap={snap} urls={urls} stat={stat} onActive={onActive} onListen={onListen} notesMounted={notesMounted} />
  );
  return (
    <section className={`read-unit ${active ? 'active' : ''}`}>
      {bridgeEl}
      {notesEl || conceptEl}
    </section>
  );
});

/** 개념 Box: 그림이 맨 위, 그다음 요약. 어디서든 캡처를 Ctrl+V/끌어놓으면 그림이 더해진다 */
function ConceptBox({ node, concept, snap, urls, onActive }: {
  node: TreeNode; concept?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat;
  onActive: () => void;
}) {
  const subjectId = snap.subject.id;
  const { showSources } = useSubjectView();
  const add = useAddImageToBlock(subjectId, concept);
  return (
    <article className={`read-box ${add.over ? 'drop-over' : ''}`} data-unit={node.id} tabIndex={-1} onClick={onActive} {...add.handlers}>
      <header className="read-box-head">
        <UnitTitle node={node} excluded={concept && unitExclusion([concept.markdown])} />
      </header>
      {concept ? (
        <>
          <ReadingPiece rev={concept} assets={snap.assets} materials={snap.materials} urls={urls} concept showSources={showSources} />
          {snap.subject.name.trim() === '생명과학' && <WorkedExample rev={concept} materials={snap.materials} />}
          {add.busy && <p className="read-paste-hint" role="status">그림 올리는 중…</p>}
        </>
      ) : <p className="muted">아직 내용이 없어요.</p>}
    </article>
  );
}

/** 🐾 펫쌤 설명 하나 (항목 아래) */
function Supplement({ node, piece, snap, urls, onActive, onListen }: {
  node: TreeNode; piece: Piece; snap: SubjectSnapshot; urls: Map<string, string>; onActive: () => void; onListen?: ((blockId: Id) => void) | null;
}) {
  const { rev, block } = piece;
  const { showSources } = useSubjectView();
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
          <div><ReadingPiece rev={rev} assets={snap.assets} materials={snap.materials} urls={urls} showSources={showSources} /></div>
        </div>
      ) : (
      <div className={`read-supp ${emph ? 'emph' : ''}`}>
        <PetFace voice={faceOf(block)} size={32} />
        {emph && <span className="read-supp-tag" aria-label="수업 강조">⭐</span>}
        <div><p className="read-lec-head">{supplementLabel(block)}</p><ReadingPiece rev={rev} assets={snap.assets} materials={snap.materials} urls={urls} showSources={showSources} /></div>
      </div>
      )}
    </BlockFrame>
  );
}

/** "2026-10-30" → "10/30" */
const mmdd = (date?: string) => (date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : '');

/** v2 단원 카드: 제목 → 항목(▸)마다 [그림·본문·출처] → 그 항목의 펫쌤 설명 */
function ItemsBox({ unit, snap, urls, onActive, onListen, notesMounted }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; onActive: () => void; onListen?: ((blockId: Id) => void) | null; notesMounted: boolean;
}) {
  const { node, blocks } = unit;
  const { showSources } = useSubjectView();
  const subjectId = snap.subject.id;
  const add = useAddImageToBlock(subjectId, unit.concept);
  return (
    <article className={`read-box read-items ${add.over ? 'drop-over' : ''}`} data-unit={node.id} tabIndex={-1} onClick={onActive} {...add.handlers}>
      <header className="read-box-head">
        <UnitTitle node={node} excluded={unitExclusion(blocks.items.map((it) => it.rev.markdown))} />
      </header>
      {blocks.items.map((item, i) => (
        <Fragment key={item.block.id}>
          {/* 소주제(노트의 > 줄): 이 항목부터 다음 소주제까지를 묶는 문장 */}
          {item.block.note?.group && <p className="read-topic">{item.block.note.group}</p>}
          <BlockFrame node={node} rev={item.rev} part="item" subjectId={subjectId} urls={urls} onActive={onActive} withTitle={i === 0}>
            <div className="read-item">
              <ReadingPiece rev={item.rev} assets={snap.assets} materials={snap.materials} urls={urls} concept showSources={showSources} />
              {snap.subject.name.trim() === '생명과학' && <WorkedExample rev={item.rev} materials={snap.materials} />}
            </div>
          </BlockFrame>
          {notesMounted && item.supplements.map((p) => <Supplement key={p.block.id} node={node} piece={p} snap={snap} urls={urls} onActive={onActive} onListen={onListen} />)}
        </Fragment>
      ))}
      {notesMounted && blocks.looseSupplements.map((p) => <Supplement key={p.block.id} node={node} piece={p} snap={snap} urls={urls} onActive={onActive} onListen={onListen} />)}
      {add.busy && <p className="read-paste-hint" role="status">그림 올리는 중…</p>}
    </article>
  );
}
