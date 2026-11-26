/**
 * 포스트잇 주석: 펜툴로 고른 문구에 붙인 내 포스트잇은 본문 그 문구에 그 포스트잇 색 굵은 점선 밑줄로 보인다(펜은 점선이 없다).
 * 펼쳐 둔 포스트잇, 마우스를 올린 포스트잇(아이콘·종이), 지금 쓰는 새 포스트잇·고치는 포스트잇의 문구는 종이 색 바탕으로 진하게 — 어디에 메모하는지 한눈에.
 * 펜 표시처럼 CSS Custom Highlight로만 칠한다 — 본문 DOM·콘텐츠는 그대로.
 * 밑줄을 짧게 누르면 그 문구의 포스트잇이 펼쳐지고(다 펼쳐져 있으면 접힌다), 포스트잇·아이콘에 마우스를 올리면 밑줄이 진해진다.
 * 포스트잇을 지우면 같은 행이라 밑줄도 사라진다. 아이콘·펼친 자리는 NoteBoard가 그린다.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { useNotes } from '../../../data/DataProvider';
import type { Id } from '../../../types/schema';
import type { MarkColor } from '../../../types/schema';
import { bringNoteToFront, getNoteUi, sameAnchor, setNoteHot, toggleNotes, useNoteDraft, useNoteEditing, useNoteHot, useNoteUi } from './noteStore';
import { PEN_COLORS, rangeFor, spanOf, textNodes } from './pen';

const BASE = (c: MarkColor) => `note-anchor-${c}`;
const HOT = (c: MarkColor) => `note-anchor-hot-${c}`;
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS;

export function NoteAnchors({ root, subjectId }: { root: RefObject<HTMLElement | null>; subjectId: Id }) {
  const { notes } = useNotes(subjectId);
  // 진하게 할 포스트잇 (쉼표로 이은 id — 아이콘 하나에 여러 장일 수 있다)
  const hot = useNoteHot();
  const editing = useNoteEditing();
  // 쓰는 중인 새 포스트잇: 아직 저장 전이라 밑줄은 없지만, 어디에 쓰는지 그 문구를 그 색으로 진하게
  const draft = useNoteDraft();
  const draftKey = draft?.anchor ? JSON.stringify([draft.anchor, draft.color]) : '';
  const ui = useNoteUi();
  // 펼쳐 둔 포스트잇 (문자열로 — 펼침이 바뀔 때만 다시 칠한다)
  const openKey = notes.filter((n) => ui[n.id]?.open).map((n) => n.id).join(',');
  const painted = useRef<{ id: Id; range: Range }[]>([]);
  // 클릭 처리는 한 번만 달아 두므로 최신 포스트잇은 ref로 읽는다
  const notesRef = useRef(notes);
  useEffect(() => { notesRef.current = notes; }, [notes]);

  // 칠하기: 포스트잇이 바뀌거나 본문이 다시 그려질 때마다 범위를 새로 찾는다
  useEffect(() => {
    const el = root.current;
    if (!el || !canPaint()) return;
    let frame = 0;
    const paint = () => {
      const out: { id: Id; range: Range; color: MarkColor }[] = [];
      for (const n of notes) {
        if (!n.blockId || !n.quote || n.occurrence == null) continue;
        const b = el.querySelector<HTMLElement>(`[data-mark-block="${n.blockId}"]`);
        const nodes = b ? textNodes(b) : [];
        if (!nodes.length) continue;
        const span = spanOf(nodes.map((t) => t.data).join(''), { quote: n.quote, occurrence: n.occurrence });
        const range = span && rangeFor(nodes, span.start, span.end);
        if (range) out.push({ id: n.id, range, color: n.color ?? 'yellow' });
      }
      painted.current = out.filter((p) => p.id !== 'draft');
      const strong = new Set(openKey ? openKey.split(',') : []);
      for (const id of hot.split(',')) if (id) strong.add(id);
      if (editing) strong.add(editing);
      if (draftKey) {
        const [a, color] = JSON.parse(draftKey) as [{ blockId: Id; quote: string; occurrence: number }, MarkColor];
        const b = el.querySelector<HTMLElement>(`[data-mark-block="${a.blockId}"]`);
        const nodes = b ? textNodes(b) : [];
        const span = nodes.length ? spanOf(nodes.map((t) => t.data).join(''), a) : null;
        const range = span && rangeFor(nodes, span.start, span.end);
        if (range) { out.push({ id: 'draft', range, color }); strong.add('draft'); }
      }
      // 펜 표시보다 위에 (같은 글자에 형광펜이 있어도 포스트잇 자리가 보이게)
      const hl = (ranges: Range[], priority: number) => { const h = new Highlight(...ranges); h.priority = priority; return h; };
      for (const c of PEN_COLORS) {
        CSS.highlights.set(BASE(c), hl(out.filter((p) => p.color === c && !strong.has(p.id)).map((p) => p.range), 1));
        CSS.highlights.set(HOT(c), hl(out.filter((p) => p.color === c && strong.has(p.id)).map((p) => p.range), 2));
      }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
    schedule();
    const mo = new MutationObserver(schedule);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => { mo.disconnect(); cancelAnimationFrame(frame); };
  }, [root, notes, hot, openKey, editing, draftKey]);

  useEffect(() => () => {
    if (canPaint()) for (const c of PEN_COLORS) { CSS.highlights.delete(BASE(c)); CSS.highlights.delete(HOT(c)); }
  }, []);

  // 밑줄 위 마우스·누르기: Highlight는 이벤트를 받지 않아 좌표로 찾는다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const hit = (x: number, y: number): Id | null => {
      for (const p of painted.current)
        for (const r of p.range.getClientRects())
          if (x >= r.left && x <= r.right && y >= r.top - 2 && y <= r.bottom + 4) return p.id;
      return null;
    };
    // 포스트잇 층도 본문(.read) 안에 있다 — 포스트잇·아이콘 위에서는 밑의 밑줄을 찾지 않는다
    const inPop = (e: Event) => !!(e.target as Element).closest?.('.note-layer > *');
    const onMove = (e: MouseEvent) => {
      if (inPop(e)) { el.style.cursor = ''; return; }
      const id = hit(e.clientX, e.clientY);
      el.style.cursor = id ? 'pointer' : '';
      // 포스트잇 쪽에서 올린 진하게는 건드리지 않는다
      if (!(e.target as Element).closest?.('[data-note]')) setNoteHot(id ?? '');
    };
    const onClick = (e: MouseEvent) => {
      if (inPop(e)) return;
      if (!window.getSelection()?.isCollapsed) return; // 글자를 고르던 중이면 펜툴 차례 (짧게 누르기만 창을 연다)
      const id = hit(e.clientX, e.clientY);
      const n = id && notesRef.current.find((x) => x.id === id);
      if (!n || !n.blockId || !n.quote || n.occurrence == null) return;
      // 같은 문구에 붙은 포스트잇을 한꺼번에: 하나라도 접혀 있으면 모두 펴고, 다 펴져 있으면 접는다
      const anchor = { blockId: n.blockId, quote: n.quote, occurrence: n.occurrence };
      const ids = notesRef.current.filter((x) => sameAnchor(anchor, x)).map((x) => x.id);
      const now = getNoteUi();
      const open = ids.some((x) => !now[x]?.open);
      toggleNotes(ids, open);
      if (open) ids.forEach(bringNoteToFront);
    };
    // 포스트잇에 마우스를 올리면 그 밑줄을 진하게
    const onOver = (e: MouseEvent) => {
      const note = (e.target as Element).closest?.<HTMLElement>('[data-note]');
      if (note) setNoteHot(note.dataset.note ?? '');
      else if (!el.contains(e.target as Node)) setNoteHot('');
    };
    el.addEventListener('mousemove', onMove);
    el.addEventListener('click', onClick);
    document.addEventListener('mouseover', onOver);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('click', onClick);
      document.removeEventListener('mouseover', onOver);
      el.style.cursor = '';
    };
  }, [root]);

  return null;
}
