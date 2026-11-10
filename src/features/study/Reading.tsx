/**
 * 2열 본문: 테두리 없는 구어체 브릿지 ↔ 카드형 요약 개념 Box(그림 먼저)가 번갈아 이어지는 한 흐름.
 * TTS는 브릿지만 이어 읽는다.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { History, Pencil, Play, Square } from 'lucide-react';
import type { BlockRevision, Id, MasteryStat, SubjectSnapshot, TreeNode } from '../../types/schema';
import { Button, Markdown, MasteryRing, stripCites } from '../../ui';

import type { Unit } from './content';
import { UnitEdit, UnitHistory, UnitTitle } from './Edit';
import { MediaList, useAddImageToBlock } from './images';
import { PenTool } from './PenTool';

/** mediaKeys로 위에 먼저 보여 준 그림은 본문에서 한 번 더 그리지 않는다 */
function stripShown(markdown: string, keys: string[]) {
  if (!keys.length) return markdown;
  return markdown.replace(/!\[[^\]]*\]\(fig:([A-Za-z0-9_-]+)\)/g, (m, key: string) => (keys.includes(key) ? '' : m));
}

/** 읽어 줄 글: 마크다운 기호와 그림을 뺀다 */
function speakable(markdown: string) {
  // 출처 표시·수식 기호($, \rightarrow 같은 명령)는 소리로 읽지 않는다
  return stripCites(markdown).replace(/\\(?:rightarrow|to|Rightarrow)\b/g, ' ').replace(/\\[a-zA-Z]+/g, ' ').replace(/[$^{}]/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_`~=|-]+/g, ' ').replace(/\s+/g, ' ').trim();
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
};

export function Reading({ snap, units, title, mastery, urls, activeUnitId, focusUnitId, onActiveUnit, renderSide }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [speaking, setSpeaking] = useState<Id | null>(null);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  // 이어 듣기: 단원마다 브릿지 → 개념 구어체(숨김) 순서. 개념 Box(개조식)는 읽지 않는다
  const lines = units.flatMap((u) => [u.bridge?.markdown, u.speech?.markdown].filter((t): t is string => !!t?.trim()).map((t) => ({ node: u.node, text: t })));
  const bridges = lines;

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

  useEffect(() => () => { if (canSpeak) window.speechSynthesis.cancel(); }, [canSpeak]);

  function play() {
    const synth = window.speechSynthesis;
    synth.cancel();
    bridges.forEach((u, i) => {
      const utter = new SpeechSynthesisUtterance(speakable(u.text));
      utter.lang = 'ko-KR';
      utter.onstart = () => { setSpeaking(u.node.id); root.current?.querySelector(`[data-bridge="${u.node.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      if (i === bridges.length - 1) utter.onend = () => setSpeaking(null);
      synth.speak(utter);
    });
  }
  function stop() { window.speechSynthesis.cancel(); setSpeaking(null); }

  const row = (key: string, main: ReactNode, side: ReactNode) => renderSide
    ? <div className="read-row" key={key}><div className="read-main">{main}</div><div className="read-side">{side}</div></div>
    : <Fragment key={key}>{main}</Fragment>;

  return (
    <div className={`read ${renderSide ? 'with-side' : ''}`} ref={root}>
      {/* 3열을 나란히 그릴 때는 한 줄 = [2열 내용 | 3열 자리] */}
      {row('head', (
        <header className="read-head">
          <h1>{title}</h1>
          {canSpeak && bridges.length > 0 && (speaking
            ? <Button size="small" onClick={stop}><Square size={13} aria-hidden />멈춤</Button>
            : <Button size="small" onClick={play} title="설명과 개념을 구어체로 이어 읽어요"><Play size={13} aria-hidden />이어 듣기</Button>)}
        </header>
      ), null)}
      {units.map((u) => (
        <UnitView key={u.node.id} unit={u} snap={snap} urls={urls} stat={mastery.get(u.node.id)}
          active={activeUnitId === u.node.id} speaking={speaking === u.node.id} onActive={() => onActiveUnit(u.node.id)}
          side={renderSide ? renderSide(u.node) ?? null : undefined} />
      ))}
      {renderSide && row('tail', <div className="read-tail" />, null)}
      <PenTool root={root} snap={snap} onPostit={onActiveUnit} />
    </div>
  );
}

/** 블록 하나(브릿지 또는 개념 Box)와 그 오른쪽 바깥 세로 도구 줄: ✏️ 고치기 · 🕘 버전 기록 (포스트잇은 3열에서) */
function BlockFrame({ node, rev, part, subjectId, urls, onActive, children }: {
  node: TreeNode; rev?: BlockRevision; part: 'bridge' | 'concept'; subjectId: Id; urls: Map<string, string>;
  onActive: () => void; children: ReactNode;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const done = () => setMode('view');
  const label = part === 'bridge' ? '설명' : '개념';
  const blocks = part === 'bridge' ? { bridge: rev } : { concept: rev };
  if (rev && mode === 'edit') return <UnitEdit node={node} {...blocks} subjectId={subjectId} assets={urls} onDone={done} />;
  if (rev && mode === 'history') return <UnitHistory node={node} {...blocks} subjectId={subjectId} assets={urls} onDone={done} />;
  return (
    <div className={`blk blk-${part}`}>
      {children}
      {rev && (
        <div className="unit-rail" aria-label={`${node.label} ${label} 도구`}>
          <button onClick={() => { onActive(); setMode('edit'); }} title={`${label} 고치기`} aria-label={`${node.label} ${label} 고치기`}><Pencil size={15} aria-hidden /></button>
          <button onClick={() => { onActive(); setMode('history'); }} title={`${label} 버전 기록`} aria-label={`${node.label} ${label} 버전 기록`}><History size={15} aria-hidden /></button>
        </div>
      )}
    </div>
  );
}

/** 단원 하나: 브릿지 → 개념 Box */
function UnitView({ unit, snap, urls, stat, active, speaking, onActive, side }: {
  unit: Unit; snap: SubjectSnapshot; urls: Map<string, string>; stat?: MasteryStat; active: boolean; speaking: boolean;
  onActive: () => void;
  /** 3열 자리에 그릴 것(포스트잇). 있으면 [브릿지 | 빈칸] / [개념 Box | 포스트잇] 두 줄로 놓아 개념 Box 옆에 맞춘다 */
  side?: ReactNode;
}) {
  const { node, bridge, concept } = unit;
  const subjectId = snap.subject.id;
  const bridgeEl = bridge && (
        <BlockFrame node={node} rev={bridge} part="bridge" subjectId={subjectId} urls={urls} onActive={onActive}>
          <div className={`read-bridge ${speaking ? 'speaking' : ''}`} data-bridge={node.id}>
            {bridge.markdown.trim() ? <div data-mark-block={bridge.blockId}><Markdown markdown={stripShown(bridge.markdown, bridge.mediaKeys)} resolveAsset={(k) => urls.get(k)} /></div> : <p className="muted ed-empty">설명이 비어 있어요. 오른쪽 ✏️로 적을 수 있어요.</p>}
          </div>
        </BlockFrame>
  );
  const conceptEl = (
      <BlockFrame node={node} rev={concept} part="concept" subjectId={subjectId} urls={urls} onActive={onActive}>
        <ConceptBox node={node} concept={concept} snap={snap} urls={urls} stat={stat} onActive={onActive} />
      </BlockFrame>
  );
  if (side !== undefined) {
    return (
      <section className={`read-unit with-side ${active ? 'active' : ''}`}>
        {bridgeEl && <><div className="read-main">{bridgeEl}</div><div className="read-side" /></>}
        <div className="read-main">{conceptEl}</div>
        <div className="read-side">{side}</div>
      </section>
    );
  }
  return (
    <section className={`read-unit ${active ? 'active' : ''}`}>
      {bridgeEl}
      {conceptEl}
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
