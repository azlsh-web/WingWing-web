/**
 * 포스트잇 창: 3열 대신 포스트잇이 붙은 자리에서 보고 고친다.
 * - 문구 창: 점선 밑줄을 누르거나 펜툴 [포스트잇으로] → 그 문구 바로 아래(폰은 위 — 키보드에 가리지 않게)에 그 문구의 포스트잇들 + ＋.
 * - 단원 창: 단원 제목 옆 📝 → 문구 없는 포스트잇(＋로 붙인 것, 본문을 다시 써서 문구를 못 찾는 것)들 + ＋.
 * 본문(.read) 안에 absolute로 두어 스크롤하면 같이 움직인다. 창 바깥을 누르거나 Esc면 닫힌다(쓰던 글은 저장).
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { StickyNote } from 'lucide-react';
import { useNotes } from '../../../data/DataProvider';
import type { Id, SubjectSnapshot, UserNote } from '../../../types/schema';
import { NoteList } from './Postits';
import { openNotePop, sameAnchor, useNotePop, usePlacedNotes } from './noteStore';
import { rangeFor, spanOf, textNodes } from './pen';
import { useSubjectView } from './view';

const GAP = 6;
/** 폰: 키보드가 아래에서 올라오니 문구 위에 띄운다 */
const above = () => window.matchMedia('(hover: none)').matches;

/** 창을 붙일 곳: 문구면 그 문구의 마지막 줄(폰은 첫 줄) 왼쪽 끝, 단원이면 제목 옆 📝 바로 아래 오른쪽 끝 */
function target(root: HTMLElement, nodeId: Id, anchor?: { blockId: Id; quote: string; occurrence: number }): { rect: DOMRect; right: boolean; up: boolean } | null {
  if (anchor) {
    const b = root.querySelector<HTMLElement>(`[data-mark-block="${anchor.blockId}"]`);
    const nodes = b ? textNodes(b) : [];
    const span = nodes.length ? spanOf(nodes.map((t) => t.data).join(''), anchor) : null;
    const rects = span ? rangeFor(nodes, span.start, span.end)?.getClientRects() : undefined;
    const up = above();
    if (rects?.length) return { rect: up ? rects[0]! : rects[rects.length - 1]!, right: false, up };
  }
  // 단원 창은 제목 바로 아래라 폰에서도 키보드에 덜 가린다 — 아래로
  const btn = root.querySelector<HTMLElement>(`[data-unit="${nodeId}"] .unit-note`);
  return btn ? { rect: btn.getBoundingClientRect(), right: true, up: false } : null;
}

export function NotePop({ root, snap, urls }: { root: RefObject<HTMLElement | null>; snap: SubjectSnapshot; urls: Map<string, string> }) {
  const state = useNotePop();
  const placed = usePlacedNotes();
  const box = useRef<HTMLDivElement>(null);
  // 어느 창의 자리인지(key)도 같이 — 자리를 잡기 전에는 목록을 그리지 않는다.
  // 먼저 그리면 입력칸이 숨은 창(본문 맨 아래 기본 자리)에서 포커스를 받으려다 실패하거나, 그 자리로 화면이 튄다
  const [pos, setPos] = useState<{ key: string; left: number; top: number; up: boolean } | null>(null);
  const key = !state ? '' : state.anchor
    ? `${state.anchor.blockId}:${state.anchor.occurrence}:${state.anchor.quote}:${state.adding ? 'new' : ''}`
    : `unit:${state.nodeId}`;

  // 자리 잡기: 열 때, 그리고 본문이 다시 흐르거나(창 크기·그림 로드) 창 안 글이 늘어날 때
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !state) return; // 닫히면 그리지 않는다 — 다음에 열 때 그리기 전에(layout) 새 자리를 잡는다
    let frame = 0;
    const place = () => {
      const t = target(el, state.nodeId, state.anchor);
      if (!t) return;
      const { rect: r } = t;
      const base = el.getBoundingClientRect();
      // 위에 띄울 자리가 지금 보이는 칸 안에 없으면(맨 위 문구, 포스트잇이 많아 창이 길 때) 아래로 — 화면 위로 잘리지 않게
      const visibleTop = Math.max(base.top, el.closest<HTMLElement>('.col-scroll')?.getBoundingClientRect().top ?? 0);
      const up = t.up && r.top - visibleTop >= (box.current?.offsetHeight ?? 0) + GAP;
      const width = box.current?.offsetWidth ?? 320;
      const left = Math.min(Math.max((t.right ? r.right - width : r.left) - base.left, 0), Math.max(base.width - width, 0));
      setPos({ key, left, top: (up ? r.top : r.bottom) - base.top + (up ? -GAP : GAP), up });
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
    place();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    if (box.current) ro.observe(box.current); // 창 안 글이 늘면(폰은 위로 띄울 자리가 모자랄 수 있다) 다시
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); window.removeEventListener('resize', schedule); };
  }, [root, state, key]);

  // 바깥을 누르면 닫는다. 쓰던 칸은 먼저 blur로 저장시킨다(지워지는 칸은 blur가 오지 않는다).
  // 펜 도구줄은 같이 뜨는 짝이라 눌러도 닫지 않는다. 밑줄을 누르면 NoteAnchors가 그 문구 창을 다시 연다
  useEffect(() => {
    if (!state) return;
    const close = () => {
      const a = document.activeElement;
      if (a instanceof HTMLElement && box.current?.contains(a)) a.blur();
      openNotePop(null);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (box.current?.contains(t) || t.closest?.('.pen-bar, .note-pop-open')) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      // 입력칸 안 Esc는 고치기 취소 — 한 번 더 누르면 닫힌다
      if (e.key === 'Escape' && !(e.target as Element).closest?.('textarea')) close();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey); };
  }, [state]);

  if (!state) return null;
  const ready = pos?.key === key;
  const anchor = state.anchor;
  const filter = anchor ? (n: UserNote) => sameAnchor(anchor, n) : (n: UserNote) => !placed.has(n.id);
  return (
    <div ref={box} className={`note-pop ${ready && pos.up ? 'up' : ''}`} role="dialog" aria-label="포스트잇"
      style={ready ? { left: pos.left, top: pos.top } : { visibility: 'hidden', left: 0, top: 0 }}>
      {ready && <NoteList key={key} snap={snap} nodeId={state.nodeId} anchor={anchor} adding={state.adding} filter={filter} legacy={!anchor} urls={urls} />}
    </div>
  );
}

/** 단원 제목 옆 📝: 문구 없는 포스트잇이 있으면 늘 보이고, 없으면 PC는 제목에 올렸을 때만(폰은 흐리게 늘) */
export function UnitNoteButton({ snap, nodeId, label }: { snap: SubjectSnapshot; nodeId: Id; label: string }) {
  const { notes } = useNotes(snap.subject.id);
  const placed = usePlacedNotes();
  const state = useNotePop();
  const { canEdit } = useSubjectView();
  const has = notes.some((n) => n.nodeId === nodeId && !placed.has(n.id))
    || (canEdit === true && snap.blocks.some((b) => b.nodeId === nodeId && b.kind === 'postit'));
  const open = !!state && !state.anchor && state.nodeId === nodeId;
  return (
    <button type="button" className={`unit-note note-pop-open ${has ? 'has' : ''}`} aria-pressed={open} aria-label={`${label} 포스트잇`} title="포스트잇"
      onClick={(e) => { e.stopPropagation(); openNotePop(open ? null : { nodeId }); }}>
      <StickyNote size={16} aria-hidden />
    </button>
  );
}
