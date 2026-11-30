/** 접힌 아이콘과 펼친 종이가 같은 자리를 쓴다. 이전 포스트잇은 문구나 단원 제목에서 그 자리를 찾는다. */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useNotes } from '../../../data/DataProvider';
import type { ContentBlock, Id, MarkColor, NoteAnchor, SubjectSnapshot, UserNote } from '../../../types/schema';
import { DraftCard, LegacyCard, MyNoteCard, type CardPlace } from './Postits';
import { DRAFT_ID, bringNoteToFront, moveNotes, patchNoteDraft, toggleNotes, useNoteDraft, useNoteEditing, useNoteFront, useNoteHot, useNoteMotion, useNoteUi, type NotePosition, type NoteUi } from './noteStore';
import { cardSpot, cascadeCards, spreadPins } from './noteLayout';
import { anchorRange, clampPin } from './noteTap';
import { useSubjectView } from './view';
import { NotePin } from './NotePin';

/** 펼친 포스트잇 폭 (좁은 화면은 본문 칸에 맞춘다) */
const CARD_W = 280;
const CARD_INSET = 8;

/**
 * 본문에서 찾은 자리 (본문 칸 기준 좌표).
 * pin = 아이콘 열쇠(같은 문구·같은 단원이면 같은 아이콘)
 */
type Box = [left: number, top: number, right: number, bottom: number];
/** marks = 붙인 문구가 차지한 줄들(단원 포스트잇은 제목 줄) — 이걸 덮은 포스트잇이 비켜 준다 */
type Spot = { pin: string; placed: boolean; marks: Box[]; exact?: boolean };
type Pin = { x: number; y: number; baseX?: number; baseY?: number };
type Layout = { area: number; visibleLeft: number; visibleRight: number; spots: Record<string, Spot>; pins: Record<string, Pin>; draft?: Spot };
type NoteLocation = { id: string; nodeId?: Id; anchor?: NoteAnchor; position?: NotePosition; pinOffset?: NoteUi['pinOffset'] };

/** 이전에 종이만 옮겼던 거리도 접힌 자리에 반영한다. */
function noteOffset(ui?: NoteUi): NoteUi['pinOffset'] {
  if (!ui) return undefined;
  const { pinOffset, dx, dy } = ui;
  if (dx == null && dy == null) return pinOffset;
  return { x: (pinOffset?.x ?? 0) + (dx ?? 0), y: (pinOffset?.y ?? 0) + (dy ?? 0) };
}

const anchorOf = (n: UserNote): NoteAnchor | undefined =>
  n.blockId && n.quote && n.occurrence != null ? { blockId: n.blockId, quote: n.quote, occurrence: n.occurrence } : undefined;

/** 화면에 보일 첫 줄 (아이콘 이름표) */
const firstLine = (text: string) => text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';

/** 요소 안 첫 글자의 자리 (단원 제목) */
function firstCharRect(el: Element): DOMRect | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
  const t = walker.nextNode() as Text | null;
  if (!t) return null;
  const i = Math.max(t.data.search(/\S/), 0);
  const r = document.createRange();
  r.setStart(t, i);
  r.setEnd(t, i + 1);
  return r.getBoundingClientRect();
}

function measure(el: HTMLElement, items: NoteLocation[], draft: NoteLocation | null): Layout {
  const base = el.getBoundingClientRect();
  const pane = el.closest<HTMLElement>('.col-2');
  // 가로로 이동해도 종이 폭과 끌기 범위는 본문 좌표에서 그대로 둔다.
  const visibleLeft = pane ? pane.getBoundingClientRect().left + pane.clientLeft - base.left - pane.scrollLeft + CARD_INSET : 0;
  const visibleRight = pane ? visibleLeft + pane.clientWidth - 2 * CARD_INSET : base.width;
  const pins: Record<string, Pin> = {};
  const oldPins: typeof pins = {};
  // 크기를 키워도 이전 아이콘의 가운데는 제자리에 둔다.
  const oldPinAt = (key: string, r: DOMRect) => { oldPins[key] ??= { x: r.left - base.left - 20, y: r.top - base.top - 1 }; };
  const placeOf = ({ id, nodeId, anchor, position }: NoteLocation): Spot | null => {
    const unit = nodeId ? el.querySelector<HTMLElement>(`.read-box[data-unit="${CSS.escape(nodeId)}"]`) : null;
    if (position && unit?.getClientRects().length && Number.isFinite(position.x) && Number.isFinite(position.y)) {
      const rect = unit.getBoundingClientRect();
      const pin = `p:${id}`;
      const x = position.unit === 'px' ? position.x : rect.width * position.x;
      const y = position.unit === 'px' ? position.y : rect.height * position.y;
      pins[pin] = {
        x: rect.left - base.left + Math.max(0, Math.min(rect.width, x)),
        y: rect.top - base.top + Math.max(0, Math.min(rect.height, y)),
      };
      return { pin, placed: true, marks: [], exact: true };
    }
    if (anchor) {
      const range = anchorRange(el, anchor);
      const rects = range?.getClientRects();
      const r = rects?.[0];
      if (r) {
        const key = `q:${anchor.blockId}:${anchor.occurrence}:${anchor.quote}`;
        oldPinAt(key, r);
        const marks = Array.from(rects!, (q): Box => [q.left - base.left, q.top - base.top, q.right - base.left, q.bottom - base.top]);
        return { pin: key, placed: true, marks };
      }
    }
    const head = unit?.querySelector('.read-box-head');
    if (!head) return null;
    const r = firstCharRect(head.querySelector('h2') ?? head) ?? head.getBoundingClientRect();
    const key = `u:${nodeId}`;
    oldPinAt(key, r);
    const h = head.getBoundingClientRect();
    return { pin: key, placed: false, marks: [[h.left - base.left, h.top - base.top, h.right - base.left, h.bottom - base.top]] };
  };
  const spots: Record<string, Spot> = {};
  for (const it of items) { const spot = placeOf(it); if (spot) spots[it.id] = spot; }
  if (draft) { const spot = placeOf(draft); if (spot) spots[draft.id] = spot; }
  const xs = spreadPins(Object.entries(oldPins).map(([key, p]) => ({ key, ...p })));
  for (const [key, p] of Object.entries(oldPins)) pins[key] = { x: Math.round(clampPin(xs.get(key) ?? p.x, base.width) + 14), y: Math.round(p.y + 7) };
  // 예전 문구의 밑줄은 그대로 두고 아이콘과 종이만 새 자리에서 만난다.
  for (const { id, pinOffset } of draft ? [...items, draft] : items) {
    const spot = spots[id];
    if (!spot || !pinOffset || !Number.isFinite(pinOffset.x) || !Number.isFinite(pinOffset.y)) continue;
    const at = pins[spot.pin]!;
    const pin = JSON.stringify([spot.pin, pinOffset.x, pinOffset.y]);
    pins[pin] = {
      x: Math.min(visibleRight, Math.max(visibleLeft, at.x + pinOffset.x)),
      y: at.y + pinOffset.y, baseX: at.x, baseY: at.y,
    };
    spots[id] = { ...spot, pin, exact: true };
  }
  return { area: Math.round(base.width), visibleLeft, visibleRight, spots, pins, draft: spots[DRAFT_ID] };
}

export function NoteBoard({ root, snap, urls }: { root: RefObject<HTMLElement | null>; snap: SubjectSnapshot; urls: Map<string, string> }) {
  const { notes } = useNotes(snap.subject.id);
  const { canEdit, readOnly } = useSubjectView();
  const ui = useNoteUi();
  const motion = useNoteMotion();
  const hot = useNoteHot();
  const editing = useNoteEditing();
  const draft = useNoteDraft();
  const front = useNoteFront();
  const [focusId, setFocusId] = useState<string | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  // 본문 글자를 끌어 고르는 동안에는 펼친 포스트잇이 모두 비켜 준다 — 그 밑 글자까지 이어서 고를 수 있게(포스트잇 안 글자를 고를 때는 빼고).
  // "고르는 동안"만: 누르고 있거나 고르기가 막 바뀐 1.5초 안(폰 손잡이 끌기는 pointer가 오지 않는다). 남은 고르기가 포스트잇을 계속 숨기지 않게
  const [selecting, setSelecting] = useState(false);
  useLayoutEffect(() => {
    let pressing = false;
    let timer = 0;
    const inBody = () => {
      const sel = window.getSelection();
      const a = sel && !sel.isCollapsed ? sel.anchorNode : null;
      const at = a && (a.nodeType === Node.ELEMENT_NODE ? (a as Element) : a.parentElement);
      return !!at && !!root.current?.contains(at) && !at.closest('.note-layer');
    };
    const settle = () => setSelecting(pressing && inBody());
    const onSel = () => {
      window.clearTimeout(timer);
      const on = inBody();
      setSelecting(on);
      if (on) timer = window.setTimeout(settle, 1500);
    };
    const onDown = () => { pressing = true; };
    const onUp = () => { pressing = false; window.clearTimeout(timer); timer = window.setTimeout(settle, 0); };
    document.addEventListener('selectionchange', onSel);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', onSel);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
    };
  }, [root]);
  const [layout, setLayout] = useState<Layout | null>(null);

  // 예전 콘텐츠 블록 포스트잇: 관리자만 (열람자에게 남의 메모가 보이지 않게). 단원 제목에
  const legacy: ContentBlock[] = canEdit ? snap.blocks.filter((b) => b.kind === 'postit') : [];
  const items: NoteLocation[] = [
    ...notes.map((n) => ({ id: n.id, nodeId: n.nodeId, anchor: anchorOf(n), position: ui[n.id]?.position, pinOffset: noteOffset(ui[n.id]) })),
    ...legacy.map((b) => ({ id: b.id, nodeId: b.nodeId, pinOffset: noteOffset(ui[b.id]) })),
  ];
  // 자리를 다시 잡아야 할 때만 바뀌는 열쇠 (글을 고칠 때마다 다시 재지 않게)
  const itemsKey = JSON.stringify(items);
  const draftKey = draft ? JSON.stringify({ id: DRAFT_ID, nodeId: draft.nodeId, position: draft.position, pinOffset: draft.pinOffset }) : '';

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || readOnly) return;
    const list = JSON.parse(itemsKey) as NoteLocation[];
    const at = draftKey ? (JSON.parse(draftKey) as NoteLocation) : null;
    let frame = 0;
    let last = '';
    const place = () => {
      // 본문이 감춰져 있으면(클로즈북 가림) 재지 않는다 — 다시 보이면 크기가 바뀌어 곧 다시 잰다
      if (!el.isConnected || !el.getClientRects().length) return;
      const next = measure(el, list, at);
      const key = JSON.stringify(next);
      if (key !== last) { last = key; setLayout(next); }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
    place();
    // 본문 칸 크기: 반반 열고 닫기 · 창 크기 · 글씨 크기 · 펫쌤 켜고 끄기 · 그림 로드
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    const pane = el.closest('.col-2');
    if (pane) ro.observe(pane);
    // 본문이 다시 그려지거나 본문 안 class가 바뀌면(고치기 · 문제 항목 강조 · 듣는 줄) 다시. 포스트잇 층 안의 변화는 본문 자리와 상관없다.
    // style은 보지 않는다 — 밑줄 위 손 모양(NoteAnchors)이 본문 style을 바꾼다
    const mo = new MutationObserver((records) => { if (records.some((r) => !layer.current?.contains(r.target))) schedule(); });
    mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'data-peek-veil'] });
    // 스크롤 칸이 바뀌거나 스크롤로 무언가 펼쳐질 수 있다 — 멈춘 뒤 한 번
    let still = 0;
    const onScroll = () => { window.clearTimeout(still); still = window.setTimeout(schedule, 150); };
    // 본문을 누르는 순간에도 (누른 뒤 그리는 것이 지금 자리를 쓰게)
    const onDown = (e: PointerEvent) => { if (e.target instanceof Node && el.contains(e.target)) schedule(); };
    // 안전망: 놓친 변화가 있어도 곧 제자리 (바뀐 게 없으면 다시 그리지 않는다). 탭이 감춰져 있으면 쉬고, 돌아오면 바로
    const heal = window.setInterval(() => { if (document.visibilityState === 'visible') schedule(); }, 1500);
    const fonts = document.fonts as FontFaceSet | undefined;
    window.addEventListener('resize', schedule);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('visibilitychange', schedule);
    fonts?.addEventListener('loadingdone', schedule);
    return () => {
      cancelAnimationFrame(frame); window.clearTimeout(still); window.clearInterval(heal);
      ro.disconnect(); mo.disconnect();
      window.removeEventListener('resize', schedule);
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('visibilitychange', schedule);
      fonts?.removeEventListener('loadingdone', schedule);
    };
  }, [root, itemsKey, draftKey, readOnly]);

  // 펼친 포스트잇 높이 (겹치지 않게 쌓을 때 쓴다). 글을 고치거나 그림이 뜨면 다시 잰다
  const [heights, setHeights] = useState<Record<string, number>>({});
  const openKey = items.filter(({ id }) => ui[id]?.open).map(({ id }) => id).join(',') + (draft ? `,${DRAFT_ID}` : '');
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el) return;
    const read = () => {
      const next: Record<string, number> = {};
      el.querySelectorAll<HTMLElement>('.note-card[data-ui]').forEach((c) => { next[c.dataset.ui!] = c.offsetHeight; });
      setHeights((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    read();
    const ro = new ResizeObserver(read);
    el.querySelectorAll('.note-card').forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [openKey, layout]);

  const width = layout ? Math.min(CARD_W, Math.max(layout.area - 8, 160)) : CARD_W;
  const z = (id: string) => 1 + front.indexOf(id) + 1;

  // 기존 문구 한 곳에 붙은 여러 장만 차례대로 펼친다.
  const stacked = (() => {
    if (!layout) return new Map<string, number>();
    const list = items.filter(({ id }) => ui[id]?.open && layout.spots[id])
      .map(({ id }) => {
        const { pin } = layout.spots[id]!;
        return { id, group: pin, top: layout.pins[pin]!.y, height: heights[id] ?? 80 };
      });
    return cascadeCards(list);
  })();

  /** 보이는 자리 + 끈 만큼 옮긴 뒤 본문 칸 안으로 맞춘 자리를, 기본 자리에서 얼마나 옮겼는지로 기억한다 */
  const placeFor = (id: string, spot: Spot, save: (dx: number, dy: number) => void): CardPlace => {
    const { pins, visibleLeft, visibleRight } = layout!;
    const pin = pins[spot.pin]!;
    const usableWidth = Math.max(0, visibleRight - visibleLeft);
    const cardWidth = Math.min(spot.exact ? CARD_W : width, usableWidth);
    const bounded = (x: number, y: number) => {
      const at = cardSpot(x - visibleLeft, y, cardWidth, usableWidth);
      return { left: at.left + visibleLeft, top: at.top };
    };
    const shown = bounded(pin.x, stacked.get(id) ?? pin.y);
    // 종이만 안쪽으로 옮겨도 접히는 위치와 펼침 표시는 아이콘 위치를 따른다.
    const pinX = pin.x - shown.left;
    return {
      ...shown, width: cardWidth, z: z(id), motion: motion[id],
      pinX: spot.exact && shown.top === pin.y ? pinX : undefined,
      origin: `${pinX}px ${pin.y - shown.top}px`,
      limitDrag: (dx, dy) => {
        const at = bounded(shown.left + dx, shown.top + dy);
        return { x: at.left - shown.left, y: at.top - shown.top };
      },
      onMove: (dx, dy) => save(shown.left + dx - (pin.baseX ?? pin.x), shown.top + dy - (pin.baseY ?? pin.y)),
    };
  };

  // 지금 보는 포스트잇: 쓰는 새 칸 > 고치는 것 > 마우스를 올린 것(아이콘·종이·밑줄)
  const active = draft ? [DRAFT_ID] : editing ? [editing] : hot.split(',').filter(Boolean);
  const activeMarks = layout ? active.flatMap((a) => (a === DRAFT_ID ? layout.draft?.marks : layout.spots[a]?.marks) ?? []) : [];
  const overlaps = (b: Box) => activeMarks.some((m) => b[0] < m[2] && m[0] < b[2] && b[1] < m[3] + 2 && m[1] - 2 < b[3]);

  const noteById = new Map(notes.map((n) => [n.id, n]));
  const textOf = (id: string) => firstLine(noteById.get(id)?.markdown ?? snap.revisions[id]?.markdown ?? '');
  // 펼친 포스트잇 자리 (그리기 전에 — 비켜 주기에 쓴다)
  const cards = new Map<string, { place: CardPlace; spot: Spot }>();
  if (layout) for (const { id } of items) {
    const spot = layout.spots[id];
    const off = ui[id];
    if (!spot || !off?.open) continue;
    const place = placeFor(id, spot, (x, y) => moveNotes([id], x, y));
    const box: Box = [place.left, place.top, place.left + place.width, place.top + (heights[id] ?? 80)];
    cards.set(id, { spot, place: { ...place, yielding: selecting || (!active.includes(id) && overlaps(box)) } });
  }
  const draftPlace = layout?.draft && draft ? { ...placeFor(DRAFT_ID, layout.draft, (x, y) => patchNoteDraft({ pinOffset: { x, y } })), z: 1000 } : null;
  // 아이콘마다 그 자리의 포스트잇들 (만든 순서)
  const byPin = new Map<string, string[]>();
  if (layout) for (const { id } of items) { const s = layout.spots[id]; if (s) byPin.set(s.pin, [...(byPin.get(s.pin) ?? []), id]); }

  if (readOnly) return null;
  return (
    <div className="note-layer" ref={layer}>
      {layout && [...byPin].map(([key, all]) => {
        const ids = all.filter((id) => !ui[id]?.open);
        const at = layout.pins[key];
        if (!at || !ids.length) return null;
        const colors: MarkColor[] = ids.map((id) => noteById.get(id)?.color ?? 'yellow');
        const names = ids.map(textOf).filter(Boolean);
        return (
          <NotePin key={ids.join(',')} at={at} ids={ids} colors={colors} names={names}
            onOpen={() => {
              const first = ids[0]!;
              toggleNotes(ids, true);
              bringNoteToFront(first);
              // 폰의 탭 뒤에 이어지는 클릭이 방금 연 입력창을 벗어나게 하지 않도록 기다린다.
              requestAnimationFrame(() => { setFocusId(first); });
            }}
            limitDrag={(pin, dx, dy) => {
              const body = pin.closest('.note-layer')?.getBoundingClientRect();
              const pane = pin.closest<HTMLElement>('.col-scroll');
              if (!body || !pane) return { x: 0, y: 0 };
              const rect = pane.getBoundingClientRect();
              const left = rect.left + pane.clientLeft - body.left + CARD_INSET;
              const top = rect.top + pane.clientTop - body.top + CARD_INSET;
              const x = Math.min(left + pane.clientWidth - 2 * CARD_INSET, Math.max(left, at.x + dx));
              const y = Math.min(top + pane.clientHeight - 2 * CARD_INSET, Math.max(top, at.y + dy));
              return { x: x - at.x, y: y - at.y };
            }}
            onMove={(dx, dy) => {
              if (dx || dy) moveNotes(ids, at.x + dx - (at.baseX ?? at.x), at.y + dy - (at.baseY ?? at.y));
            }} />
        );
      })}
      {layout && items.map(({ id }) => {
        const card = cards.get(id);
        if (!card) return null;
        const { place, spot } = card;
        const note = noteById.get(id);
        const focus = focusId === id && front.at(-1) === id;
        if (note) return <MyNoteCard key={id} note={note} place={place} lost={!spot.placed && !!anchorOf(note)} focus={focus} />;
        const block = legacy.find((b) => b.id === id);
        return block ? <LegacyCard key={id} block={block} rev={snap.revisions[block.id]} snap={snap} urls={urls} place={place} focus={focus} /> : null;
      })}
      {draftPlace && draft && <DraftCard key={draft.token} draft={draft} subjectId={snap.subject.id} place={draftPlace} />}
    </div>
  );
}
