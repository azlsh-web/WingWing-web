/**
 * 펜툴: 개념 · 📒 문제집 어디서나 글자를 끌어 고르면 그 위(폰은 아래)에 도구줄이 뜬다 — [복사] | [지우개] | [색] [형광펜] [밑줄] (사용자 2026-12-12).
 * 11-29의 "왼쪽 줄에 늘 떠 있는 도구줄"을 되돌렸다. 포스트잇은 펜툴이 아니라 개념 오른쪽 아래 버튼(PostitTool).
 * 달아 둔 표시를 짧게 누르면 그 줄 위에 작은 펜툴(PenPop)이 떠 바로 바꾸고 지운다.
 * 표시는 TextMark(사용자 기록)로 저장하고, 화면에는 CSS Custom Highlight로 칠한다 — 본문 DOM · 콘텐츠는 그대로.
 * 칠하기가 막힌 과목(penEnabled 꺼짐 · 주인 아님)은 [복사]와, 예전에 칠한 표시가 있으면 [지우개]만.
 */
import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Eraser, Highlighter, Underline } from 'lucide-react';
import { useMarks } from '../../../data/DataProvider';
import type { Id, MarkColor, MarkStyle, SubjectSnapshot, TextMark } from '../../../types/schema';
import { useToast } from '../../../ui';
import { PenPop, type PenPopAt } from './PenPop';
import { onUnderline, watchTaps } from './noteTap';
import { useSubjectView } from './view';
import { PEN_COLORS, PEN_COLOR_LABEL, PEN_STYLES, PEN_TEXT, highlightName, leftovers, loadPenColor, markKey, markTarget, occurrenceAt, penSpans, rangeFor, savePenColor, spanOf, textNodes, trimSpan } from './pen';
import './PenTool.css';

const STYLES = [
  { id: 'highlight', label: '형광펜', icon: Highlighter },
  { id: 'underline', label: '밑줄', icon: Underline },
] as const;
// 펜을 쓰는 상자: 개념 Box(단원), Box 밖 글(브릿지)은 data-pen-box. 문제집 단원도 .read-box라 문제 카드가 그 안에 든다
const BOX = '.read-box[data-unit], [data-pen-box]';
const CONTROLS = 'button, a[href], input, textarea, select, label, summary, [contenteditable], .unit-rail, .note-layer, .unit-edit';
/** 고르기를 펜툴이 받지 않는 곳: 입력칸 · 포스트잇 · 편집기 */
const NOT_PEN = 'input, textarea, [contenteditable="true"], .note-layer, .unit-edit';
const MAX_QUOTE = 2000;
const GAP = 8;
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';

/** 고른 글자: 블록별 구간(spans)과 복사할 글, 도구줄을 띄울 자리(화면 px) */
type Picked = { spans: ReturnType<typeof penSpans>; text: string; x: number; top: number; bottom: number; below: boolean };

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

/** 글 안의 이 점에 포스트잇 문구(점선 밑줄)가 있나 — 그 누르기는 포스트잇이 받는다 */
function onNoteAnchor(x: number, y: number) {
  return canPaint() && [...CSS.highlights].some(([name, ranges]) => name.startsWith('note-anchor-')
    && [...ranges].some((r) => r instanceof Range && onUnderline(r.getClientRects(), x, y)));
}

/** 셀로판지 판 위인가 — 판 위의 누르기는 판이 받는다 */
function onFilm(root: Element, x: number, y: number) {
  const film = root.closest('.subject-grid')?.querySelector('.cello-panel')?.getBoundingClientRect();
  return !!film && x >= film.left && x <= film.right && y >= film.top && y <= film.bottom;
}

export function PenTool({ root, extra, snap }: {
  root: RefObject<HTMLElement | null>;
  /** 개념 밖에서도 펜을 쓰는 곳 (📒 문제집) */
  extra?: HTMLElement | null;
  snap: SubjectSnapshot;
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
  const [color, setColor] = useState(loadPenColor);
  const [picked, setPicked] = useState<Picked | null>(null);
  const bar = useRef<HTMLDivElement>(null);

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

  // 고르기: 마우스를 떼거나 Shift+방향키로 고른 뒤 도구줄을 띄운다.
  // 폰(hover 없음)은 길게 눌러 고르면 mouseup이 오지 않는다 — 고르기가 잠깐 멈추면 읽고, 휴대폰 자체 메뉴와 겹치지 않게 글자 아래에 띄운다
  const readSelection = useEffectEvent((touch: boolean) => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { setPicked(null); return; }
    const range = sel.getRangeAt(0);
    const common = range.commonAncestorContainer;
    const host = common instanceof Element ? common : common.parentElement;
    const inside = !!host && [root.current, extra].some((x) => x?.contains(host));
    if (!host || !inside || host.closest(NOT_PEN)) { setPicked(null); return; }
    // 고른 곳을 품은 상자 — 단원 하나 안이면 그 상자, 여러 단원에 걸치면 공통 조상. 블록 자신이면 그 부모(블록은 자기 안을 찾지 않는다)
    const scope = host.closest<HTMLElement>(BOX) ?? (host.matches(PEN_TEXT) ? host.parentElement : host);
    const spans = scope ? penSpans(scope, { node: range.startContainer, offset: range.startOffset }, { node: range.endContainer, offset: range.endOffset }) : [];
    const text = sel.toString().trim();
    if (!text) { setPicked(null); return; }
    const rect = range.getBoundingClientRect();
    setPicked({ spans, text, x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom, below: touch });
  });
  useEffect(() => {
    if (readOnly) return;
    const touch = window.matchMedia('(hover: none)').matches;
    let selTimer = 0;
    let barTouchedAt = 0;
    const onBar = (target: EventTarget | null) => target instanceof Node && !!bar.current?.contains(target);
    const later = (e?: Event) => {
      if (e && onBar(e.target)) return;
      requestAnimationFrame(() => readSelection(touch));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && bar.current) { setPicked(null); return; }
      if (e.shiftKey || e.key === 'Shift') later();
    };
    const onSel = () => {
      if (window.getSelection()?.isCollapsed) {
        // 폰은 도구줄 단추를 누르는 순간 고른 글자가 풀릴 수 있다 — 그때는 닫지 않는다
        if (touch && Date.now() - barTouchedAt < 800) return;
        setPicked(null);
        return;
      }
      if (touch) { window.clearTimeout(selTimer); selTimer = window.setTimeout(() => readSelection(true), 350); }
    };
    const onTouch = (e: TouchEvent) => { if (onBar(e.target)) barTouchedAt = Date.now(); };
    const hide = (e: Event) => { if (!onBar(e.target)) setPicked(null); };
    // 선지(펜 글을 품은 버튼) 글자를 끌어 고르면 손을 뗄 때 클릭이 와서 답이 골라진다 — 고른 글자가 그 버튼에 걸쳐 있으면 클릭을 막는다
    const onClick = (e: MouseEvent) => {
      const sel = window.getSelection();
      const control = e.target instanceof Element ? e.target.closest('button') : null;
      if (!control || !sel || sel.isCollapsed || !control.querySelector(PEN_TEXT) || !sel.containsNode(control, true)) return;
      if (![root.current, extra].some((x) => x?.contains(control))) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('mouseup', later);
    document.addEventListener('keyup', onKey);
    document.addEventListener('selectionchange', onSel);
    document.addEventListener('scroll', hide, { capture: true, passive: true });
    document.addEventListener('mousedown', hide);
    document.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    window.addEventListener('resize', hide);
    return () => {
      window.clearTimeout(selTimer);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('mouseup', later);
      document.removeEventListener('keyup', onKey);
      document.removeEventListener('selectionchange', onSel);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('mousedown', hide);
      document.removeEventListener('touchstart', onTouch, true);
      window.removeEventListener('resize', hide);
      setPicked(null);
    };
  }, [readOnly, root, extra]);

  const [pop, setPop] = useState<PenPopAt | null>(null);
  const closePop = useCallback(() => setPop(null), []);

  const paintStroke = async (style: MarkStyle, spans: Picked['spans']) => {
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
  };

  const marksAt = useEffectEvent((block: HTMLElement, x: number, y: number) => {
    const list = marksByBlock.get(block.dataset.markBlock ?? '');
    if (!list?.length) return [];
    const nodes = textNodes(block);
    const text = nodes.map((node) => node.data).join('');
    return list.filter((m) => {
      const span = spanOf(text, m);
      const range = span && rangeFor(nodes, span.start, span.end);
      return range && Array.from(range.getClientRects()).some((r) =>
        r.left <= x && x <= r.right && r.top <= y && y <= r.bottom + (m.style === 'underline' ? 3 : 0));
    });
  });

  // 달아 둔 표시를 짧게 누르면 그 자리에 작은 펜툴이 뜬다.
  // 포스트잇 붙이기를 켜 두었거나 포스트잇 점선 문구면 포스트잇이, 아직 안 푼 문제 선지면 답 고르기가 먼저다.
  const marksOnTap = useEffectEvent((x: number, y: number, target: Element) => {
    const el = root.current;
    const block = target.closest<HTMLElement>('[data-mark-block]');
    if (!el || readOnly || !block || !marksByBlock.has(block.dataset.markBlock ?? '') || el.getAttribute('data-pen-mode') === 'note') return null;
    if (!el.contains(block) && !extra?.contains(block)) return null;
    const control = target.closest(CONTROLS);
    const answered = control instanceof HTMLButtonElement && control.disabled;
    if (control && !(control.contains(block) && answered)) return null;
    if (onFilm(el, x, y) || onNoteAnchor(x, y)) return null;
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

  /** 고른 구간과 겹치는 내 표시 (지우개 대상) */
  const overlapping = (spans: Picked['spans']) => spans.flatMap((span) => (marksByBlock.get(span.key) ?? []).filter((m) => {
    const old = spanOf(span.text, m);
    return !!old && old.start < span.end && span.start < old.end;
  }));
  // 화면에서는 바로 바뀐다(useMarks) — 도구줄은 기다리지 않고 닫는다
  const done = () => { window.getSelection()?.removeAllRanges(); setPicked(null); };
  const paintSel = async (style: MarkStyle) => {
    const spans = picked?.spans ?? [];
    done();
    await paintStroke(style, spans);
  };
  const eraseSel = async () => {
    const ids = picked ? overlapping(picked.spans).map((m) => m.id) : [];
    done();
    if (!ids.length) return;
    try { await remove(ids); }
    catch (error) { toast(error instanceof Error ? error.message : '지우지 못했어요.', 'error'); }
  };
  const copy = async () => {
    const text = picked?.text ?? '';
    done();
    try { await navigator.clipboard.writeText(text); toast('복사했어요.'); }
    catch { toast('복사하지 못했어요.', 'error'); }
  };
  const chooseColor = (c: MarkColor) => { setColor(c); savePenColor(c); };

  const popNode = pop && !readOnly && <PenPop at={pop} canPaint={paintAllowed} onChange={(s, c) => void changePop(s, c)} onErase={() => void erasePop()} onClose={closePop} />;
  if (readOnly) return null;
  return <>
    {popNode}
    {picked && <SelectBar picked={picked} color={color} canPaint={paintAllowed} erasable={overlapping(picked.spans).length > 0}
      barRef={bar} onCopy={() => void copy()} onErase={() => void eraseSel()} onPaint={(style) => void paintSel(style)} onColor={chooseColor} />}
  </>;
}

/** 고른 글자 위(폰은 아래 — 휴대폰 자체 메뉴와 겹치지 않게)에 뜨는 펜툴: [복사] | [지우개] | [색] [형광펜] [밑줄] */
function SelectBar({ picked, color, canPaint, erasable, barRef, onCopy, onErase, onPaint, onColor }: {
  picked: Picked; color: MarkColor; canPaint: boolean; erasable: boolean;
  barRef: RefObject<HTMLDivElement | null>;
  onCopy: () => void; onErase: () => void; onPaint: (style: MarkStyle) => void; onColor: (c: MarkColor) => void;
}) {
  const [palette, setPalette] = useState(false);
  const paletteId = useId();
  const { x, top, bottom, below } = picked;
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const view = document.documentElement;
    el.style.left = `${Math.max(GAP, Math.min(x - width / 2, view.clientWidth - width - GAP))}px`;
    const above = top - height - GAP;
    const under = bottom + GAP;
    el.style.top = `${below ? (under + height <= view.clientHeight - GAP ? under : Math.max(GAP, above)) : (above >= GAP ? above : under)}px`;
  }, [x, top, bottom, below, palette, canPaint, barRef]);
  const paintable = canPaint && picked.spans.length > 0;
  // 방향키로 도구 사이를 옮긴다
  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const row = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const at = row.findIndex((item) => item === event.target);
    if (at < 0) return;
    event.preventDefault();
    row[(at + (event.key === 'ArrowRight' ? 1 : -1) + row.length) % row.length]?.focus();
  };
  return createPortal(
    // 누를 때 고른 글자가 풀리지 않게 (mousedown 기본 동작 막기)
    <div ref={barRef} className="pen-bar" role="toolbar" aria-label="펜툴" data-pen-color={color}
      onMouseDown={(e) => e.preventDefault()} onKeyDown={moveFocus}>
      <button type="button" aria-label="복사" title="복사" onClick={onCopy}><Copy size={18} aria-hidden /></button>
      {(paintable || erasable) && <>
        <span className="pen-sep" aria-hidden />
        <button type="button" aria-label="지우개" title="지우개: 고른 곳의 표시를 지워요" disabled={!erasable} onClick={onErase}><Eraser size={18} aria-hidden /></button>
      </>}
      {paintable && <>
        <span className="pen-sep" aria-hidden />
        <button type="button" className="pen-color-button" aria-label={`펜 색 고르기 · ${PEN_COLOR_LABEL[color]}`} title="펜 색 고르기"
          aria-expanded={palette} aria-controls={palette ? paletteId : undefined} onClick={() => setPalette(!palette)}>
          <span className="pen-swatch" aria-hidden />
        </button>
        {palette && <span id={paletteId} className="pen-palette" role="group" aria-label="펜 색">
          {PEN_COLORS.map((c) => <button key={c} type="button" data-pen-color={c} aria-pressed={color === c}
            title={PEN_COLOR_LABEL[c]} aria-label={`${PEN_COLOR_LABEL[c]} 펜`} onClick={() => { onColor(c); setPalette(false); }}>
            <span className="pen-swatch" aria-hidden />
          </button>)}
        </span>}
        {STYLES.map(({ id, label, icon: Icon }) => <button key={id} type="button" data-pen-style={id} aria-label={label} title={label}
          onClick={() => onPaint(id)}><Icon size={18} aria-hidden /></button>)}
      </>}
    </div>, document.body);
}
