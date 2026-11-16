/**
 * 펜툴: 2열 글자를 드래그해 고르면 위에 도구줄이 뜬다.
 * [복사] [형광펜] [밑줄] [색 4개] [지우개] [포스트잇으로 — 내 메모로 붙고, 본문 그 문구엔 점선 밑줄(NoteAnchors)]
 * 표시는 TextMark(사용자 기록)로 저장하고, 화면에는 CSS Custom Highlight로 칠한다 — 본문 DOM·콘텐츠는 그대로.
 * 칠하기는 두 곳에서 막는다(복사·포스트잇은 된다): 펫쌤 설명·브릿지(data-pen-off — 세 쌤을 다시 쓰면 블록을 지웠다 넣어 펜이 사라진다),
 * 그리고 관리자가 펜을 켜지 않은 과목의 친구(subject.penEnabled — 장을 다시 반영하면 블록이 새로 생긴다).
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import { Copy, Eraser, Highlighter, StickyNote, Underline } from 'lucide-react';
import { useMarks, useNotes } from '../../../data/DataProvider';
import { useSubjectView } from './view';
import type { Id, MarkColor, MarkStyle, SubjectSnapshot } from '../../../types/schema';
import { useToast } from '../../../ui';
import { PEN_COLORS, PEN_COLOR_LABEL, PEN_STYLES, highlightName, leftovers, occurrenceAt, positionOf, rangeFor, spanOf, textNodes, trimSpan } from './pen';

type Picked = { blockId: Id; quote: string; occurrence: number; start: number; end: number; x: number; y: number; penOff: boolean };

const COLOR_KEY = 'wingwing:pen-color';
const savedColor = (): MarkColor => {
  try {
    const c = localStorage.getItem(COLOR_KEY);
    return PEN_COLORS.includes(c as MarkColor) ? (c as MarkColor) : 'yellow';
  } catch { return 'yellow'; }
};
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS;
const blockEl = (root: HTMLElement, id: Id) => root.querySelector<HTMLElement>(`[data-mark-block="${id}"]`);

export function PenTool({ root, snap, onPostit }: { root: RefObject<HTMLElement | null>; snap: SubjectSnapshot; onPostit: (nodeId: Id) => void }) {
  const subjectId = snap.subject.id;
  const { marks, add, remove } = useMarks(subjectId);
  const notes = useNotes(subjectId);
  const toast = useToast();
  // 주인(관리자)은 언제나, 친구는 관리자가 이 과목에 펜을 켰을 때만
  const penAllowed = useSubjectView().canEdit === true || snap.subject.penEnabled === true;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [color, setColor] = useState<MarkColor>(savedColor);
  const bar = useRef<HTMLDivElement>(null);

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
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return setPicked(null);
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
        x: Math.min(Math.max(rect.left + rect.width / 2, 200), window.innerWidth - 200), y: Math.max(rect.top - 10, 60),
        penOff: startEl.hasAttribute('data-pen-off'),
      });
    };
    const later = () => requestAnimationFrame(read);
    const onKey = (e: KeyboardEvent) => { if (e.shiftKey || e.key === 'Shift') later(); };
    const onSel = () => { if (window.getSelection()?.isCollapsed) setPicked(null); };
    const hide = (e: Event) => { if (!bar.current?.contains(e.target as Node)) setPicked(null); };
    el.addEventListener('mouseup', later);
    el.addEventListener('keyup', onKey);
    document.addEventListener('selectionchange', onSel);
    document.addEventListener('scroll', hide, true);
    return () => {
      el.removeEventListener('mouseup', later);
      el.removeEventListener('keyup', onKey);
      document.removeEventListener('selectionchange', onSel);
      document.removeEventListener('scroll', hide, true);
    };
  }, [root]);

  if (!picked) return null;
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

  async function mark(style: MarkStyle, c = color) {
    const p = picked!;
    try {
      // 같은 자리에 같은 모양이 있으면 새로 쌓지 않고 바꾼다 — 겹친 부분만, 앞뒤 남는 조각은 예전 색 그대로
      const same = overlapping.filter((m) => m.style === style);
      if (same.length) await remove(same.map((m) => m.id));
      for (const m of same) {
        const s = spanOf(text, m);
        if (!s) continue;
        for (const piece of leftovers(text, s, p)) await add({ subjectId, blockId: p.blockId, ...piece, style, color: m.color });
      }
      await add({ subjectId, blockId: p.blockId, quote: p.quote, occurrence: p.occurrence, style, color: c });
      done();
    } catch (e) { toast(e instanceof Error ? e.message : '표시하지 못했어요.', 'error'); }
  }
  function pickColor(c: MarkColor) {
    setColor(c);
    try { localStorage.setItem(COLOR_KEY, c); } catch { /* 저장 못 해도 이번에는 쓴다 */ }
  }
  async function erase() {
    try { await remove(overlapping.map((m) => m.id)); done(); }
    catch (e) { toast(e instanceof Error ? e.message : '지우지 못했어요.', 'error'); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(picked!.quote); toast('복사했어요.'); } catch { toast('복사하지 못했어요.', 'error'); }
    done();
  }
  async function toPostit() {
    const nodeId = snap.blocks.find((x) => x.id === picked!.blockId)?.nodeId;
    if (!nodeId) return;
    const p = picked!;
    try {
      // 내 메모로 붙이고 고른 문구 자리를 같이 남긴다 → 본문에 점선 밑줄(NoteAnchors)
      await notes.add(nodeId, `> ${p.quote}\n\n`, { blockId: p.blockId, quote: p.quote, occurrence: p.occurrence });
      onPostit(nodeId);
      toast('포스트잇에 붙였어요.');
      done();
    } catch { toast('포스트잇을 만들지 못했어요.', 'error'); }
  }

  const keep = (e: ReactMouseEvent) => e.preventDefault(); // 누를 때 고른 글자가 풀리지 않게
  const canMark = penAllowed && !picked.penOff;
  return (
    <div ref={bar} className="pen-bar" role="toolbar" aria-label="펜툴" style={{ left: picked.x, top: picked.y }} onMouseDown={keep}>
      <button onClick={() => void copy()} title="복사" aria-label="복사"><Copy size={16} aria-hidden /></button>
      {canMark && <>
      <span className="pen-sep" aria-hidden />
      <button onClick={() => void mark('highlight')} title="형광펜" aria-label="형광펜"><Highlighter size={16} aria-hidden /></button>
      <button onClick={() => void mark('underline')} title="밑줄" aria-label="밑줄"><Underline size={16} aria-hidden /></button>
      <span className="pen-colors">
        {PEN_COLORS.map((c) => (
          <button key={c} className={`pen-dot ${c}`} aria-pressed={color === c} onClick={() => pickColor(c)} title={`${PEN_COLOR_LABEL[c]}`} aria-label={`${PEN_COLOR_LABEL[c]} 펜`} />
        ))}
      </span>
      <span className="pen-sep" aria-hidden />
      </>}
      {/* 막기 전에 칠해 둔 표시는 지울 수 있게 */}
      {(canMark || overlapping.length > 0) && <button onClick={() => void erase()} disabled={!overlapping.length} title="지우개: 고른 곳의 표시를 지워요" aria-label="지우개"><Eraser size={16} aria-hidden /></button>}
      <button onClick={() => void toPostit()} title="포스트잇으로 붙이기" aria-label="포스트잇으로 붙이기"><StickyNote size={16} aria-hidden /></button>
    </div>
  );
}
