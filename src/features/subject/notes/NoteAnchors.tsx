/**
 * 포스트잇 주석: 펜툴로 고른 문구에 붙인 내 포스트잇은 본문 그 문구에 점선 밑줄로 보인다.
 * 펜 표시처럼 CSS Custom Highlight로만 칠한다 — 본문 DOM·콘텐츠는 그대로.
 * 밑줄을 짧게 누르면 그 문구의 포스트잇이 펼쳐지고(다 펼쳐져 있으면 접힌다), 포스트잇·깃발에 마우스를 올리면 밑줄이 진해진다.
 * 포스트잇을 지우면 같은 행이라 밑줄도 사라진다. 깃발·펼친 자리는 NoteBoard가 그린다.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useNotes } from '../../../data/DataProvider';
import type { Id } from '../../../types/schema';
import { bringNoteToFront, getNoteUi, sameAnchor, setNotesOpen } from './noteStore';
import { rangeFor, spanOf, textNodes } from './pen';

const BASE = 'note-anchor';
const HOT = 'note-anchor-hot';
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS;

export function NoteAnchors({ root, subjectId }: { root: RefObject<HTMLElement | null>; subjectId: Id }) {
  const { notes } = useNotes(subjectId);
  const [hot, setHot] = useState<Id | null>(null);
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
      const out: { id: Id; range: Range }[] = [];
      for (const n of notes) {
        if (!n.blockId || !n.quote || n.occurrence == null) continue;
        const b = el.querySelector<HTMLElement>(`[data-mark-block="${n.blockId}"]`);
        const nodes = b ? textNodes(b) : [];
        if (!nodes.length) continue;
        const span = spanOf(nodes.map((t) => t.data).join(''), { quote: n.quote, occurrence: n.occurrence });
        const range = span && rangeFor(nodes, span.start, span.end);
        if (range) out.push({ id: n.id, range });
      }
      painted.current = out;
      CSS.highlights.set(BASE, new Highlight(...out.filter((p) => p.id !== hot).map((p) => p.range)));
      CSS.highlights.set(HOT, new Highlight(...out.filter((p) => p.id === hot).map((p) => p.range)));
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
    schedule();
    const mo = new MutationObserver(schedule);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => { mo.disconnect(); cancelAnimationFrame(frame); };
  }, [root, notes, hot]);

  useEffect(() => () => {
    if (canPaint()) { CSS.highlights.delete(BASE); CSS.highlights.delete(HOT); }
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
    // 포스트잇 층도 본문(.read) 안에 있다 — 포스트잇·깃발 위에서는 밑의 밑줄을 찾지 않는다
    const inPop = (e: Event) => !!(e.target as Element).closest?.('.note-layer > *');
    const onMove = (e: MouseEvent) => {
      if (inPop(e)) { el.style.cursor = ''; return; }
      const id = hit(e.clientX, e.clientY);
      el.style.cursor = id ? 'pointer' : '';
      // 포스트잇 쪽에서 올린 진하게는 건드리지 않는다
      if (!(e.target as Element).closest?.('[data-note]')) setHot(id);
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
      const ui = getNoteUi();
      const open = ids.some((x) => !ui[x]?.open);
      setNotesOpen(ids, open);
      if (open) ids.forEach(bringNoteToFront);
    };
    // 포스트잇에 마우스를 올리면 그 밑줄을 진하게
    const onOver = (e: MouseEvent) => {
      const note = (e.target as Element).closest?.<HTMLElement>('[data-note]');
      if (note) setHot(note.dataset.note ?? null);
      else if (!el.contains(e.target as Node)) setHot(null);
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
