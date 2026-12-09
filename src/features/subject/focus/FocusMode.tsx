/**
 * 집중모드 — 내용 칸 전체가 계층형 마인드맵. 개념은 노드 안에 들어 있고, 문제는 눌렀을 때만 오른쪽 드로어로 뜬다.
 * 개념 · 문제집 화면과 따로 움직인다(index.tsx는 켜고 끄기만).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronRight, Crown, Gamepad2, Maximize, Minus, Plus } from 'lucide-react';
import { ancestorsOf, lastResult } from '../../../core';
import type { Id, Quiz, SolveResult, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { NodeLabel } from '../../../ui';
import type { CelloColor } from '../cello/celloFilm';
import type { Unit } from '../notes/content';
import '../quiz/Workbook.css';
import { FocusHideContext } from './blankState';
import { assignQuizzes, buildChapterUnit, buildUnit, chapterOf, stepCount, tally, TRAP_SEP, trapOf } from './build';
import { Chitak } from './Chitak';
import { focusChapters, focusData } from './data';
import { FocusBar, type Place } from './FocusBar';
import { FocusDock } from './FocusDock';
import { FocusCard, QuizButton } from './FocusCard';
import { QuizPanel } from './QuizPanel';
import { IrisCurtain } from './IrisCurtain';
import { useIrisTransition } from './useIrisTransition';
import { canonicalNodeId, resolveChapterBossBattle, resolveNodeBattle } from './battle/adapter';
import { BossBattleView } from './battle/BossBattleView';
import { MapleFocusMap } from './battle/MapleFocusMap';
import {
  loadBattleProgress,
  loadLastPlayedChapter,
  saveBattleClear,
  saveLastPlayedChapter,
  saveLootReview,
  saveNodeStudied,
} from './battle/storage';
import type { BattleSessionConfig } from './battle/types';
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

export default function FocusMode({ snap, tree, units, urls, activeUnitId, command, celloColor, tocOpen, onToc, onPlace, onExit, onReady }: {
  snap: SubjectSnapshot;
  tree: TreeNode[];
  units: Unit[];
  urls: Map<string, string>;
  activeUnitId: Id | null;
  /** 목차에서 고른 곳 */
  command: FocusCommand;
  celloColor: CelloColor;
  tocOpen: boolean;
  onToc: () => void;
  /** 보고 있는 단원 (목차가 그 줄을 켠다) */
  onPlace: (unitId: Id) => void;
  /** 게임기 버튼으로 연 탑뷰 탐험 맵을 닫을 때 집중모드 자체도 종료 */
  onExit?: () => void;
  /** 집중모드(또는 탑뷰 탐험 맵) 첫 렌더·이미지 준비 완료 신호 (진입 아이리스 동기화용) */
  onReady?: () => void;
}) {
  const built = useMemo(() => units.map((unit) => {
    const chapter = chapterOf(unit, snap.nodes, snap.subject.name, focusChapters);
    return { unit, chapter, nodes: chapter ? buildChapterUnit(unit, chapter) : buildUnit(unit, snap.subject.name, focusData) };
  }).filter((u) => u.nodes.length), [units, snap.nodes, snap.subject.name]);
  const talks = useMemo(() => new Map(built.flatMap(({ chapter, nodes }) => (chapter && nodes.some((n) => n.stepTalks) ? [[chapter.id, chapter.set.chapter] as const] : []))), [built]);
  const chapterNumByNode = useMemo(() => {
    const out = new Map<string, number>();
    for (const { chapter, nodes } of built) {
      if (!chapter) continue;
      for (const n of nodes) out.set(n.id, chapter.set.chapter.chapter);
    }
    return out;
  }, [built]);
  const chapterNodesByChapterId = useMemo(() => {
    const out = new Map<Id, FocusNode[]>();
    for (const { chapter, nodes } of built) {
      if (!chapter) continue;
      const list = out.get(chapter.id) ?? [];
      list.push(...nodes);
      out.set(chapter.id, list);
    }
    return out;
  }, [built]);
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
  const [battleProgress, setBattleProgress] = useState(() => loadBattleProgress());
  const [activeBattle, setActiveBattle] = useState<BattleSessionConfig | null>(null);
  const clearedSet = useMemo(() => new Set(battleProgress.clearedKeys), [battleProgress.clearedKeys]);
  // 게임기 버튼으로 진입 시 전용 챕터가 있으면 곧바로 탑뷰 탐험 맵을 띄운다 (마지막으로 머물던 챕터 우선 복원)
  const [mapleChapterId, setMapleChapterId] = useState<Id | null>(() => {
    if (talks.size === 0) return null;
    const savedChapter = loadLastPlayedChapter(activeUnitId);
    if (savedChapter !== null) {
      for (const [id, ch] of talks.entries()) {
        if (ch.chapter === savedChapter) return id;
      }
    }
    if (activeUnitId) {
      const hit = built.find((b) => b.unit.node.id === activeUnitId)?.chapter?.id;
      if (hit && talks.has(hit)) return hit;
    }
    return [...talks.keys()][0] ?? null;
  });
  const { phase: mapIris, origin: mapIrisOrigin, runTransition: runMapIris } = useIrisTransition();
  const mapReadyResolveRef = useRef<(() => void) | null>(null);
  const mapleChapterIdRef = useRef<Id | null>(mapleChapterId);
  useEffect(() => {
    mapleChapterIdRef.current = mapleChapterId;
  }, [mapleChapterId]);
  useEffect(() => () => {
    mapReadyResolveRef.current?.();
    mapReadyResolveRef.current = null;
  }, []);
  const handleMapReady = useCallback(() => {
    const resolve = mapReadyResolveRef.current;
    mapReadyResolveRef.current = null;
    resolve?.();
    onReady?.();
  }, [onReady]);
  const openMapleChapter = useCallback((chapterId: Id) => {
    if (!talks.has(chapterId) || chapterId === mapleChapterIdRef.current) return;
    let readyPromise: Promise<void> | undefined;
    runMapIris(
      () => {
        mapReadyResolveRef.current?.();
        readyPromise = new Promise<void>((resolve) => {
          mapReadyResolveRef.current = resolve;
        });
        setDrawer(null);
        setMapleChapterId(chapterId);
      },
      {
        ignoreWhileBusy: true,
        waitForReady: () => readyPromise ?? Promise.resolve(),
      },
    );
  }, [runMapIris, talks]);
  // 전용 탐험 맵이 없는 과목은 마인드맵 마운트 직후 진입 아이리스 준비 완료 신호를 보낸다
  useEffect(() => {
    if (mapleChapterId) return;
    onReady?.();
  }, [mapleChapterId, onReady]);
  useEffect(() => {
    if (!mapleChapterId) return;
    const ch = talks.get(mapleChapterId);
    if (ch) saveLastPlayedChapter(ch.chapter, activeUnitId);
  }, [mapleChapterId, talks, activeUnitId]);
  const handleStudyNode = useCallback((nodeId: string) => {
    setBattleProgress(saveNodeStudied(nodeId));
  }, []);
  const handleLootReview = useCallback((lootId: string) => {
    setBattleProgress(saveLootReview(lootId));
  }, []);
  const handleBattleVictory = useCallback((battleKey: string, maxCombo: number, lootId?: string, extraClearedKey?: string) => {
    setBattleProgress(saveBattleClear(battleKey, maxCombo, lootId, extraClearedKey));
  }, []);
  const opener = useRef<HTMLElement | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);

  // 펼친 가지가 그려진 다음에 옮긴다
  const [goal, setGoal] = useState<{ id: string; n: number; smooth?: boolean; step?: number } | null>(() => (activeUnitId ? { id: activeUnitId, n: 0 } : null));
  useEffect(() => {
    if (!goal) return;
    const el = canvas.current?.querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(goal.id)}"]`);
    const smooth = goal.smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = smooth ? 'smooth' : 'auto';
    const part = goal.step === undefined ? null : el?.querySelector(`[data-step="${goal.step}"]`);
    if (!el || !part) { el?.scrollIntoView({ block: 'start', inline: 'nearest', behavior }); return; }
    // 카드 머리를 위에 맞추되 지금 스텝이 화면에 다 들어와야 한다. 같은 노드 안이면 안 보일 때만 움직인다
    const view = canvas.current!.getBoundingClientRect(), gap = 12;
    const card = el.getBoundingClientRect(), box = part.getBoundingClientRect();
    const seen = box.top >= view.top + gap && box.bottom <= view.bottom - gap;
    if (seen && goal.step !== 0) return;
    const head = card.top - view.top - gap;
    const fits = box.bottom - head <= view.bottom - gap;
    canvas.current!.scrollBy({ top: fits && goal.step === 0 ? head : box.top < view.top + gap || box.height > view.height - 2 * gap ? box.top - view.top - gap : box.bottom - view.bottom + gap, behavior });
  }, [goal]);
  const reveal = useCallback((targetId: string, branchId: Id, smooth = false, toStep?: number) => {
    const path = pathOf(branchId);
    setCollapsed((prev) => ([...path].some((id) => prev.has(id)) ? new Set([...prev].filter((id) => !path.has(id))) : prev));
    setGoal((prev) => ({ id: targetId, n: (prev?.n ?? 0) + 1, smooth, step: toStep }));
  }, [pathOf]);
  // 다음 →: ① → ② → ③ → 함정 → 다음 노드의 ①. 장이 바뀌어도 이어지고, 접힌 가지는 펼친다
  const order = useMemo(() => built.flatMap(({ unit, nodes }) => nodes.map((n) => ({ id: n.id, unitId: unit.node.id, node: n, steps: stepCount(n) }))), [built]);
  // 전용 데이터가 하나도 없는 과목은 치탁 없이 예전 그대로
  const guided = talks.size > 0;
  const [step, setStep] = useState(() => ({ id: (order.find((o) => o.unitId === activeUnitId) ?? order[0])?.id ?? '', i: 0 }));
  const atOrder = Math.max(0, order.findIndex((o) => o.id === step.id));
  const now = order[atOrder];
  const goStep = useCallback((id: string, i: number) => {
    const to = order.find((o) => o.id === id);
    if (!to) return;
    setStep({ id, i });
    reveal(id, to.unitId, true, i);
  }, [order, reveal]);
  const goNode = (by: 1 | -1) => { const to = order[atOrder + by]; return to && (() => goStep(to.id, by > 0 ? 0 : to.steps - 1)); };
  const stepI = now ? Math.min(step.i, now.steps - 1) : 0;
  const onNext = now && stepI + 1 < now.steps ? () => goStep(now.id, stepI + 1) : goNode(1);
  const onPrev = now && stepI > 0 ? () => goStep(now.id, stepI - 1) : goNode(-1);
  // 목차 · 위쪽 줄로 옮기면 그 가지의 첫 노드부터
  const startAt = (branchId: Id) => { const first = order.find((o) => o.unitId === branchId || pathOf(o.unitId).has(branchId)); if (first) setStep({ id: first.id, i: 0 }); };
  const lastId = order.at(-1)?.id;
  // 목차에서 고르면 그 가지를 펼쳐 옮긴다
  const [seen, setSeen] = useState(command.nonce);
  if (seen !== command.nonce) {
    setSeen(command.nonce);
    if (command.id) { reveal(command.id, command.id); startAt(command.id); }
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
  const openNodeBattle = useCallback((n: FocusNode) => {
    const chNum = chapterNumByNode.get(n.id);
    const config = resolveNodeBattle(n, chNum, quizMap.get(n.id) ?? []);
    if (!config) return;
    setDrawer(null);
    setActiveBattle(config);
  }, [chapterNumByNode, quizMap]);
  const openChapterBattle = useCallback((chapterBranchId: Id, chNum: number, chTitle: string) => {
    const chNodes = chapterNodesByChapterId.get(chapterBranchId) ?? [];
    const fallbackQuizzes = chNodes.flatMap((n) => quizMap.get(n.id) ?? []);
    const config = resolveChapterBossBattle(chNum, chTitle, fallbackQuizzes);
    if (!config) return;
    setDrawer(null);
    setActiveBattle(config);
  }, [chapterNodesByChapterId, quizMap]);
  const card = (n: FocusNode) => {
    const chNum = chapterNumByNode.get(n.id);
    const hasBattle = resolveNodeBattle(n, chNum, quizMap.get(n.id) ?? []) !== null;
    return (
      <FocusCard
        key={n.id}
        node={n}
        urls={urls}
        myTraps={trapsOf(n.id)}
        current={drawerKey === n.id}
        {...marksOf(n.id)}
        onOpen={openQuiz}
        step={guided && now?.id === n.id ? stepI : -1}
        onStep={goStep}
        battle={hasBattle ? { cleared: clearedSet.has(`node:${canonicalNodeId(n.id)}`) || clearedSet.has(`node:${n.id}`), onStart: () => openNodeBattle(n) } : undefined}
      />
    );
  };

  // 위쪽 줄의 현재 위치: 스크롤 상자 맨 위를 지난 마지막 장 · 단원 이름
  const [place, setPlace] = useState<Id | null>(activeUnitId);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = el.getBoundingClientRect().top + 72;
      let at: string | undefined;
      for (const label of el.querySelectorAll<HTMLElement>('[data-place]')) {
        if (at && label.getBoundingClientRect().top > line) break;
        at = label.dataset.place;
      }
      if (at) setPlace(at);
    };
    const ask = () => { frame ||= requestAnimationFrame(measure); };
    ask();
    el.addEventListener('scroll', ask, { passive: true });
    const size = new ResizeObserver(ask);
    if (map.current) size.observe(map.current);
    return () => { cancelAnimationFrame(frame); el.removeEventListener('scroll', ask); size.disconnect(); };
  }, []);
  const placeUnit = built.find((b) => b.unit.node.id === place)?.unit.node;
  useEffect(() => { if (placeUnit) onPlace(placeUnit.id); }, [placeUnit, onPlace]);
  const chapterIdOf = useCallback((id: Id) => ancestorsOf(snap.nodes, id)[0]?.id ?? id, [snap.nodes]);
  const chapters = useMemo(() => {
    const out = new Map<Id, { place: Place; units: Place[]; last: string }>();
    const names = new Map(tree.map((n) => [n.id, n.label]));
    for (const { unit, nodes } of built) {
      const id = chapterIdOf(unit.node.id);
      const row = out.get(id) ?? { place: { id, label: names.get(id) ?? unit.node.label }, units: [], last: '' };
      row.units.push({ id: unit.node.id, label: unit.node.label });
      row.last = nodes.at(-1)!.id;
      out.set(id, row);
    }
    return out;
  }, [built, tree, chapterIdOf]);
  const here = place ? chapters.get(chapterIdOf(place)) : undefined;

  const hasContent = (n: TreeNode): boolean => byUnit.has(n.id) || n.children.some(hasContent);
  const branch = (n: TreeNode, depth: number) => {
    const open = !collapsed.has(n.id);
    const nodes = byUnit.get(n.id);
    const talk = talks.get(n.id);
    const chapterEnd = chapters.get(n.id)?.last;
    return (
      <li key={n.id} className={`fm-branch d${depth}${nodes ? ' is-unit' : ''}${open ? '' : ' is-closed'}`}>
        <div className="fm-label" data-focus-id={n.id} data-place={nodes || depth === 0 ? n.id : undefined}>
          <button type="button" className="fm-label-btn" aria-expanded={open} onClick={() => toggle(n.id)}>
            <ChevronRight size={15} aria-hidden /><NodeLabel label={n.label} />
          </button>
          {nodes && <QuizButton id={n.id} {...marksOf(n.id)} onOpen={openQuiz} />}
        </div>
        {open && (nodes ? <div className="fm-cards">{nodes.map(card)}</div> : <ul className="fm-children">
          {talk && <li className="fm-talk"><Chitak text={talk.chapterIntro} /></li>}
          {n.children.filter(hasContent).map((c) => branch(c, depth + 1))}
          {talk && <li className="fm-talk"><Chitak text={talk.chapterOutro} next={chapterEnd && chapterEnd !== lastId ? { label: '다음 장으로', onClick: () => { const to = order[order.findIndex((o) => o.id === chapterEnd) + 1]; if (to) goStep(to.id, 0); } } : undefined} /></li>}
          {talk && (() => {
            const chNodes = chapterNodesByChapterId.get(n.id) ?? [];
            const clearedCount = chNodes.filter((nd) => clearedSet.has(`node:${canonicalNodeId(nd.id)}`) || clearedSet.has(`node:${nd.id}`)).length;
            const finalCleared = clearedSet.has(`chapter:${talk.chapter}`);
            return (
              <li className="fm-talk">
                <div className="fm-chapter-boss-bar">
                  <div className="fm-chapter-boss-info">
                    <Crown size={18} aria-hidden />
                    <span>
                      <b>{talk.chapter}장 종합 결전</b> · 완료 {clearedCount} / {chNodes.length}
                      {finalCleared ? ' · ✔ 정복!' : ''}
                    </span>
                  </div>
                  <div className="fm-chapter-boss-actions">
                    <button type="button" className="fm-chapter-boss-btn" onClick={() => openChapterBattle(n.id, talk.chapter, talk.title)}>
                      <Crown size={15} aria-hidden /> {finalCleared ? '다시 도전' : '도전하기'}
                    </button>
                  </div>
                </div>
              </li>
            );
          })()}
        </ul>)}
      </li>
    );
  };

  return (
    <FocusHideContext.Provider value={hide ? round : 0}>
      <section className="fm" aria-label="집중모드"
        style={{ '--fm-ink': `var(--cello-${celloColor})`, '--fm-film': `var(--cello-${celloColor}-film)`, '--fm-edge': `var(--cello-${celloColor}-edge)` } as CSSProperties}>
        <div className="fm-top">
        <FocusBar chapters={[...chapters.values()].map((c) => c.place)} units={here?.units ?? []} chapter={here?.place} unit={placeUnit} tocOpen={tocOpen} onToc={onToc} onGo={(id) => { reveal(id, id); startAt(id); }} />
        <div className="fm-tools" role="group" aria-label="집중모드 도구">
          {talks.size > 0 && (
            <button
              type="button"
              className="fm-maple-toggle"
              onClick={() => {
                const currentChId = here?.place.id;
                const fallbackChId = [...talks.keys()][0];
                const target = currentChId && talks.has(currentChId) ? currentChId : fallbackChId;
                if (target) openMapleChapter(target);
              }}
            >
              <Gamepad2 size={15} aria-hidden /> 탑뷰 탐험 맵
            </button>
          )}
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
        </div>
        <div className="fm-canvas" ref={canvas} tabIndex={0} role="region" aria-label="마인드맵">
          <div className={`fm-map${guided ? ' is-guided' : ''}`} ref={map} style={{ zoom }}>
            <h1 className="fm-root" data-focus-id="root">{snap.subject.name}</h1>
            <ul className="fm-children is-top">{tree.filter(hasContent).map((n) => branch(n, 0))}</ul>
          </div>
        </div>
        {guided && now && <FocusDock stepKey={`${now.id}:${stepI}:${hide ? round : 0}`} title={now.node.title} talk={now.node.stepTalks?.[stepI]} bridge={stepI === now.steps - 1 ? now.node.next : undefined}
          onPrev={onPrev} onNext={onNext} paused={!!drawer || tocOpen || !!activeBattle || !!mapleChapterId} />}
        {stop && <QuizPanel stopKey={stop.key} title={stop.title} quizzes={stop.quizzes} snap={snap} urls={urls}
          onPrev={at > 0 ? () => goStop(shownStops[at - 1]!) : undefined}
          onNext={at < shownStops.length - 1 ? () => goStop(shownStops[at + 1]!) : undefined}
          onClose={closeDrawer} onLook={look} />}
        {mapleChapterId && (() => {
          const chData = talks.get(mapleChapterId);
          if (!chData) return null;
          const mapleUnits = built
            .filter((b) => b.chapter?.id === mapleChapterId)
            .map((b) => ({ unitId: b.unit.node.id, unitLabel: b.unit.node.label, nodes: b.nodes }));
          const allMapleChapters = [...talks.entries()].map(([id, c]) => ({
            id,
            chapterNumber: c.chapter,
            title: c.title,
          }));
          return (
            <MapleFocusMap
              chapterNumber={chData.chapter}
              chapterTitle={chData.title}
              units={mapleUnits}
              urls={urls}
              materials={snap.materials}
              assets={snap.assets}
              quizMap={quizMap}
              progress={battleProgress}
              chapters={allMapleChapters}
              onSwitchChapter={openMapleChapter}
              onStudyNode={handleStudyNode}
              onLootReview={handleLootReview}
              onVictory={handleBattleVictory}
              onReady={handleMapReady}
              onClose={() => {
                if (onExit) onExit();
                else runMapIris(() => setMapleChapterId(null), { ignoreWhileBusy: true });
              }}
            />
          );
        })()}
        {activeBattle && (
          <BossBattleView
            key={activeBattle.battleKey}
            config={activeBattle}
            onVictory={handleBattleVictory}
            onClose={() => setActiveBattle(null)}
          />
        )}
        <IrisCurtain phase={mapIris} origin={mapIrisOrigin} zIndex={130} />
      </section>
    </FocusHideContext.Provider>
  );
}
