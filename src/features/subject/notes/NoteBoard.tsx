/**
 * 포스트잇 판: 본문(.read) 위에 겹친 투명한 층. 포스트잇은 붙은 자리에 산다 (2026-11-27 사용자).
 * - 접힘 = 작은 포스트잇 아이콘: 포스트잇을 단 문구 첫 글자의 왼쪽 위(문구에는 굵은 점선). 한 문구에 여러 장이면 종이를 겹친 모양(각자 색),
 *   누르면 그 문구의 포스트잇이 한꺼번에 펴지고 접힌다. 같은 줄에서 아이콘끼리 겹치면 옆으로 비켜 놓는다.
 *   문구 없는 포스트잇(단원 ＋로 붙인 것, 본문이 바뀌어 문구를 못 찾는 것)은 단원 제목 첫 글자의 왼쪽 위에.
 * - 펼침 = 문구 바로 아래(단원 포스트잇은 제목 줄 아래), 첫 글자 쪽에서 시작하는 포스트잇. 아이콘에서 커져 나오고 접으면 아이콘으로 줄어든다.
 *   펼친 것끼리는 겹치지 않게 쌓인다. 윗띠를 끌어 옮길 수 있고, 펼침·옮긴 자리는 이 기기에 기억한다(noteStore).
 *   붙여 둔 종이라 바깥을 눌러도 접히지 않는다 — 접기(—)·아이콘·점선 밑줄·단원 📝로 접는다.
 * - 어디에 메모하는지: 문구의 점선 밑줄과 첫 글자 바로 왼쪽 아이콘. 아이콘은 접혀 있으면 테두리만, 펼쳐 있거나 지금 쓰는 중이면 색이 채워진다.
 *   포스트잇은 말풍선이 아니라 어디로든 옮기는 종이(꼬리·잇는 선 없음).
 *   지금 쓰는·고치는·마우스를 올린 문구를 덮은 다른 포스트잇은 흐려져 비켜 준다. 아이콘은 펼친 포스트잇보다 위.
 * 본문 안 absolute 층이라 스크롤하면 같이 움직이고, 본문이 다시 흐르면(창 크기·그림 로드·고치기) 자리를 다시 잡는다.
 * 자리는 늘 다시 잰다 (2026-11-27 C11): 본문 칸 크기(반반 열고 닫기 · 창 · 글씨 크기 · 펫쌤), 본문 안 class(강조 · 듣는 줄),
 * 글꼴 로드, 스크롤이 멈춘 뒤, 본문을 누를 때, 그리고 1.5초마다 한 번(안전망 — 놓친 변화가 있어도 곧 제자리). 바뀐 게 없으면 다시 그리지 않는다.
 * 아이콘은 그 문구가 보이는 한 늘 보인다: 본문 칸 안으로 맞추고(clampPin), 포스트잇 층 맨 위, 글자 고르기 바탕이 덮지 않게(user-select 없음).
 * 컨닝 중(readOnly)엔 아이콘 · 종이를 모두 숨긴다(문구 점선만 남음, NoteAnchors). 펼침 · 옮긴 자리는 기억한 채라 컨닝이 끝나면 그대로.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Plus, StickyNote } from 'lucide-react';
import { useNotes } from '../../../data/DataProvider';
import type { ContentBlock, Id, MarkColor, NoteAnchor, SubjectSnapshot, UserNote } from '../../../types/schema';
import { DraftCard, LegacyCard, MyNoteCard, type CardPlace } from './Postits';
import { DRAFT_ID, bringNoteToFront, patchNoteDraft, setNoteUi, startNoteDraft, toggleNotes, useNoteDraft, useNoteEditing, useNoteFront, useNoteHot, useNoteMotion, useNoteUi } from './noteStore';
import { cardSpot, cascadeCards, spreadPins } from './noteLayout';
import { anchorRange, clampPin, tapHandlers } from './noteTap';
import { useSubjectView } from './view';

/** 아이콘 자리 안 종이 가운데 (CSS .note-pin i: 왼쪽 9px + 10px/2, 위 2px + 10px/2) */
const PIN_PAPER_X = 14;
const PIN_PAPER_Y = 7;
/** 펼친 포스트잇 폭 (좁은 화면은 본문 칸에 맞춘다) */
const CARD_W = 280;

/**
 * 본문에서 찾은 자리 (본문 칸 기준 좌표).
 * pin = 아이콘 열쇠(같은 문구·같은 단원이면 같은 아이콘), x = 펼친 포스트잇의 왼쪽 끝, home = 펼친 포스트잇의 위 끝, group = 상자
 */
type Box = [left: number, top: number, right: number, bottom: number];
/** marks = 붙인 문구가 차지한 줄들(단원 포스트잇은 제목 줄) — 이걸 덮은 포스트잇이 비켜 준다 */
type Spot = { pin: string; x: number; home: number; group: string; placed: boolean; marks: Box[] };
type Layout = { area: number; spots: Record<string, Spot>; pins: Record<string, { x: number; y: number }>; draft?: Spot };

const anchorOf = (n: UserNote): NoteAnchor | undefined =>
  n.blockId && n.quote && n.occurrence != null ? { blockId: n.blockId, quote: n.quote, occurrence: n.occurrence } : undefined;

/** 화면에 보일 첫 줄 (아이콘 이름표) */
const firstLine = (markdown: string) =>
  markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '🖼').split('\n').map((l) => l.replace(/[#>*_`=~-]+/g, '').trim()).find(Boolean) ?? '';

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

function measure(el: HTMLElement, items: { id: string; nodeId?: Id; anchor?: NoteAnchor }[], draft: { nodeId: Id; anchor?: NoteAnchor } | null): Layout {
  const base = el.getBoundingClientRect();
  const groups = new Map<Element, string>();
  const groupOf = (box: Element) => { let g = groups.get(box); if (g == null) { g = String(groups.size); groups.set(box, g); } return g; };
  const pins: Record<string, { x: number; y: number }> = {};
  // 아이콘(10px 종이)은 첫 글자 바로 왼쪽, 글자 높이 안 — 줄 사이(윗줄 점선 자리)로 나가지 않는다.
  // 누르는 자리(20×14)도 종이 왼쪽으로만 넓힌다(위아래 줄 사이·첫 글자 쪽으로는 넓히지 않는다)
  const pinAt = (key: string, r: DOMRect) => { pins[key] ??= { x: r.left - base.left - 20, y: r.top - base.top - 1 }; };
  const placeOf = (nodeId?: Id, anchor?: NoteAnchor): Spot | null => {
    if (anchor) {
      const range = anchorRange(el, anchor);
      const b = range?.startContainer.parentElement?.closest('[data-mark-block]');
      const rects = range?.getClientRects();
      const r = rects?.[0];
      if (b && r) {
        const box = b.closest('.read-box') ?? b.closest('.blk') ?? b;
        const key = `q:${anchor.blockId}:${anchor.occurrence}:${anchor.quote}`;
        pinAt(key, r);
        const marks = Array.from(rects!, (q): Box => [q.left - base.left, q.top - base.top, q.right - base.left, q.bottom - base.top]);
        // 펼친 포스트잇은 문구 바로 아래 — 붙인 문구가 가려지지 않게
        return { pin: key, x: r.left - base.left - 10, home: rects[rects.length - 1]!.bottom - base.top + 6, group: groupOf(box), placed: true, marks };
      }
    }
    // 문구가 없거나 못 찾으면 단원 제목. 펼치면 제목 줄 아래에 (제목 옆 📝·＋를 가리지 않게)
    const head = nodeId ? el.querySelector<HTMLElement>(`[data-unit="${nodeId}"] .read-box-head`) : null;
    if (!head) return null;
    const box = head.closest('.read-box') ?? head;
    const r = firstCharRect(head.querySelector('h2') ?? head) ?? head.getBoundingClientRect();
    const key = `u:${nodeId}`;
    pinAt(key, r);
    const h = head.getBoundingClientRect();
    return { pin: key, x: r.left - base.left - 10, home: h.bottom - base.top + 4, group: groupOf(box), placed: false, marks: [[h.left - base.left, h.top - base.top, h.right - base.left, h.bottom - base.top]] };
  };
  const round = (s: Spot): Spot => ({ ...s, x: Math.round(s.x), home: Math.round(s.home), marks: s.marks.map((m) => m.map(Math.round) as Box) });
  const spots: Record<string, Spot> = {};
  for (const it of items) { const s = placeOf(it.nodeId, it.anchor); if (s) spots[it.id] = round(s); }
  const d = draft ? placeOf(draft.nodeId, draft.anchor) : null;
  // 같은 줄에서 겹치는 아이콘은 옆으로
  const xs = spreadPins(Object.entries(pins).map(([key, p]) => ({ key, ...p })));
  // 문구가 본문 칸 끝에 붙어 있어도 아이콘이 칸 밖으로 잘리지 않게
  for (const [key, p] of Object.entries(pins)) pins[key] = { x: Math.round(clampPin(xs.get(key) ?? p.x, base.width)), y: Math.round(p.y) };
  return { area: Math.round(base.width), spots, pins, ...(d && { draft: round(d) }) };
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
  const items = [
    ...notes.map((n) => ({ id: n.id, nodeId: n.nodeId, anchor: anchorOf(n) })),
    ...legacy.map((b) => ({ id: b.id, nodeId: b.nodeId })),
  ];
  // 자리를 다시 잡아야 할 때만 바뀌는 열쇠 (글을 고칠 때마다 다시 재지 않게)
  const itemsKey = JSON.stringify(items);
  const draftKey = draft ? JSON.stringify([draft.nodeId, draft.anchor]) : '';

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || readOnly) return;
    const list = JSON.parse(itemsKey) as typeof items;
    const at = draftKey ? (JSON.parse(draftKey) as [Id, NoteAnchor | undefined]) : null;
    let frame = 0;
    let last = '';
    const place = () => {
      // 본문이 감춰져 있으면(클로즈북 가림) 재지 않는다 — 다시 보이면 크기가 바뀌어 곧 다시 잰다
      if (!el.isConnected || !el.getClientRects().length) return;
      const next = measure(el, list, at ? { nodeId: at[0], anchor: at[1] } : null);
      const key = JSON.stringify(next);
      if (key !== last) { last = key; setLayout(next); }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
    place();
    // 본문 칸 크기: 반반 열고 닫기 · 창 크기 · 글씨 크기 · 펫쌤 켜고 끄기 · 그림 로드
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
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
  const area = layout?.area ?? 0;
  const z = (id: string) => 1 + front.indexOf(id) + 1;
  const dragged = (o?: { dx?: number; dy?: number }) => o?.dx != null || o?.dy != null;

  // 끌지 않은 포스트잇(새 칸 포함)은 위에서부터 겹치지 않게 쌓는다 (한 문구에 여러 장이면 차례로 아래로)
  const stacked = (() => {
    if (!layout) return new Map<string, number>();
    const list = items.filter(({ id }) => ui[id]?.open && layout.spots[id] && !dragged(ui[id]))
      .map(({ id }) => ({ id, group: layout.spots[id]!.group, top: layout.spots[id]!.home, height: heights[id] ?? 80 }));
    if (draft && layout.draft && !dragged(draft)) list.push({ id: DRAFT_ID, group: layout.draft.group, top: layout.draft.home, height: heights[DRAFT_ID] ?? 80 });
    return cascadeCards(list.sort((a, b) => a.top - b.top || (a.id === DRAFT_ID ? 1 : 0) - (b.id === DRAFT_ID ? 1 : 0)));
  })();

  /** 보이는 자리 + 끈 만큼 옮긴 뒤 본문 칸 안으로 맞춘 자리를, 기본 자리에서 얼마나 옮겼는지로 기억한다 */
  const placeFor = (id: string, spot: Spot, off: { dx?: number; dy?: number }, save: (dx: number, dy: number) => void): CardPlace => {
    const home = { left: spot.x, top: spot.home }; // 끌지 않았을 때 (맞추기 전)
    const shown = dragged(off)
      ? cardSpot(spot.x, spot.home, width, area, off.dx, off.dy)
      : cardSpot(spot.x, stacked.get(id) ?? spot.home, width, area);
    const pin = layout?.pins[spot.pin];
    return {
      ...shown, width, z: z(id), motion: motion[id],
      // 아이콘 가운데(종이 기준) — 펼칠 때 여기서 커져 나오고 접을 때 여기로 줄어든다
      origin: pin ? `${pin.x + PIN_PAPER_X - shown.left}px ${pin.y + PIN_PAPER_Y - shown.top}px` : undefined,
      onMove: (mx, my) => {
        const q = cardSpot(spot.x, spot.home, width, area, shown.left - home.left + mx, shown.top - home.top + my);
        save(q.left - home.left, q.top - home.top);
      },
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
    const place = placeFor(id, spot, off, (dx, dy) => setNoteUi(id, { dx, dy }));
    const box: Box = [place.left, place.top, place.left + place.width, place.top + (heights[id] ?? 80)];
    cards.set(id, { spot, place: { ...place, yielding: selecting || (!active.includes(id) && overlaps(box)) } });
  }
  const draftPlace = layout?.draft && draft ? { ...placeFor(DRAFT_ID, layout.draft, draft, (dx, dy) => patchNoteDraft({ dx, dy })), z: 1000 } : null;
  // 아이콘마다 그 자리의 포스트잇들 (만든 순서)
  const byPin = new Map<string, string[]>();
  if (layout) for (const { id } of items) { const s = layout.spots[id]; if (s) byPin.set(s.pin, [...(byPin.get(s.pin) ?? []), id]); }
  // 쓰는 중인 새 포스트잇도 그 문구 아이콘에 (맨 앞장, 채움)
  if (layout?.draft && draft) byPin.set(layout.draft.pin, [DRAFT_ID, ...(byPin.get(layout.draft.pin) ?? [])]);

  if (readOnly) return null;
  return (
    <div className="note-layer" ref={layer}>
      {layout && [...byPin].map(([key, all]) => {
        let ids = all;
        const at = layout.pins[key];
        if (!at) return null;
        const colors: MarkColor[] = ids.map((id) => (id === DRAFT_ID ? draft?.color : noteById.get(id)?.color) ?? 'yellow');
        const writing = ids.includes(DRAFT_ID);
        ids = ids.filter((id) => id !== DRAFT_ID); // 누르기는 저장된 것만
        // 채움 = 하나라도 펼쳐 있거나 지금 쓰는 중
        const open = writing || ids.some((id) => ui[id]?.open && motion[id] !== 'out');
        const closed = ids.some((id) => !ui[id]?.open || motion[id] === 'out');
        const moving = ids.some((id) => motion[id] === 'out') ? 'taking' : ids.some((id) => motion[id] === 'in') ? 'giving' : '';
        const names = ids.map(textOf).filter(Boolean);
        return (
          <button key={`p-${key}`} type="button" className={`note-pin ${moving}`} style={{ left: at.x, top: at.y }}
            data-note={ids.join(',')} aria-pressed={open}
            aria-label={`포스트잇 ${ids.length}장 ${closed ? '펴기' : '접기'}${names[0] ? `: ${names[0]}` : ''}`} title={names.join(' · ') || '포스트잇'}
            // 하나라도 접혀 있으면 모두 펴고, 다 펴져 있으면 모두 접는다. 짧게 누름은 pointer로 판정해 떼는 순간 바로(click을 기다리지 않는다), 키보드는 click
            {...tapHandlers<HTMLButtonElement>(() => { if (!ids.length) return; toggleNotes(ids, closed); if (closed) ids.forEach(bringNoteToFront); })}>
            {/* 여러 장이면 종이를 겹쳐 보인다 (앞장이 맨 위, 셋까지) */}
            {colors.slice(0, 3).map((c, i) => <i key={i} className={`paper-${c}`} style={{ zIndex: 3 - i, transform: i ? `translate(${i * 2}px, ${i * 2}px)` : undefined }} />)}
          </button>
        );
      })}
      {layout && items.map(({ id }) => {
        const card = cards.get(id);
        if (!card) return null;
        const { place, spot } = card;
        const note = noteById.get(id);
        if (note) return <MyNoteCard key={id} note={note} place={place} lost={!spot.placed && !!anchorOf(note)} />;
        const block = legacy.find((b) => b.id === id);
        return block ? <LegacyCard key={id} block={block} rev={snap.revisions[block.id]} snap={snap} urls={urls} place={place} /> : null;
      })}
      {draftPlace && draft && <DraftCard key={draft.token} draft={draft} subjectId={snap.subject.id} place={draftPlace} />}
    </div>
  );
}

/**
 * 단원 제목 오른쪽: 📝 = 이 단원 포스트잇 모두 접기/펴기 (포스트잇이 있을 때만), ＋ = 문구 없이 이 단원에 붙이기.
 * ＋는 PC는 제목 줄에 올렸을 때만, 폰은 흐리게 늘. 컨닝 중(readOnly)엔 둘 다 없음.
 */
export function UnitNoteTools({ snap, nodeId, label }: { snap: SubjectSnapshot; nodeId: Id; label: string }) {
  const { notes } = useNotes(snap.subject.id);
  const { canEdit, readOnly } = useSubjectView();
  const ui = useNoteUi();
  if (readOnly) return null;
  const ids = [
    ...notes.filter((n) => n.nodeId === nodeId).map((n) => n.id),
    ...(canEdit === true ? snap.blocks.filter((b) => b.nodeId === nodeId && b.kind === 'postit').map((b) => b.id) : []),
  ];
  const anyOpen = ids.some((id) => ui[id]?.open);
  return (
    <span className="unit-notes">
      {ids.length > 0 && (
        <button type="button" className="unit-note has" aria-pressed={anyOpen} aria-label={`${label} 포스트잇 모두 ${anyOpen ? '접기' : '펴기'}`}
          title={anyOpen ? '이 단원 포스트잇 모두 접기' : '이 단원 포스트잇 모두 펴기'}
          onClick={(e) => { e.stopPropagation(); toggleNotes(ids, !anyOpen); }}>
          <StickyNote size={16} aria-hidden />
        </button>
      )}
      <button type="button" className="unit-note unit-note-add" aria-label={`${label}에 포스트잇 붙이기`} title="이 단원에 포스트잇 붙이기"
        onClick={(e) => { e.stopPropagation(); startNoteDraft({ nodeId }); }}>
        <Plus size={16} aria-hidden />
      </button>
    </span>
  );
}
