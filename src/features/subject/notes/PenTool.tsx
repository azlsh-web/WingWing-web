/**
 * 펜툴: 2열 글자를 드래그해 고르면 위에 도구줄이 뜬다.
 * [복사] [색 4개] [형광펜] [밑줄] [포스트잇] [지우개] — 색을 고르고 형광펜·밑줄·포스트잇 중 하나를 누른다. 포스트잇은 그 색으로 문구 아래에 펼쳐지고(NoteBoard),
 * 적으면 본문 그 문구에 점선 밑줄(NoteAnchors). 펜을 못 쓰는 곳(색이 안 보임)에서는 [복사] [포스트잇]만, 포스트잇은 마지막에 쓴 색으로.
 * 이미 칠한 자국을 누르면 같은 도구줄이 뜨고, 그 자국의 색·종류가 눌린 채로 보인다. 다른 색·종류를 누르면 그 자국이 바로 바뀐다.
 * 표시는 TextMark(사용자 기록)로 저장하고, 화면에는 CSS Custom Highlight로 칠한다 — 본문 DOM·콘텐츠는 그대로.
 * 칠하기는 두 곳에서 막는다(복사·포스트잇은 된다): 펫쌤 설명·브릿지(data-pen-off — 세 쌤을 다시 쓰면 블록을 지웠다 넣어 펜이 사라진다),
 * 그리고 관리자가 펜을 켜지 않은 과목의 친구(subject.penEnabled — 장을 다시 반영하면 블록이 새로 생긴다).
 * 컨닝 중(readOnly)엔 도구줄을 띄우지 않고 칠해 둔 자국만 보인다 — 끌기는 빛 펜 차례.
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import { Copy, Eraser, Highlighter, StickyNote, Underline } from 'lucide-react';
import { useMarks } from '../../../data/DataProvider';
import { startNoteDraft } from './noteStore';
import { useSubjectView } from './view';
import type { Id, MarkColor, MarkStyle, SubjectSnapshot, TextMark } from '../../../types/schema';
import { useToast } from '../../../ui';
import { PEN_COLORS, PEN_COLOR_LABEL, PEN_STYLES, highlightName, leftovers, occurrenceAt, positionOf, rangeFor, spanOf, textNodes, trimSpan } from './pen';

/** onMark: 칠해 둔 자국을 눌러 연 도구줄 — 그 자국을 바꾸는 모드 */
type Picked = { blockId: Id; quote: string; occurrence: number; start: number; end: number; x: number; y: number; penOff: boolean; onMark?: boolean; below?: boolean };

const COLOR_KEY = 'wingwing:pen-color';
const savedColor = (): MarkColor => {
  try {
    const c = localStorage.getItem(COLOR_KEY);
    return PEN_COLORS.includes(c as MarkColor) ? (c as MarkColor) : 'yellow';
  } catch { return 'yellow'; }
};
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS;
/** 겹친 자국 중 나중에 칠한 것 (화면에서 위에 보이는 것) */
const latest = (list: TextMark[]) => list.reduce<TextMark | undefined>((a, m) => (!a || m.createdAt >= a.createdAt ? m : a), undefined);
const blockEl = (root: HTMLElement, id: Id) => root.querySelector<HTMLElement>(`[data-mark-block="${id}"]`);

export function PenTool({ root, snap, onPostit }: { root: RefObject<HTMLElement | null>; snap: SubjectSnapshot; onPostit: (nodeId: Id) => void }) {
  const subjectId = snap.subject.id;
  const { marks, replace, remove } = useMarks(subjectId);
  const toast = useToast();
  const { canEdit, readOnly } = useSubjectView();
  // 주인(관리자)은 언제나, 친구는 관리자가 이 과목에 펜을 켰을 때만
  const penAllowed = canEdit === true || snap.subject.penEnabled === true;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [color, setColor] = useState<MarkColor>(savedColor);
  const bar = useRef<HTMLDivElement>(null);
  // 클릭 처리(아래 effect)는 한 번만 달아 두므로 최신 표시 목록은 ref로 읽는다
  const marksRef = useRef(marks);
  useEffect(() => { marksRef.current = marks; }, [marks]);

  // 칠하기: 표시가 바뀌거나 본문이 다시 그려질 때마다 범위를 새로 찾는다
  useEffect(() => {
    const el = root.current;
    if (!el || !canPaint()) return;
    let frame = 0;
    const paint = () => {
      const groups = new Map<string, Range[]>();
      for (const s of PEN_STYLES) for (const c of PEN_COLORS) groups.set(highlightName(s, c), []);
      const cache = new Map<Id, { nodes: Text[]; text: string } | null>();
      for (const m of marks) {
        if (!cache.has(m.blockId)) {
          const b = blockEl(el, m.blockId);
          const nodes = b ? textNodes(b) : [];
          cache.set(m.blockId, b && nodes.length ? { nodes, text: nodes.map((t) => t.data).join('') } : null);
        }
        const blk = cache.get(m.blockId);
        const span = blk && spanOf(blk.text, m);
        const r = blk && span && rangeFor(blk.nodes, span.start, span.end);
        if (r) groups.get(highlightName(m.style, m.color))?.push(r);
      }
      for (const [name, ranges] of groups) CSS.highlights.set(name, new Highlight(...ranges));
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
    schedule();
    const mo = new MutationObserver(schedule);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => { mo.disconnect(); cancelAnimationFrame(frame); };
  }, [root, marks]);

  useEffect(() => () => { if (canPaint()) for (const s of PEN_STYLES) for (const c of PEN_COLORS) CSS.highlights.delete(highlightName(s, c)); }, []);

  // 고르기: 마우스를 떼거나 Shift+방향키로 고른 뒤 도구줄을 띄운다
  // 폰(hover 없음)은 길게 눌러 고르면 mouseup이 오지 않는다 — 고르기가 잠깐 멈추면 읽고, 휴대폰 자체 메뉴(복사 등)와 겹치지 않게 글자 아래에 띄운다
  useEffect(() => {
    const el = root.current;
    if (!el || readOnly) return;
    const touch = window.matchMedia('(hover: none)').matches;
    let selTimer = 0;
    let barTouchedAt = 0;
    // 이미 칠한 자국을 그냥 눌렀을 때(고른 글자 없음): 그 자리의 자국(겹치면 나중에 칠한 것)을 찾아 펜툴을 띄운다
    const hitMark = (ev: MouseEvent) => {
      const caret = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      const node = caret?.offsetNode;
      if (!caret || !node) return setPicked(null);
      const blk = (node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element))?.closest<HTMLElement>('[data-mark-block]');
      if (!blk || !el.contains(blk)) return setPicked(null);
      const nodes = textNodes(blk);
      const text = nodes.map((t) => t.data).join('');
      const pos = positionOf(nodes, node, caret.offset);
      const id = blk.dataset.markBlock!;
      const hit = latest(marksRef.current.filter((m) => {
        const s = m.blockId === id && spanOf(text, m);
        return !!s && pos >= s.start && pos < s.end;
      }));
      const s = hit && spanOf(text, hit);
      if (!hit || !s) return setPicked(null);
      const rect = rangeFor(nodes, s.start, s.end)?.getBoundingClientRect();
      setPicked({
        blockId: id, quote: hit.quote, occurrence: hit.occurrence, ...s,
        // 폰은 포스트잇 창이 문구 위에 뜨므로 도구줄은 아래에
        x: Math.min(Math.max(rect ? rect.left + rect.width / 2 : ev.clientX, 200), window.innerWidth - 200),
        y: touch ? Math.min((rect?.bottom ?? ev.clientY) + 10, window.innerHeight - 60) : Math.max((rect?.top ?? ev.clientY) - 10, 60), below: touch,
        penOff: blk.hasAttribute('data-pen-off'), onMark: true,
      });
    };
    const read = (ev?: MouseEvent) => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return ev ? hitMark(ev) : setPicked(null);
      const range = sel.getRangeAt(0);
      const startEl = range.startContainer.parentElement?.closest<HTMLElement>('[data-mark-block]') ?? (range.startContainer as Element).closest?.('[data-mark-block]');
      const endEl = range.endContainer.parentElement?.closest<HTMLElement>('[data-mark-block]') ?? (range.endContainer as Element).closest?.('[data-mark-block]');
      if (!startEl || startEl !== endEl || !el.contains(startEl)) return setPicked(null);
      const nodes = textNodes(startEl);
      const text = nodes.map((t) => t.data).join('');
      const span = trimSpan(text, positionOf(nodes, range.startContainer, range.startOffset), positionOf(nodes, range.endContainer, range.endOffset));
      if (span.end <= span.start) return setPicked(null);
      const quote = text.slice(span.start, span.end);
      const rect = range.getBoundingClientRect();
      setPicked({
        blockId: startEl.dataset.markBlock!, quote, occurrence: occurrenceAt(text, quote, span.start), ...span,
        x: Math.min(Math.max(rect.left + rect.width / 2, 200), window.innerWidth - 200),
        y: touch ? Math.min(rect.bottom + 10, window.innerHeight - 60) : Math.max(rect.top - 10, 60), below: touch,
        penOff: startEl.hasAttribute('data-pen-off'),
      });
    };
    const later = (ev?: MouseEvent) => {
      if (ev && bar.current?.contains(ev.target as Node)) return; // 도구줄 단추를 누른 것 — 본문을 누른 게 아니다
      if (ev && (ev.target as Element).closest?.('.note-layer > *')) return; // 포스트잇·아이콘 위 (포스트잇 층도 본문 안에 있다)
      requestAnimationFrame(() => read(ev));
    };
    const onKey = (e: KeyboardEvent) => { if (e.shiftKey || e.key === 'Shift') later(); };
    // 자국을 눌러 연 도구줄은 고른 글자가 없어서, 누를 때 뒤늦게 오는 selectionchange로 닫지 않는다 — 대신 도구줄 밖을 누르면 닫는다
    const onSel = () => {
      if (window.getSelection()?.isCollapsed) {
        // 폰은 도구줄 단추를 누르는 순간 고른 글자가 풀릴 수 있다 — 그때는 닫지 않는다
        if (touch && Date.now() - barTouchedAt < 800) return;
        setPicked((p) => (p?.onMark ? p : null));
        return;
      }
      if (touch) { window.clearTimeout(selTimer); selTimer = window.setTimeout(() => read(), 350); }
    };
    const onTouch = (e: TouchEvent) => { if (bar.current?.contains(e.target as Node)) barTouchedAt = Date.now(); };
    const hide = (e: Event) => { if (!bar.current?.contains(e.target as Node)) setPicked(null); };
    el.addEventListener('mouseup', later);
    el.addEventListener('keyup', onKey);
    document.addEventListener('selectionchange', onSel);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('mousedown', hide);
    document.addEventListener('touchstart', onTouch, true);
    return () => {
      window.clearTimeout(selTimer);
      document.removeEventListener('touchstart', onTouch, true);
      el.removeEventListener('mouseup', later);
      el.removeEventListener('keyup', onKey);
      document.removeEventListener('selectionchange', onSel);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('mousedown', hide);
      setPicked(null); // 컨닝이 시작되면 떠 있던 도구줄도 닫는다
    };
  }, [root, readOnly]);

  if (!picked || readOnly) return null;
  const done = () => { window.getSelection()?.removeAllRanges(); setPicked(null); };

  // 고른 구간과 겹치는 내 표시 (지우개 대상)
  const el = root.current;
  const b = el ? blockEl(el, picked.blockId) : null;
  const text = b ? textNodes(b).map((t) => t.data).join('') : '';
  const overlapping = marks.filter((m) => {
    if (m.blockId !== picked.blockId) return false;
    const s = spanOf(text, m);
    return !!s && s.start < picked.end && picked.start < s.end;
  });

  // 자국을 눌러 열었으면: 그 자국 (바꾸면 같은 자리에 새 표시가 생기므로 매번 자리로 다시 찾는다)
  const current = picked.onMark
    ? latest(overlapping.filter((m) => { const s = spanOf(text, m); return !!s && s.start === picked.start && s.end === picked.end; }))
    : undefined;

  async function mark(style: MarkStyle, c = color) {
    const p = picked!;
    // 같은 자리에 같은 모양이 있으면 새로 쌓지 않고 바꾼다 — 겹친 부분만, 앞뒤 남는 조각은 예전 색 그대로.
    // 자국을 바꾸는 중이면 그 자국도 지운다(형광펜 → 밑줄)
    const gone = overlapping.filter((m) => m.style === style || m.id === current?.id);
    const pieces = gone.filter((m) => m.style === style).flatMap((m) => {
      const s = spanOf(text, m);
      return s ? leftovers(text, s, p).map((piece) => ({ subjectId, blockId: p.blockId, ...piece, style, color: m.color })) : [];
    });
    // 자국 모드는 도구줄을 열어 둔다 — 바뀐 색·종류가 눌린 채로 보이고, 이어서 또 바꿀 수 있게
    if (!p.onMark) done();
    try {
      await replace(gone.map((m) => m.id), [...pieces, { subjectId, blockId: p.blockId, quote: p.quote, occurrence: p.occurrence, style, color: c }]);
    } catch (e) { toast(e instanceof Error ? e.message : '표시하지 못했어요.', 'error'); }
  }
  function pickColor(c: MarkColor) {
    setColor(c);
    try { localStorage.setItem(COLOR_KEY, c); } catch { /* 저장 못 해도 이번에는 쓴다 */ }
    if (current && current.color !== c) void mark(current.style, c);
  }
  async function erase() {
    const ids = overlapping.map((m) => m.id);
    done(); // 화면에서는 바로 사라진다(useMarks) — 도구줄도 기다리지 않고 닫는다
    try { await remove(ids); }
    catch (e) { toast(e instanceof Error ? e.message : '지우지 못했어요.', 'error'); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(picked!.quote); toast('복사했어요.'); } catch { toast('복사하지 못했어요.', 'error'); }
    done();
  }
  /** color: 펜툴에서 고른 색 (색 줄이 보일 때만) */
  function toPostit(color?: MarkColor) {
    const nodeId = snap.blocks.find((x) => x.id === picked!.blockId)?.nodeId;
    if (!nodeId) return;
    const p = picked!;
    // 바로 저장하지 않는다: 그 문구 줄 상자 위에 새 포스트잇을 펼치고, 적으면 이 문구 자리와 함께 저장(Postits) → 본문에 점선 밑줄(NoteAnchors)
    startNoteDraft({ nodeId, anchor: { blockId: p.blockId, quote: p.quote, occurrence: p.occurrence }, color });
    onPostit(nodeId);
    done();
  }

  const keep = (e: ReactMouseEvent) => e.preventDefault(); // 누를 때 고른 글자가 풀리지 않게
  const canMark = penAllowed && !picked.penOff;
  // 지금 눌린 것: 자국 모드는 그 자국의 색·종류, 아니면 마지막에 고른 색
  const shownColor = current?.color ?? color;
  const styleBtn = (s: MarkStyle, label: string, Icon: typeof Highlighter) => (
    <button onClick={() => { if (current?.style !== s) void mark(s, shownColor); }} aria-pressed={current ? current.style === s : undefined}
      title={label} aria-label={label}><Icon size={16} aria-hidden /></button>
  );
  return (
    <div ref={bar} className={`pen-bar ${picked.below ? 'below' : ''}`} role="toolbar" aria-label="펜툴" style={{ left: picked.x, top: picked.y }} onMouseDown={keep}>
      <button onClick={() => void copy()} title="복사" aria-label="복사"><Copy size={16} aria-hidden /></button>
      {canMark && <>
      <span className="pen-sep" aria-hidden />
      {/* 색을 먼저 고르고(왼쪽), 그 색으로 형광펜·밑줄을 긋거나 포스트잇을 붙인다. 지금 고른 색은 테두리로 표시된다 */}
      <span className="pen-colors" role="group" aria-label="펜 색">
        {PEN_COLORS.map((c) => (
          <button key={c} className={`pen-dot ${c}`} aria-pressed={shownColor === c} onClick={() => pickColor(c)} title={`${PEN_COLOR_LABEL[c]}${shownColor === c ? ' (지금 고른 색)' : ''}`} aria-label={`${PEN_COLOR_LABEL[c]} 펜`} />
        ))}
      </span>
      {styleBtn('highlight', '형광펜', Highlighter)}
      {styleBtn('underline', '밑줄', Underline)}
      <button onClick={() => toPostit(shownColor)} title={`${PEN_COLOR_LABEL[shownColor]} 포스트잇으로 붙이기`} aria-label="포스트잇으로 붙이기"><StickyNote size={16} aria-hidden /></button>
      <span className="pen-sep" aria-hidden />
      </>}
      {/* 막기 전에 칠해 둔 표시는 지울 수 있게 */}
      {(canMark || overlapping.length > 0) && <button onClick={() => void erase()} disabled={!overlapping.length} title="지우개: 고른 곳의 표시를 지워요" aria-label="지우개"><Eraser size={16} aria-hidden /></button>}
      {!canMark && <button onClick={() => toPostit()} title="포스트잇으로 붙이기" aria-label="포스트잇으로 붙이기"><StickyNote size={16} aria-hidden /></button>}
    </div>
  );
}
