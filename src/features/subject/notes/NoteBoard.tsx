/**
 * 포스트잇 층: 자리는 하나(P) — 접힌 아이콘의 왼쪽 위 = 펼친 종이의 왼쪽 위. 끌어 놓으면 놓은 왼쪽 위가 새 P.
 * 칸 가장자리 여유·넘칠 때 안쪽으로 밀기는 모두 noteLayout의 fitBox 하나로 한다. 이전 포스트잇은 문구나 단원 제목에서 P를 찾는다.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useNotes } from '../../../data/DataProvider';
import type { ContentBlock, Id, MarkColor, NoteAnchor, NotePlace, UserNote } from '../../../types/schema';
import type { SnapshotBase } from '../../../data/port';
import { useToast } from '../../../ui';
import { DraftCard, LegacyCard, MyNoteCard, type CardPlace } from './Postits';
import { DRAFT_ID, bringNoteToFront, patchNoteDraft, placeNotes, toggleNotes, useNoteDraft, useNoteEditing, useNoteFront, useNoteHot, useNoteMotion, useNoteUi, type NotePosition, type NoteUi } from './noteStore';
import { PIN_SIZE, ROOM, SIDE, cardWidth, cascadeCards, fitBox, fromPlace, resizeBox, spreadPins, toPlace, type Bounds, type Point, type UnitBox } from './noteLayout';
import { local, measureUnits, zoomOf } from './noteUnits';
import { anchorRange, clampPin } from './noteTap';
import { useSubjectView } from './view';
import { NotePin } from './NotePin';

/** 펼친 포스트잇 기본 폭 (좁은 화면은 개념 칸에서 양쪽 여유를 뺀 만큼). 표가 더 넓으면 표에 맞춰 넓어진다 */
const CARD_W = 280;

/** 안의 표가 접히지 않고 다 보이는 종이 폭 (표가 없으면 0). 재는 동안만 표 폭 제한을 푼다 — 편집기 밖(종이)의 class라 편집기는 모른다 */
function tableWidth(card: HTMLElement): number {
  const tables = card.querySelectorAll<HTMLElement>('.nc-body table');
  if (!tables.length) return 0;
  card.classList.add('measuring');
  let want = 0;
  tables.forEach((t) => {
    const inner = t.closest<HTMLElement>('.ed-prose, .ui-markdown');
    if (inner) want = Math.max(want, t.offsetWidth + parseFloat(getComputedStyle(t).marginRight || '0') + card.offsetWidth - inner.clientWidth);
  });
  card.classList.remove('measuring');
  return Math.ceil(want) + 1;
}
const HALF = PIN_SIZE / 2;

/** 본문 층 좌표의 상자 [왼, 위, 오른, 아래] */
type Box = [left: number, top: number, right: number, bottom: number];
/**
 * 포스트잇 하나의 자리. pin = 아이콘 열쇠(같은 자리 P의 포스트잇은 한 아이콘에 모인다).
 * marks = 예전 문구 포스트잇이 붙은 줄들(단원 포스트잇은 제목 줄) — 이걸 덮은 포스트잇이 비켜 준다
 */
type Spot = { pin: string; placed: boolean; marks: Box[]; /** 예전 버전이 이 기기에 적은 자리에서 왔다 → 서버 place로 옮길 것 */ local?: boolean };
/** 손으로 늘린 종이 크기 (본문 px). 없는 쪽은 자동 */
type Size = { w?: number; h?: number };
/** points[pin] = P: 접힌 아이콘의 왼쪽 위 = 펼친 종이의 왼쪽 위 (noteLayout 머리말). units: 놓은 자리 ↔ P 바꾸기용 */
type Layout = { bounds: Bounds; /** 화면 16px을 본문 px로 (ROOM / 글자 배율) */ room: number; units: UnitBox[]; spots: Record<string, Spot>; points: Record<string, Point>; draft?: Spot };
/** place = 놓은 자리(서버, 또는 예전 관리자 포스트잇은 이 기기). position·pinOffset = 예전 버전이 이 기기에 적은 것 */
type NoteLocation = { id: string; nodeId?: Id; anchor?: NoteAnchor; place?: NotePlace; position?: NotePosition; pinOffset?: NoteUi['pinOffset'] };

/** 예전 버전에서 종이만 옮겼던 거리도 아이콘 자리에 더한다 (종이가 놓였던 곳에 아이콘이 오게) */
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

/**
 * 포스트잇이 들어갈 칸 (본문 층 좌표): 가로는 단원 상자 + 좁은 옆 여백(SIDE — 개념만 볼 때와 양옆으로 볼 때가 같다), 세로는 개념 칸 맨 위 ~ 본문 끝.
 * 개념 칸의 보이는 폭이 그보다 좁으면(폰) 개념 칸 끝까지.
 * 오른쪽 끝은 칸의 바깥 테두리 안쪽 — 스크롤바는 평소 안 보이는데(tokens.css) 자리만 차지해서, clientWidth로 재면 오른쪽만 그만큼 더 띄워졌다(사용자).
 * 스크롤한 만큼을 되돌려 재서, 스크롤해도 칸은 본문 좌표에서 그대로다(포스트잇이 본문과 같이 움직인다).
 */
function boundsOf(el: HTMLElement, base: DOMRect, z: number): Bounds {
  const pane = el.closest<HTMLElement>('.col-2');
  if (!pane) return { left: 0, top: 0, right: base.width / z, bottom: base.height / z };
  const r = pane.getBoundingClientRect();
  // 개념 칸은 확대되지 않고 그 안 본문만 확대된다 — 칸 가장자리(화면 px)를 본문 px로 바꾼다
  const left = (r.left + pane.clientLeft - base.left - pane.scrollLeft) / z;
  const top = (r.top + pane.clientTop - base.top - pane.scrollTop) / z;
  const right = (r.right - parseFloat(getComputedStyle(pane).borderRightWidth || '0') - base.left - pane.scrollLeft) / z;
  return { left: Math.max(left, -SIDE / z), top, right: Math.min(right, (base.width + SIDE) / z), bottom: base.height / z };
}

function measure(el: HTMLElement, items: NoteLocation[], draft: NoteLocation | null): Layout {
  const base = el.getBoundingClientRect();
  const z = zoomOf(el);
  const bounds = boundsOf(el, base, z);
  const units = measureUnits(el, base, z);
  const points: Record<string, Point> = {};
  /** 예전 문구·단원 제목 포스트잇의 아이콘 가운데 (같은 줄끼리 비켜 놓은 뒤 P로 바꾼다) */
  const oldPins: Record<string, Point> = {};
  const oldPinAt = (key: string, r: DOMRect) => { const rb = local(r, base, z); oldPins[key] ??= { x: rb.left - 20, y: rb.top - 1 }; };
  const at = (p: Point, local?: boolean): Spot => {
    const pin = `at:${Math.round(p.x)}:${Math.round(p.y)}`;
    points[pin] = p;
    return { pin, placed: true, marks: [], ...(local && { local }) };
  };
  const placeOf = ({ nodeId, anchor, place, position }: NoteLocation): Spot | null => {
    const p = place && fromPlace(place, units);
    if (p) return at(p);
    const u = !place && position && units.find((x) => x.id === nodeId);
    if (u && position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
      const px = position.unit === 'px';
      return at({ x: u.left + (px ? position.x : u.width * position.x), y: u.top + (px ? position.y : (u.bottom - u.top) * position.y) }, true);
    }
    if (anchor) {
      const range = anchorRange(el, anchor);
      const rects = range?.getClientRects();
      const r = rects?.[0];
      if (r) {
        const key = `q:${anchor.blockId}:${anchor.occurrence}:${anchor.quote}`;
        oldPinAt(key, r);
        const marks = Array.from(rects!, (q): Box => { const qb = local(q, base, z); return [qb.left, qb.top, qb.right, qb.bottom]; });
        return { pin: key, placed: true, marks };
      }
    }
    const head = nodeId ? el.querySelector(`.read-box[data-unit="${CSS.escape(nodeId)}"] .read-box-head`) : null;
    if (!head) return null;
    const r = firstCharRect(head.querySelector('h2') ?? head) ?? head.getBoundingClientRect();
    const key = `u:${nodeId}`;
    oldPinAt(key, r);
    const h = head.getBoundingClientRect();
    const hb = local(h, base, z);
    return { pin: key, placed: false, marks: [[hb.left, hb.top, hb.right, hb.bottom]] };
  };
  const spots: Record<string, Spot> = {};
  const all = draft ? [...items, draft] : items;
  for (const it of all) { const spot = placeOf(it); if (spot) spots[it.id] = spot; }
  const xs = spreadPins(Object.entries(oldPins).map(([key, p]) => ({ key, ...p })));
  for (const [key, p] of Object.entries(oldPins)) {
    points[key] = { x: Math.round(clampPin(xs.get(key) ?? p.x, base.width / z) + 14 - HALF), y: Math.round(p.y + 7 - HALF) };
  }
  // 예전 버전에서 옮긴 거리(아이콘·종이): 밑줄은 원래 문구에 두고 자리만 옮긴다
  for (const { id, pinOffset, place } of all) {
    const spot = spots[id];
    if (place || !spot || !pinOffset || !Number.isFinite(pinOffset.x) || !Number.isFinite(pinOffset.y) || spot.pin.startsWith('at:')) continue;
    const base = points[spot.pin]!;
    const pin = JSON.stringify([spot.pin, pinOffset.x, pinOffset.y]);
    points[pin] = { x: base.x + pinOffset.x, y: base.y + pinOffset.y };
    spots[id] = { ...spot, pin, local: true };
  }
  return { bounds, room: ROOM / z, units, spots, points, draft: spots[DRAFT_ID] };
}

export function NoteBoard({ root, snap, urls }: { root: RefObject<HTMLElement | null>; snap: SnapshotBase; urls: Map<string, string> }) {
  const { notes, update } = useNotes(snap.subject.id);
  const toast = useToast();
  const noteIds = new Set(notes.map((n) => n.id));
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
    ...notes.map((n) => ({ id: n.id, nodeId: n.nodeId, anchor: anchorOf(n), place: n.place, position: ui[n.id]?.position, pinOffset: noteOffset(ui[n.id]) })),
    ...legacy.map((b) => ({ id: b.id, nodeId: b.nodeId, place: ui[b.id]?.place, position: ui[b.id]?.position, pinOffset: noteOffset(ui[b.id]) })),
  ];
  // 자리를 다시 잡아야 할 때만 바뀌는 열쇠 (글을 고칠 때마다 다시 재지 않게)
  const itemsKey = JSON.stringify(items);
  const draftKey = draft ? JSON.stringify({ id: DRAFT_ID, nodeId: draft.nodeId, place: draft.place }) : '';

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || readOnly || (itemsKey === '[]' && !draftKey)) return;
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

  // 펼친 포스트잇 높이(겹치지 않게 쌓을 때)와 안의 표 폭(자동 폭). 글을 고치거나 그림이 뜨면 다시 잰다
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [tableWidths, setTableWidths] = useState<Record<string, number>>({});
  const openKey = items.filter(({ id }) => ui[id]?.open).map(({ id }) => id).join(',') + (draft ? `,${DRAFT_ID}` : '');
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el) return;
    const read = () => {
      const next: Record<string, number> = {};
      const widths: Record<string, number> = {};
      el.querySelectorAll<HTMLElement>('.note-card[data-ui]').forEach((c) => {
        next[c.dataset.ui!] = c.offsetHeight;
        const w = tableWidth(c);
        if (w) widths[c.dataset.ui!] = w;
      });
      setHeights((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      setTableWidths((prev) => (JSON.stringify(prev) === JSON.stringify(widths) ? prev : widths));
    };
    read();
    const ro = new ResizeObserver(read);
    el.querySelectorAll('.note-card').forEach((c) => ro.observe(c));
    // 표 칸에 글을 쓰면 높이는 그대로인데 표 폭만 바뀔 수 있다
    let frame = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(read); });
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => { cancelAnimationFrame(frame); ro.disconnect(); mo.disconnect(); };
  }, [openKey, layout]);

  const z = (id: string) => 1 + front.indexOf(id) + 1;

  // 한 아이콘에 모인 여러 장만 차례대로 아래로 펼친다.
  const stacked = (() => {
    if (!layout) return new Map<string, number>();
    const list = items.filter(({ id }) => ui[id]?.open && layout.spots[id])
      .map(({ id }) => {
        const { pin } = layout.spots[id]!;
        return { id, group: pin, top: layout.points[pin]!.y, height: heights[id] ?? 80 };
      });
    return cascadeCards(list);
  })();

  /** 손으로 늘린 크기 (없으면 자동). 자리만 옮길 때도 그대로 따라간다 */
  const sizeOf = (id: string): Size => {
    const p = id === DRAFT_ID ? draft?.place : items.find((it) => it.id === id)?.place;
    return { ...(p?.w && { w: p.w }), ...(p?.h && { h: p.h }) };
  };

  /** 끌어 놓은 왼쪽 위 → 놓은 자리 저장: 내 포스트잇은 서버(PC·폰 같은 자리), 예전 관리자 포스트잇은 이 기기 */
  const saveAt = (ids: string[], p: Point, sizes?: Size) => {
    const at = layout && toPlace(p, layout.units);
    if (!at) return;
    for (const id of ids) {
      const place = { ...at, ...(sizes ?? sizeOf(id)) };
      if (noteIds.has(id)) void update(id, { place }).then(() => placeNotes([id]), () => toast('포스트잇 자리를 저장하지 못했어요.', 'error'));
      else placeNotes([id], place);
    }
  };

  // 예전 버전이 이 기기에만 적어 둔 자리는, 처음 그릴 때 그 자리 그대로 서버로 옮긴다 (다른 기기에서도 같은 자리)
  const moved = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (!layout) return;
    for (const n of notes) {
      const spot = layout.spots[n.id];
      if (!spot?.local || moved.current.has(n.id)) continue;
      moved.current.add(n.id);
      saveAt([n.id], layout.points[spot.pin]!);
    }
  });

  /** 펼친 종이: 왼쪽 위 = P(여유 안으로 맞춘 자리). 끌면 여유 안에서만 움직이고, 놓은 왼쪽 위가 새 P */
  const placeFor = (id: string, spot: Spot, save: (at: Point, sizes?: Size) => void): CardPlace => {
    const { points, bounds, room } = layout!;
    const p = points[spot.pin]!;
    const size = sizeOf(id);
    const width = cardWidth(size.w ?? Math.max(CARD_W, tableWidths[id] ?? 0), bounds, room);
    const height = heights[id] ?? 80;
    const shown = fitBox(p.x, stacked.get(id) ?? p.y, width, height, bounds, room);
    // 누른 점 표시: 종이 왼쪽 위가 P에서 비켜났어도(넘쳐서 안으로 민 경우) 누른 점은 그대로 보여 준다
    const dot = { x: p.x - shown.x, y: p.y - shown.y };
    return {
      left: shown.x, top: shown.y, width, height: size.h, z: z(id), motion: motion[id],
      point: Math.abs(dot.y) < 0.5 && dot.x >= 0 && dot.x <= width ? dot.x : undefined,
      origin: `${Math.max(0, Math.min(width, dot.x))}px ${Math.max(0, dot.y)}px`,
      limitDrag: (dx, dy) => {
        const at = fitBox(shown.x + dx, shown.y + dy, width, height, bounds, room);
        return { x: at.x - shown.x, y: at.y - shown.y };
      },
      onMove: (dx, dy) => save(fitBox(shown.x + dx, shown.y + dy, width, height, bounds, room)),
      resize: (edge, box, dx, dy) => resizeBox(box, edge, dx, dy, bounds, room),
      // 끈 축만 손 크기로 바뀐다 — 폰에서 높이만 늘렸는데 PC에서 늘려 둔 폭이 폰 폭으로 줄지 않게
      onResize: (edge, box) => {
        const x = /[we]/.test(edge);
        const y = /[ns]/.test(edge);
        save({ x: x ? box.x : p.x, y: y ? box.y : p.y }, { ...size, ...(x && { w: Math.round(box.w) }), ...(y && { h: Math.round(box.h) }) });
      },
      onAutoSize: size.w || size.h ? () => save(p, {}) : undefined,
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
    const place = placeFor(id, spot, (at, sizes) => saveAt([id], at, sizes));
    const box: Box = [place.left, place.top, place.left + place.width, place.top + (heights[id] ?? 80)];
    cards.set(id, { spot, place: { ...place, yielding: selecting || (!active.includes(id) && overlaps(box)) } });
  }
  const draftPlace = layout?.draft && draft
    ? { ...placeFor(DRAFT_ID, layout.draft, (at, sizes) => { const place = toPlace(at, layout.units); if (place) patchNoteDraft({ place: { ...place, ...(sizes ?? sizeOf(DRAFT_ID)) } }); }), z: 1000 }
    : null;
  // 아이콘마다 그 자리의 포스트잇들 (만든 순서)
  const byPin = new Map<string, string[]>();
  if (layout) for (const { id } of items) { const s = layout.spots[id]; if (s) byPin.set(s.pin, [...(byPin.get(s.pin) ?? []), id]); }

  if (readOnly) return null;
  return (
    <div className="note-layer" ref={layer}>
      {layout && [...byPin].map(([key, all]) => {
        const ids = all.filter((id) => !ui[id]?.open);
        const p = layout.points[key];
        if (!p || !ids.length) return null;
        const { bounds, room } = layout;
        // 아이콘도 같은 여유 규칙: 아이콘 왼쪽 위 = P, 가장자리면 안쪽으로
        const icon = fitBox(p.x, p.y, PIN_SIZE, PIN_SIZE, bounds, room);
        const colors: MarkColor[] = ids.map((id) => noteById.get(id)?.color ?? 'yellow');
        const names = ids.map(textOf).filter(Boolean);
        return (
          <NotePin key={ids.join(',')} at={{ x: icon.x + HALF, y: icon.y + HALF }} ids={ids} colors={colors} names={names}
            onOpen={() => {
              const first = ids[0]!;
              toggleNotes(ids, true);
              bringNoteToFront(first);
              // 폰의 탭 뒤에 이어지는 클릭이 방금 연 입력창을 벗어나게 하지 않도록 기다린다.
              requestAnimationFrame(() => { setFocusId(first); });
            }}
            limitDrag={(dx, dy) => {
              const at = fitBox(icon.x + dx, icon.y + dy, PIN_SIZE, PIN_SIZE, bounds, room);
              return { x: at.x - icon.x, y: at.y - icon.y };
            }}
            onMove={(dx, dy) => {
              if (dx || dy) saveAt(ids, fitBox(icon.x + dx, icon.y + dy, PIN_SIZE, PIN_SIZE, bounds, room));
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
