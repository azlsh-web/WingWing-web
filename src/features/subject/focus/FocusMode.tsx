/**
 * 집중모드 — 내용 칸 전체가 계층형 마인드맵. 개념은 노드 안에 들어 있고, 문제는 눌렀을 때만 오른쪽 드로어로 뜬다.
 * 개념 · 문제집 화면과 따로 움직인다(index.tsx는 켜고 끄기만).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronRight, Maximize, Minus, PawPrint, Plus } from 'lucide-react';
import { ancestorsOf, lastResult } from '../../../core';
import type { Id, Quiz, SolveResult, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { NodeLabel } from '../../../ui';
import type { CelloColor } from '../cello/celloFilm';
import type { Unit } from '../notes/content';
import '../quiz/Workbook.css';
import { FocusHideContext } from './blankState';
import { assignQuizzes, buildChapterUnit, buildUnit, chapterOf, tally, TRAP_SEP, trapOf } from './build';
import { plain } from './chapter';
import { focusChapters, focusData } from './data';
import { FocusCard, QuizButton, Slot } from './FocusCard';
import { QuizPanel } from './QuizPanel';
import type { FocusNode } from './types';
import './focus.css';

export type FocusCommand = { id: Id | null; nonce: number };
type Stop = { key: string; title: string; unitId: Id; quizzes: Quiz[] };

const NARROW = '(max-width: 900px)';
const ZOOM_MIN = 0.4, ZOOM_MAX = 1.6;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

/** 처음 접어 둘 가지: 지금 장만 펼친다. 좁은 화면은 지금 단원만 */
function firstCollapsed(tree: TreeNode[], path: ReadonlySet<Id>, narrow: boolean): Set<Id> {
  const out = new Set<Id>();
  const walk = (nodes: TreeNode[], depth: number) => nodes.forEach((n) => {
    if (!path.has(n.id) && (depth === 0 || narrow)) out.add(n.id);
    walk(n.children, depth + 1);
  });
  walk(tree, 0);
  return out;
}

export default function FocusMode({ snap, tree, units, urls, activeUnitId, command, celloColor }: {
  snap: SubjectSnapshot;
  tree: TreeNode[];
  units: Unit[];
  urls: Map<string, string>;
  activeUnitId: Id | null;
  /** 목차에서 고른 곳 */
  command: FocusCommand;
  celloColor: CelloColor;
}) {
  const built = useMemo(() => units.map((unit) => {
    const chapter = chapterOf(unit, snap.nodes, snap.subject.name, focusChapters);
    return { unit, chapter, nodes: chapter ? buildChapterUnit(unit, chapter) : buildUnit(unit, snap.subject.name, focusData) };
  }).filter((u) => u.nodes.length), [units, snap.nodes, snap.subject.name]);
  const talks = useMemo(() => new Map(built.flatMap(({ chapter, nodes }) => (chapter && nodes.some((n) => n.talk) ? [[chapter.id, chapter.set.chapter] as const] : []))), [built]);
  const byUnit = useMemo(() => new Map(built.map((b) => [b.unit.node.id, b.nodes])), [built]);
  const quizMap = useMemo(() => assignQuizzes(built, snap.quizzes), [built, snap.quizzes]);
  const results = useMemo(() => {
    const out = new Map<Id, SolveResult>();
    // 푼 문제만 본다 — 문제가 천 개가 넘는다
    const solved = new Set(snap.attempts.map((a) => a.quizId));
    for (const q of snap.quizzes) if (solved.has(q.id)) { const r = lastResult(q, snap.attempts); if (r) out.set(q.id, r); }
    return out;
  }, [snap.quizzes, snap.attempts]);
  const stops = useMemo(() => built.flatMap(({ unit, nodes }): Stop[] => [
    ...nodes.map((n) => ({ key: n.id, title: n.title, unitId: unit.node.id, quizzes: quizMap.get(n.id) ?? [] })),
    { key: unit.node.id, title: unit.node.label, unitId: unit.node.id, quizzes: quizMap.get(unit.node.id) ?? [] },
  ].filter((s) => s.quizzes.length)), [built, quizMap]);
  const wrongIds = useMemo(() => [...new Set(stops.flatMap((s) => s.quizzes).filter((q) => results.get(q.id) === 'x').map((q) => q.id))], [stops, results]);

  const pathOf = useCallback((id: Id) => new Set([id, ...ancestorsOf(snap.nodes, id).map((n) => n.id)]), [snap.nodes]);
  const [collapsed, setCollapsed] = useState(() => {
    const start = activeUnitId ?? units[0]?.node.id;
    return firstCollapsed(tree, start ? pathOf(start) : new Set(), window.matchMedia(NARROW).matches);
  });
  const toggle = (id: Id) => setCollapsed((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });
  const [hide, setHide] = useState(false);
  const [round, setRound] = useState(0);
  const [zoom, setZoom] = useState(1);
  // wrong = 오답만 풀기를 누른 순간의 틀린 문제. 풀다가 맞혀도 목록에서 사라지지 않게 얼려 둔다
  const [drawer, setDrawer] = useState<{ key: string; wrong: ReadonlySet<Id> | null } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);

  // 펼친 가지가 그려진 다음에 옮긴다
  const [goal, setGoal] = useState<{ id: string; n: number } | null>(() => (activeUnitId ? { id: activeUnitId, n: 0 } : null));
  useEffect(() => {
    if (!goal) return;
    canvas.current?.querySelector(`[data-focus-id="${CSS.escape(goal.id)}"]`)?.scrollIntoView({ block: 'start', inline: 'nearest' });
  }, [goal]);
  const reveal = (targetId: string, branchId: Id) => {
    const path = pathOf(branchId);
    setCollapsed((prev) => ([...path].some((id) => prev.has(id)) ? new Set([...prev].filter((id) => !path.has(id))) : prev));
    setGoal((prev) => ({ id: targetId, n: (prev?.n ?? 0) + 1 }));
  };
  // 목차에서 고르면 그 가지를 펼쳐 옮긴다
  const [seen, setSeen] = useState(command.nonce);
  if (seen !== command.nonce) {
    setSeen(command.nonce);
    if (command.id) reveal(command.id, command.id);
    else setGoal((prev) => ({ id: 'root', n: (prev?.n ?? 0) + 1 }));
  }

  const shownStops = useMemo(() => {
    const wrong = drawer?.wrong;
    if (!wrong) return stops;
    // 한 문제가 여러 개념에 묶여 있어도 오답은 한 번만
    const left = new Set(wrong);
    return stops.map((s) => ({ ...s, quizzes: s.quizzes.filter((q) => left.delete(q.id)) })).filter((s) => s.quizzes.length);
  }, [drawer?.wrong, stops]);
  const at = drawer ? shownStops.findIndex((s) => s.key === drawer.key) : -1;
  const stop = at < 0 ? undefined : shownStops[at];
  const rememberOpener = () => { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; };
  const openQuiz = useCallback((key: string) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDrawer({ key, wrong: null });
  }, []);
  const openWrong = () => {
    const wrong = new Set(wrongIds);
    const first = stops.find((s) => s.quizzes.some((q) => wrong.has(q.id)));
    if (!first) return;
    rememberOpener();
    setDrawer({ key: first.key, wrong });
    reveal(first.key, first.unitId);
  };
  const goStop = (next: Stop) => { setDrawer((d) => d && { ...d, key: next.key }); reveal(next.key, next.unitId); };
  const drawerKey = drawer?.key;
  const closeDrawer = useCallback(() => {
    if (!drawerKey) return;
    setDrawer(null);
    // 마지막으로 풀던 개념의 문제 버튼으로 초점을 돌린다 — 바뀐 O · △ · X가 바로 거기 있다
    requestAnimationFrame(() => {
      const button = canvas.current?.querySelector<HTMLElement>(`[data-quiz-of="${CSS.escape(drawerKey)}"]`);
      (button ?? opener.current)?.focus({ preventScroll: true });
    });
  }, [drawerKey]);
  const look = (blockId: Id) => {
    for (const { unit, nodes } of built) {
      const node = nodes.find((n) => n.blockIds.includes(blockId));
      if (!node) continue;
      // 좁은 화면은 드로어가 마인드맵을 다 덮으니 닫고 보여 준다
      if (window.matchMedia(NARROW).matches) setDrawer(null);
      reveal(node.id, unit.node.id);
      return;
    }
  };

  // Ctrl+휠 확대 · 축소 (React의 onWheel은 passive라 브라우저 확대를 못 막는다)
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((z) => clampZoom(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  // 빈 자리를 마우스로 끌면 화면이 따라 움직인다. 짧게 누르면(허공) 드로어를 닫는다
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let from: { x: number; y: number; left: number; top: number } | null = null;
    let dragged = false;
    const down = (e: PointerEvent) => {
      dragged = false;
      if (e.button !== 0 || e.pointerType === 'touch' || !(e.target instanceof Element) || e.target.closest('.fm-card, .fm-label, button, a')) return;
      const box = el.getBoundingClientRect();
      if (e.clientX > box.left + el.clientWidth || e.clientY > box.top + el.clientHeight) return; // 스크롤바
      from = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!dragged && Math.hypot(dx, dy) < 5) return;
      dragged = true;
      el.classList.add('panning');
      el.scrollLeft = from.left - dx;
      el.scrollTop = from.top - dy;
    };
    const up = () => { from = null; el.classList.remove('panning'); };
    const click = (e: MouseEvent) => {
      if (dragged || !(e.target instanceof Element) || e.target.closest('button, a, [role="button"]') || window.getSelection()?.toString()) return;
      closeDrawer();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('click', click);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      up();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('click', click);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [closeDrawer]);

  // 맞춤: 펼친 마인드맵이 한 화면에 들어가는 가장 큰 배율. 배율에 따라 개념 열 수가 바뀌어 직접 재 본다
  const fit = () => {
    const el = canvas.current, inner = map.current;
    if (!el || !inner) return;
    let z = 1;
    while (z > ZOOM_MIN) {
      inner.style.zoom = String(z);
      if (inner.getBoundingClientRect().height <= el.clientHeight) break;
      z = clampZoom(z - 0.1);
    }
    inner.style.zoom = String(z);
    setZoom(z);
    el.scrollTop = 0;
    el.scrollLeft = 0;
  };

  const marksOf = (key: string) => {
    const quizzes = quizMap.get(key) ?? [];
    return { count: quizzes.length, ...tally(quizzes, results) };
  };
  const trapsOf = (key: string) => [...new Set((quizMap.get(key) ?? []).flatMap((q) => (results.get(q.id) === 'x' ? trapOf(q, snap.attempts) ?? [] : [])))].slice(0, 2).join(TRAP_SEP);
  const card = (n: FocusNode) => <FocusCard key={n.id} node={n} urls={urls} myTraps={trapsOf(n.id)} current={drawerKey === n.id} {...marksOf(n.id)} onOpen={openQuiz} />;

  const hasContent = (n: TreeNode): boolean => byUnit.has(n.id) || n.children.some(hasContent);
  const branch = (n: TreeNode, depth: number) => {
    const open = !collapsed.has(n.id);
    const nodes = byUnit.get(n.id);
    const talk = talks.get(n.id);
    return (
      <li key={n.id} className={`fm-branch d${depth}${nodes ? ' is-unit' : ''}${open ? '' : ' is-closed'}`}>
        <div className="fm-label" data-focus-id={n.id}>
          <button type="button" className="fm-label-btn" aria-expanded={open} onClick={() => toggle(n.id)}>
            <ChevronRight size={15} aria-hidden /><NodeLabel label={n.label} />
          </button>
          {nodes && <QuizButton id={n.id} {...marksOf(n.id)} onOpen={openQuiz} />}
        </div>
        {open && (nodes ? <div className="fm-cards">{nodes.map(card)}</div> : <ul className="fm-children">
          {talk && <li className="fm-talk"><Slot label="시작하며" icon={<PawPrint size={14} aria-hidden />} text={plain(talk.chapterIntro)} /></li>}
          {n.children.filter(hasContent).map((c) => branch(c, depth + 1))}
          {talk && <li className="fm-talk"><Slot label="마치며" icon={<PawPrint size={14} aria-hidden />} text={plain(talk.chapterOutro)} /></li>}
        </ul>)}
      </li>
    );
  };

  return (
    <FocusHideContext.Provider value={hide ? round : 0}>
      <section className="fm" aria-label="집중모드"
        style={{ '--fm-ink': `var(--cello-${celloColor})`, '--fm-film': `var(--cello-${celloColor}-film)`, '--fm-edge': `var(--cello-${celloColor}-edge)` } as CSSProperties}>
        <div className="fm-tools" role="group" aria-label="집중모드 도구">
          <button type="button" className="fm-tool" disabled={!wrongIds.length} onClick={openWrong}>오답만 풀기</button>
          <button type="button" className={`fm-tool${hide ? ' on' : ''}`} aria-pressed={hide} onClick={() => { setRound(round + 1); setHide(!hide); }}>
            <img src={hide ? '/icons/blank-on.svg' : '/icons/blank-off.svg'} alt="" /> 가리기
          </button>
          <span className="fm-zoom">
            <button type="button" className="fm-tool" aria-label="축소" title="축소" disabled={zoom <= ZOOM_MIN} onClick={() => setZoom(clampZoom(zoom - 0.1))}><Minus size={16} aria-hidden /></button>
            <button type="button" className="fm-tool" aria-label="한 화면에 맞추기" title="한 화면에 맞추기" onClick={fit}><Maximize size={16} aria-hidden /></button>
            <button type="button" className="fm-tool" aria-label="확대" title="확대" disabled={zoom >= ZOOM_MAX} onClick={() => setZoom(clampZoom(zoom + 0.1))}><Plus size={16} aria-hidden /></button>
          </span>
        </div>
        <div className="fm-canvas" ref={canvas} tabIndex={0} role="region" aria-label="마인드맵">
          <div className="fm-map" ref={map} style={{ zoom }}>
            <h1 className="fm-root" data-focus-id="root">{snap.subject.name}</h1>
            <ul className="fm-children is-top">{tree.filter(hasContent).map((n) => branch(n, 0))}</ul>
          </div>
        </div>
        {stop && <QuizPanel stopKey={stop.key} title={stop.title} quizzes={stop.quizzes} snap={snap} urls={urls}
          onPrev={at > 0 ? () => goStop(shownStops[at - 1]!) : undefined}
          onNext={at < shownStops.length - 1 ? () => goStop(shownStops[at + 1]!) : undefined}
          onClose={closeDrawer} onLook={look} />}
      </section>
    </FocusHideContext.Provider>
  );
}
