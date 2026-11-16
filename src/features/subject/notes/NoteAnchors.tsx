/**
 * 포스트잇 주석: 펜툴로 고른 문구에 붙인 내 포스트잇은 본문 그 문구에 점선 밑줄로 보인다.
 * 펜 표시처럼 CSS Custom Highlight로만 칠한다 — 본문 DOM·콘텐츠는 그대로.
 * 밑줄을 누르면 그 포스트잇으로 가서 반짝이고, 포스트잇에 마우스를 올리면 밑줄이 진해진다.
 * 포스트잇을 지우면 같은 행이라 밑줄도 사라진다.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useNotes } from '../../../data/DataProvider';
import type { Id } from '../../../types/schema';
import { onAnchorJump } from './anchorJump';
import { rangeFor, spanOf, textNodes } from './pen';

const BASE = 'note-anchor';
const HOT = 'note-anchor-hot';
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS;

/** 포스트잇 한 장을 찾아 보이게 하고 반짝인다. 3열이 활성 단원을 따라 다시 그려질 수 있어 몇 프레임 기다린다 */
function flashNote(id: Id, tries = 10) {
  const el = document.querySelector<HTMLElement>(`[data-note="${id}"]`);
  if (!el) { if (tries > 0) requestAnimationFrame(() => flashNote(id, tries - 1)); return; }
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  el.classList.remove('flash');
  void el.offsetWidth; // 연달아 눌러도 다시 반짝이게
  el.classList.add('flash');
}

export function NoteAnchors({ root, subjectId }: { root: RefObject<HTMLElement | null>; subjectId: Id }) {
  const { notes } = useNotes(subjectId);
  const [hot, setHot] = useState<Id | null>(null);
  const painted = useRef<{ id: Id; range: Range }[]>([]);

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

  useEffect(() => () => { if (canPaint()) { CSS.highlights.delete(BASE); CSS.highlights.delete(HOT); } }, []);

  // 포스트잇 문구 콜아웃을 누르면: 본문 그 문구로 가서 밑줄을 몇 번 깜빡인다
  useEffect(() => {
    const timers: number[] = [];
    const off = onAnchorJump((id) => {
      const p = painted.current.find((x) => x.id === id);
      const at = p?.range.startContainer.parentElement;
      if (!at) return;
      at.scrollIntoView({ block: 'center', behavior: 'smooth' });
      timers.forEach(clearTimeout);
      timers.length = 0;
      for (let i = 0; i < 6; i++) timers.push(window.setTimeout(() => setHot(i % 2 ? null : id), 250 + i * 200));
    });
    return () => { off(); timers.forEach(clearTimeout); };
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
    const onMove = (e: MouseEvent) => {
      const id = hit(e.clientX, e.clientY);
      el.style.cursor = id ? 'pointer' : '';
      // 포스트잇 쪽에서 올린 진하게는 건드리지 않는다
      if (!(e.target as Element).closest?.('[data-note]')) setHot(id);
    };
    const onClick = (e: MouseEvent) => {
      if (!window.getSelection()?.isCollapsed) return; // 글자를 고르던 중이면 펜툴 차례
      const id = hit(e.clientX, e.clientY);
      if (id) flashNote(id);
    };
    // 포스트잇에 마우스를 올리면 그 밑줄을 진하게 (3열은 본문 밖이라 문서에서 듣는다)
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
