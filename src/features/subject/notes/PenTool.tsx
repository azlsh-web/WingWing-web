import { useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Eraser, Highlighter, PenLine, StickyNote, Underline } from 'lucide-react';
import { useMarks } from '../../../data/DataProvider';
import type { Id, MarkColor, MarkStyle, NotePlace, SubjectSnapshot, TextMark } from '../../../types/schema';
import { preloadEditor, useToast } from '../../../ui';
import { startNoteDraft } from './noteStore';
import { toPlace } from './noteLayout';
import { measureUnits, zoomOf } from './noteUnits';
import { PenPop, type PenPopAt } from './PenPop';
import { isTap, onUnderline, watchTaps, type Press } from './noteTap';
import { useSubjectView } from './view';
import { PEN_COLORS, PEN_COLOR_LABEL, PEN_STYLES, PEN_TEXT, highlightName, leftovers, markKey, markTarget, occurrenceAt, penCaret, penSpans, rangeFor, spanOf, textNodes, trimSpan } from './pen';
import './PenTool.css';

type Tool = MarkStyle | 'note' | 'erase';
const TOOLS = [
  { id: 'underline', label: '밑줄', icon: Underline, cursor: PenLine },
  { id: 'highlight', label: '형광펜', icon: Highlighter, cursor: Highlighter },
  { id: 'note', label: '포스트잇', icon: StickyNote, cursor: StickyNote },
  { id: 'erase', label: '지우개', icon: Eraser, cursor: Eraser },
] as const;
const COLOR_KEY = 'wingwing:pen-color';
const PREVIEW = 'pen-preview';
// 펜을 쓰는 상자: 개념 Box(단원), Box 밖 글(브릿지)은 data-pen-box. 문제집 단원도 .read-box라 문제 카드가 그 안에 든다
const BOX = '.read-box[data-unit], [data-pen-box]';
const CONTROLS = 'button, a[href], input, textarea, select, label, summary, [contenteditable], .unit-rail, .note-layer, .unit-edit';
const MAX_QUOTE = 2000;
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
const isPaint = (tool: Tool | null): tool is MarkStyle => tool === 'highlight' || tool === 'underline';
const pressAt = (e: PointerEvent): Press => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });

function savedColor(): MarkColor {
  try {
    const color = localStorage.getItem(COLOR_KEY);
    return PEN_COLORS.find((c) => c === color) ?? 'yellow';
  } catch { return 'yellow'; }
}

/** 누른 곳이 버튼 같은 조작 안이면 펜을 쓰지 않는다 — 단, 펜 글이 그 조작 안에 들어 있으면(문제 선지 버튼) 글로 본다 */
function onControl(target: Element) {
  const control = target.closest(CONTROLS);
  const text = target.closest(PEN_TEXT);
  return !!control && !(text && control.contains(text));
}

/** 글 안의 이 점에 포스트잇 문구(점선 밑줄)가 있나 — 그 누르기는 포스트잇이 받는다 */
function onNoteAnchor(x: number, y: number) {
  return canPaint() && [...CSS.highlights].some(([name, ranges]) => name.startsWith('note-anchor-')
    && [...ranges].some((r) => r instanceof Range && onUnderline(r.getClientRects(), x, y)));
}

/** 셀로판지 판 위인가 — 판 위의 누르기 · 끌기는 판이 받는다 */
function onFilm(root: Element, x: number, y: number) {
  const film = root.closest('.subject-grid')?.querySelector('.cello-panel')?.getBoundingClientRect();
  return !!film && x >= film.left && x <= film.right && y >= film.top && y <= film.bottom;
}

/** 한 표시의 길이 상한을 넘는 드래그는 문자를 자르지 않고 나눠 저장한다. */
function markInputs(text: string, start: number, end: number) {
  const parts: Pick<TextMark, 'quote' | 'occurrence'>[] = [];
  for (let from = start; from < end;) {
    let to = Math.min(from + MAX_QUOTE, end);
    if (to < end && /[\uDC00-\uDFFF]/.test(text[to]!)) to--;
    const span = trimSpan(text, from, to);
    if (span.start < span.end) {
      const quote = text.slice(span.start, span.end);
      parts.push({ quote, occurrence: occurrenceAt(text, quote, span.start) });
    }
    from = to;
  }
  return parts;
}

type Gesture = {
  id: number;
  box: HTMLElement;
  down: Press;
  /** 포스트잇: 누른 점의 놓은 자리 (누른 순간에 잰다 — 누르는 사이 본문이 움직여도 그 점) */
  notePlace?: NotePlace;
  from: ReturnType<typeof penCaret>;
  moved: boolean;
  erased: Set<Id>;
};

export function PenTool({ root, extra, noNote = false, snap, host, onPostit }: {
  root: RefObject<HTMLElement | null>;
  /** 개념 밖에서도 펜을 쓰는 곳 (📒 문제집). 칠하기·지우기만, 포스트잇은 개념에만 */
  extra?: HTMLElement | null;
  /** 포스트잇 도구를 못 쓰는 때 (문제집을 보는 중) */
  noNote?: boolean;
  snap: SubjectSnapshot; host?: HTMLElement | null; onPostit: (nodeId: Id) => void;
}) {
  const subjectId = snap.subject.id;
  const { marks, replace, remove } = useMarks(subjectId);
  const marksByBlock = useMemo(() => {
    const byBlock = new Map<string, TextMark[]>();
    for (const mark of marks) {
      const key = markKey(mark);
      const list = byBlock.get(key);
      if (list) list.push(mark);
      else byBlock.set(key, [mark]);
    }
    return byBlock;
  }, [marks]);
  const toast = useToast();
  const { canEdit, readOnly } = useSubjectView();
  const paintAllowed = canPaint() && (canEdit === true || snap.subject.penEnabled === true);
  const [tool, setTool] = useState<Tool | null>(null);
  const [color, setColor] = useState(savedColor);
  const [palette, setPalette] = useState(false);
  const paletteId = useId();
  const bar = useRef<HTMLDivElement>(null);
  const colorButton = useRef<HTMLButtonElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const active = !host || readOnly || (isPaint(tool) && !paintAllowed) || (tool === 'note' && noNote) ? null : tool;
  const selected = TOOLS.find(({ id }) => id === active);
  const CursorIcon = selected?.cursor;

  // 포스트잇을 고르면 입력칸(편집기)을 미리 받아 둔다 — 처음 누를 때 1초 넘게 늦게 떴다
  useEffect(() => { if (active === 'note') preloadEditor(); }, [active]);

  useEffect(() => {
    const els = [root.current, extra].filter((x): x is HTMLElement => !!x);
    if (!active) return;
    els.forEach((el) => el.setAttribute('data-pen-color', color));
    return () => { els.forEach((el) => el.removeAttribute('data-pen-color')); };
  }, [active, color, root, extra]);

  useEffect(() => {
    const els = [root.current, extra].filter((x): x is HTMLElement => !!x);
    if (!els.length || !canPaint()) return;
    if (!marksByBlock.size) {
      for (const s of PEN_STYLES) for (const c of PEN_COLORS) CSS.highlights.delete(highlightName(s, c));
      return;
    }
    let frame = 0;
    const paint = () => {
      frame = 0;
      const groups = new Map<string, Range[]>();
      for (const [key, list] of marksByBlock) {
        const sel = `[data-mark-block="${CSS.escape(key)}"]`;
        const block = els[0]?.querySelector(sel) ?? els[1]?.querySelector(sel);
        if (!block) continue;
        const nodes = textNodes(block);
        const text = nodes.map((node) => node.data).join('');
        for (const mark of list) {
          const span = spanOf(text, mark);
          const range = span && rangeFor(nodes, span.start, span.end);
          if (!range) continue;
          const name = highlightName(mark.style, mark.color);
          const ranges = groups.get(name);
          if (ranges) ranges.push(range);
          else groups.set(name, [range]);
        }
      }
      for (const style of PEN_STYLES) for (const color of PEN_COLORS) {
        const name = highlightName(style, color);
        const ranges = groups.get(name);
        if (ranges) CSS.highlights.set(name, new Highlight(...ranges));
        else CSS.highlights.delete(name);
      }
    };
    const schedule = () => { frame ||= requestAnimationFrame(paint); };
    schedule();
    // 포스트잇 편집기처럼 본문 밖에서 바뀐 DOM 때문에 모든 표시를 다시 찾지 않는다.
    const isMarkedBlock = (el: Element | null) => !!el && marksByBlock.has(el.getAttribute('data-mark-block') ?? '');
    const hasMarkedBlock = (node: Node) => node instanceof Element &&
      (isMarkedBlock(node) || Array.from(node.querySelectorAll('[data-mark-block]')).some(isMarkedBlock));
    const observer = new MutationObserver((changes) => {
      if (changes.some(({ target, addedNodes, removedNodes }) => {
        const el = target instanceof Element ? target : target.parentElement;
        return isMarkedBlock(el?.closest('[data-mark-block]') ?? null) ||
          Array.from(addedNodes).some(hasMarkedBlock) || Array.from(removedNodes).some(hasMarkedBlock);
      })) schedule();
    });
    els.forEach((el) => observer.observe(el, { subtree: true, childList: true, characterData: true }));
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [root, extra, marksByBlock]);

  useEffect(() => () => {
    if (canPaint()) for (const s of PEN_STYLES) for (const c of PEN_COLORS) CSS.highlights.delete(highlightName(s, c));
  }, []);

  useEffect(() => {
    if (!host || readOnly) return;
    function onDown(e: PointerEvent) {
      if (!bar.current?.contains(e.target as Node)) setPalette(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (palette) {
        setPalette(false);
        colorButton.current?.focus();
      } else {
        setTool(null);
      }
    }
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [host, palette, readOnly]);

  const [pop, setPop] = useState<PenPopAt | null>(null);
  const closePop = useCallback(() => setPop(null), []);

  const paintStroke = useEffectEvent(async (style: MarkStyle, spans: ReturnType<typeof penSpans>) => {
    const removed: Id[] = [];
    const inputs = spans.flatMap((span) => {
      const base = { subjectId, ...markTarget(span.key), style };
      const kept = (marksByBlock.get(span.key) ?? []).flatMap((m) => {
        if (m.style !== style) return [];
        const old = spanOf(span.text, m);
        if (!old || old.start >= span.end || span.start >= old.end) return [];
        removed.push(m.id);
        return leftovers(span.text, old, span).map((part) => ({ ...base, ...part, color: m.color }));
      });
      return [...kept, ...markInputs(span.text, span.start, span.end).map((part) => ({ ...base, ...part, color }))];
    });
    if (!inputs.length) return;
    try { await replace(removed, inputs); }
    catch (error) { toast(error instanceof Error ? error.message : '표시하지 못했어요.', 'error'); }
  });

  const marksAt = useEffectEvent((block: HTMLElement, x: number, y: number, erased?: Set<Id>) => {
    const list = marksByBlock.get(block.dataset.markBlock ?? '');
    if (!list?.length || list.every((mark) => erased?.has(mark.id))) return [];
    const nodes = textNodes(block);
    const text = nodes.map((node) => node.data).join('');
    return list.filter((m) => {
      if (erased?.has(m.id)) return false;
      const span = spanOf(text, m);
      const range = span && rangeFor(nodes, span.start, span.end);
      return range && Array.from(range.getClientRects()).some((r) =>
        r.left <= x && x <= r.right && r.top <= y && y <= r.bottom + (m.style === 'underline' ? 3 : 0));
    });
  });

  // 달아 둔 표시를 짧게 누르면 그 자리에 작은 펜툴이 뜬다(도구를 안 들었거나 밑줄 · 형광펜을 들었을 때).
  // 포스트잇 · 지우개를 들었으면 그 도구가, 아직 안 푼 문제 선지면 답 고르기가 먼저다.
  const marksOnTap = useEffectEvent((x: number, y: number, target: Element) => {
    const el = root.current;
    const block = target.closest<HTMLElement>('[data-mark-block]');
    if (!el || readOnly || !block || !marksByBlock.has(block.dataset.markBlock ?? '') || active === 'note' || active === 'erase') return null;
    if (!el.contains(block) && !extra?.contains(block)) return null;
    const control = target.closest(CONTROLS);
    const answered = control instanceof HTMLButtonElement && control.disabled;
    if (control && !(control.contains(block) && (answered || isPaint(active)))) return null;
    if (onFilm(el, x, y) || (!active && onNoteAnchor(x, y))) return null;
    const hit = marksAt(block, x, y);
    return hit.length ? { block, hit } : null;
  });
  const openPop = useEffectEvent((x: number, y: number, target: Element) => {
    const found = marksOnTap(x, y, target);
    // 겹쳐 있으면 나중에 칠한 것
    const mark = found?.hit.at(-1);
    if (!found || !mark) return;
    const nodes = textNodes(found.block);
    const span = spanOf(nodes.map((n) => n.data).join(''), mark);
    const line = span && Array.from(rangeFor(nodes, span.start, span.end)?.getClientRects() ?? [])
      .find((r) => r.top <= y && y <= r.bottom + 3 && r.left <= x && x <= r.right);
    if (line) setPop({ key: markKey(mark), quote: mark.quote, occurrence: mark.occurrence, style: mark.style, color: mark.color, x, top: line.top, bottom: line.bottom });
  });
  useEffect(() => watchTaps(({ x, y, target }) => openPop(x, y, target)), []);

  // 누를 수 있다는 손 모양 — 화면 한 장마다 한 번, 마우스만
  useEffect(() => {
    let frame = 0;
    let last: PointerEvent | null = null;
    let over: HTMLElement | null = null;
    const set = (block: HTMLElement | null) => {
      if (over === block) return;
      over?.removeAttribute('data-pen-over');
      block?.setAttribute('data-pen-over', '');
      over = block;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        set(last && last.buttons === 0 && last.target instanceof Element ? marksOnTap(last.clientX, last.clientY, last.target)?.block ?? null : null);
      });
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    return () => { cancelAnimationFrame(frame); set(null); document.removeEventListener('pointermove', onMove); };
  }, []);

  /** 지금 떠 있는 자리의 표시. 바꾸면 id가 새로 생기니 매번 자리로 찾는다 */
  const popMark = () => pop && marks.findLast((m) => markKey(m) === pop.key && m.quote === pop.quote && m.occurrence === pop.occurrence && m.style === pop.style);
  const changePop = async (style: MarkStyle, c: MarkColor) => {
    const mark = popMark();
    if (!pop || !mark || (mark.style === style && mark.color === c)) return;
    const sel = `[data-mark-block="${CSS.escape(pop.key)}"]`;
    const block = root.current?.querySelector(sel) ?? extra?.querySelector(sel);
    const text = block ? textNodes(block).map((n) => n.data).join('') : '';
    const span = spanOf(text, mark);
    if (!span) { closePop(); return; }
    const base = { subjectId, ...markTarget(pop.key), style };
    const removed = [mark.id];
    // 같은 종류가 겹쳐 있으면 겹친 곳만 덮고, 앞뒤는 예전 색으로 남긴다
    const kept = marks.flatMap((m) => {
      const old = m.id !== mark.id && markKey(m) === pop.key && m.style === style ? spanOf(text, m) : null;
      if (!old || old.start >= span.end || span.start >= old.end) return [];
      removed.push(m.id);
      return leftovers(text, old, span).map((part) => ({ ...base, ...part, color: m.color }));
    });
    setPop({ ...pop, style, color: c });
    try { await replace(removed, [...kept, { ...base, quote: mark.quote, occurrence: mark.occurrence, color: c }]); }
    catch (error) { closePop(); toast(error instanceof Error ? error.message : '바꾸지 못했어요.', 'error'); }
  };
  const erasePop = async () => {
    const mark = popMark();
    closePop();
    if (!mark) return;
    try { await remove([mark.id]); }
    catch (error) { toast(error instanceof Error ? error.message : '지우지 못했어요.', 'error'); }
  };

  const erase = useEffectEvent(async (ids: Set<Id>) => {
    if (!ids.size) return;
    try { await remove([...ids]); }
    catch (error) { toast(error instanceof Error ? error.message : '지우지 못했어요.', 'error'); }
  });

  const addPostit = useEffectEvent((place: NotePlace) => {
    startNoteDraft({ nodeId: place.node, color, place });
    onPostit(place.node);
  });

  useEffect(() => {
    const el = root.current;
    const pointer = cursor.current;
    if (!el || !pointer || !active) return;
    const els = [el, extra].filter((x): x is HTMLElement => !!x);
    els.forEach((x) => x.setAttribute('data-pen-mode', active));
    let hoverBox: HTMLElement | null = null;
    let gesture: Gesture | null = null;
    let noteFrame = 0;
    let lastPreview: ReturnType<typeof penCaret> = null;
    const finishGesture = () => {
      gesture?.box.removeAttribute('data-no-theme-play');
      gesture = null;
    };

    const boxOf = (target: Element | null) => {
      const box = target?.closest<HTMLElement>(BOX);
      return box && target && els.some((x) => x.contains(box)) && !onControl(target) ? box : null;
    };
    /** 포스트잇은 개념 칸 어디든(단원 상자 사이·옆 여백도) — 버튼·포스트잇 위와 스크롤바는 빼고 */
    const pane = el.closest<HTMLElement>('.col-2');
    const noteZone = (x: number, y: number, target: Element | null) => {
      if (!pane || !target || !pane.contains(target) || target.closest(CONTROLS) || onFilm(el, x, y)) return null;
      const r = pane.getBoundingClientRect();
      return x < r.left + pane.clientLeft + pane.clientWidth && y < r.top + pane.clientTop + pane.clientHeight ? pane : null;
    };
    const boxAt = (x: number, y: number, target: Element | null) => {
      if (active === 'note') return noteZone(x, y, target);
      const box = boxOf(target);
      return box && !onFilm(el, x, y) ? box : null;
    };
    const updateCursor = (box: HTMLElement | null, e?: PointerEvent, ready = false) => {
      if (hoverBox !== box) {
        hoverBox?.removeAttribute('data-pen-hover');
        box?.setAttribute('data-pen-hover', '');
        hoverBox = box;
      }
      if (pointer.hidden === !!box) pointer.hidden = !box;
      if (box && e) {
        pointer.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        if (pointer.dataset.ready !== String(ready)) pointer.dataset.ready = String(ready);
      }
    };
    const clearPreview = () => {
      if (!lastPreview) return;
      lastPreview = null;
      CSS.highlights.delete(PREVIEW);
    };
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || !(e.target instanceof Element)) return;
      const box = boxAt(e.clientX, e.clientY, e.target);
      if (!box) return;
      const block = e.target.closest<HTMLElement>(PEN_TEXT);
      const from = isPaint(active) && block ? penCaret(block, e.clientX, e.clientY, true) : null;
      if (isPaint(active) && !from) return;
      if (active === 'erase' && !block) return;
      const down = pressAt(e);
      const base = active === 'note' ? el.getBoundingClientRect() : null;
      // 누른 점(화면 px)을 본문 px로 — 글자 크기 zoom이 걸린 본문 기준으로 잰 단원 자리와 같은 단위로 맞춘다
      const z = base ? zoomOf(el) : 1;
      const notePlace = base ? toPlace({ x: (down.x - base.left) / z, y: (down.y - base.top) / z }, measureUnits(el, base, z)) ?? undefined : undefined;
      // 박스가 포커스를 받아 스크롤되거나 이미 열어 둔 입력창을 가리지 않게 한다.
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      finishGesture();
      clearPreview();
      box.setAttribute('data-no-theme-play', '');
      gesture = { id: e.pointerId, box, down, notePlace, from, moved: false, erased: new Set() };
      if (active === 'erase' && block) marksAt(block, e.clientX, e.clientY).forEach((m) => gesture?.erased.add(m.id));
    };
    const onPoint = (e: PointerEvent, ending = false) => {
      if (!e.isPrimary) return;
      const sameGesture = gesture?.id === e.pointerId ? gesture : null;
      if (!sameGesture && (ending || e.pointerType === 'touch')) return;
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const box = boxAt(e.clientX, e.clientY, target);
      const block = box ? target?.closest<HTMLElement>(PEN_TEXT) : null;
      // 끄는 동안에는 글자 경계를 한 번만 찾고 커서와 미리 보기에 함께 쓴다.
      const to = isPaint(active) && block && (!sameGesture || box === sameGesture.box)
        ? penCaret(block, e.clientX, e.clientY, !sameGesture) : null;
      if (e.pointerType !== 'touch') {
        const ready = active === 'note' || active === 'erase' && !!block || !!to;
        updateCursor(box, e, ready);
      }
      if (!sameGesture) return;
      const { down, from, erased, notePlace } = sameGesture;
      sameGesture.moved ||= Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 4;
      if (ending) finishGesture();
      if (box !== sameGesture.box) { clearPreview(); return; }
      if (active === 'note') {
        if (ending && notePlace && !sameGesture.moved && isTap(down, pressAt(e))) {
          // 터치 뒤에 오는 브라우저 클릭을 마친 다음, 눌렀던 위치에 입력창을 열고 포커스를 옮긴다.
          // 포스트잇 버튼은 켜 둔 채 — 다른 곳을 누르면 지금 것은 저장되고 그 자리에 새 포스트잇 (사용자)
          cancelAnimationFrame(noteFrame);
          noteFrame = requestAnimationFrame(() => {
            if (el.isConnected) addPostit(notePlace);
          });
        }
        return;
      }
      if (active === 'erase') {
        if (block) marksAt(block, e.clientX, e.clientY, erased).forEach((m) => erased.add(m.id));
        if (ending) void erase(erased);
        return;
      }
      if (!sameGesture.moved || !from || !to) { clearPreview(); return; }
      if (!ending && lastPreview?.node === to.node && lastPreview.offset === to.offset) return;
      const spans = penSpans(box, from, to);
      if (ending) {
        clearPreview();
        void paintStroke(active, spans);
      } else if (spans.length) {
        const preview = new Highlight(...spans.map((s) => s.range));
        preview.priority = 2;
        CSS.highlights.set(PREVIEW, preview);
        lastPreview = to;
      } else clearPreview();
    };
    // 펜을 든 동안 문제 선지를 눌러도 답이 골라지지 않게 — 펜 글을 품은 버튼(선지)의 클릭만 막는다
    const onClick = (e: MouseEvent) => {
      if (active === 'note' || !(e.target instanceof Element)) return;
      const control = e.target.closest('button');
      if (control?.querySelector(PEN_TEXT) && els.some((x) => x.contains(control))) { e.preventDefault(); e.stopPropagation(); }
    };
    // 움직임은 1초에 60~240번 온다 — 글자 위치 찾기 · 미리 보기는 화면 한 장마다 마지막 자리로 한 번만 (2026-12-01, 끌 때 버벅임)
    let moveFrame = 0;
    let lastMove: PointerEvent | null = null;
    const onMove = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === 'touch' && gesture?.id !== e.pointerId)) return;
      lastMove = e;
      moveFrame ||= requestAnimationFrame(() => { moveFrame = 0; if (lastMove) onPoint(lastMove); });
    };
    const onUp = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      cancelAnimationFrame(moveFrame);
      moveFrame = 0;
      onPoint(e, true);
    };
    const resetPointer = () => { finishGesture(); clearPreview(); updateCursor(null); };
    const cancel = () => { resetPointer(); cancelAnimationFrame(noteFrame); cancelAnimationFrame(moveFrame); moveFrame = 0; };
    const onScroll = () => {
      if (active === 'note') updateCursor(null);
      else resetPointer();
    };
    const onLeave = (e: PointerEvent) => {
      // 터치는 손을 떼면 click보다 먼저 영역을 벗어난다.
      if (e.pointerType === 'mouse') resetPointer();
      else updateCursor(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', cancel);
    return () => {
      cancel();
      els.forEach((x) => x.removeAttribute('data-pen-mode'));
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', cancel);
      document.removeEventListener('scroll', onScroll, true);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', cancel);
    };
  }, [active, root, extra]);

  // 폰은 펜 말풍선을 접어 둔 채로도(host 없음) 표시를 눌러 바꿀 수 있다
  const popNode = pop && !readOnly && <PenPop at={pop} canPaint={paintAllowed} onChange={(s, c) => void changePop(s, c)} onErase={() => void erasePop()} onClose={closePop} />;
  if (readOnly) return null;
  if (!host) return popNode;
  // 폰 펜 말풍선은 가로 한 줄
  const horizontal = host.classList.contains('phone-pen-pop');
  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const forward = horizontal ? 'ArrowRight' : 'ArrowDown';
    const back = horizontal ? 'ArrowLeft' : 'ArrowUp';
    if (event.key !== forward && event.key !== back) return;
    const row = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled)')];
    const at = row.findIndex((item) => item === event.target);
    if (at < 0) return;
    event.preventDefault();
    row[(at + (event.key === forward ? 1 : -1) + row.length) % row.length]?.focus();
  };
  const chooseColor = (c: MarkColor) => {
    setColor(c);
    setPalette(false);
    try { localStorage.setItem(COLOR_KEY, c); } catch { /* 저장은 다음 방문 때만 필요하다 */ }
    colorButton.current?.focus();
  };
  return <>
    {popNode}
    {createPortal(
      <div ref={bar} className="pen-bar" onPointerEnter={preloadEditor} role="toolbar" aria-label="펜툴" aria-orientation={horizontal ? 'horizontal' : 'vertical'}
        data-pen-color={color} onKeyDown={moveFocus}>
        <button type="button" ref={colorButton} className="pen-color-button" aria-label={`펜 색 고르기 · ${PEN_COLOR_LABEL[color]}`}
          title="펜 색 고르기" aria-expanded={palette} aria-controls={palette ? paletteId : undefined} onClick={() => setPalette(!palette)}>
          <span className="pen-swatch" aria-hidden />
        </button>
        {palette && <div id={paletteId} className="pen-palette" role="group" aria-label="펜 색">
          {PEN_COLORS.map((c) => <button key={c} type="button" data-pen-color={c} aria-pressed={color === c}
            title={PEN_COLOR_LABEL[c]} aria-label={`${PEN_COLOR_LABEL[c]} 펜`} onClick={() => chooseColor(c)}>
            <span className="pen-swatch" aria-hidden />
          </button>)}
        </div>}
        {TOOLS.map(({ id, label, icon: Icon }) => {
          const disabled = (isPaint(id) && !paintAllowed) || (id === 'note' && noNote);
          return <button type="button" key={id} data-pen-tool={id} aria-label={label} aria-pressed={active === id} disabled={disabled}
            onClick={() => { setPalette(false); setTool(tool === id ? null : id); }}>
            <Icon size={20} aria-hidden />
          </button>;
        })}
      </div>, host)}
    {CursorIcon && createPortal(
      <span ref={cursor} className="pen-cursor" data-pen-color={color} data-pen-tool={active} hidden aria-hidden>
        <CursorIcon size={20} strokeWidth={2.5} />
      </span>, document.body)}
  </>;
}
