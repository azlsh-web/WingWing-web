/**
 * 포스트잇 판: 본문(.read) 위에 겹친 투명한 층. 포스트잇은 붙은 자리에 산다 (2026-11-27 사용자).
 * - 접힘 = 깃발: 상자 오른쪽 가장자리에 그 문구 줄 높이로 걸쳐 붙는다(글을 가리지 않는다). 같은 상자에서 겹치면 아래로 비켜 쌓인다.
 *   문구 없는 포스트잇(단원 ＋로 붙인 것, 본문이 바뀌어 문구를 못 찾는 것)은 단원 제목 줄에.
 * - 펼침 = 문구 바로 아래(단원 포스트잇은 제목 줄 아래), 깃발 왼쪽으로 상자 위에 포스트잇 한 장. 펼친 것끼리는 겹치지 않게 쌓인다. 윗띠를 끌어 옮길 수 있고, 펼침·옮긴 자리는 이 기기에 기억한다(noteStore).
 *   붙여 둔 종이라 바깥을 눌러도 접히지 않는다 — 접기(—)·깃발·단원 📝로 접는다.
 * 본문 안 absolute 층이라 스크롤하면 같이 움직이고, 본문이 다시 흐르면(창 크기·그림 로드·고치기) 자리를 다시 잡는다.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Plus, StickyNote } from 'lucide-react';
import { useNotes } from '../../../data/DataProvider';
import type { ContentBlock, Id, NoteAnchor, SubjectSnapshot, UserNote } from '../../../types/schema';
import { DraftCard, LegacyCard, MyNoteCard, type CardPlace } from './Postits';
import { DRAFT_ID, bringNoteToFront, patchNoteDraft, setNoteUi, startNoteDraft, toggleNotes, useNoteDraft, useNoteFront, useNoteMotion, useNoteUi } from './noteStore';
import { FLAG_H, FLAG_OUT, FLAG_W, cardSpot, cascadeCards, stackFlags } from './noteLayout';
import { rangeFor, spanOf, textNodes } from './pen';
import { useSubjectView } from './view';

/** 펼친 포스트잇 폭 (좁은 화면은 본문 칸에 맞춘다) */
const CARD_W = 280;

/** 본문에서 찾은 자리 (본문 칸 기준 좌표). x·y = 깃발 왼쪽 위, home = 펼친 포스트잇의 기본 위 끝 */
type Spot = { x: number; y: number; home: number; group: string; placed: boolean };
type Layout = { area: number; spots: Record<string, Spot>; draft?: Spot };

const anchorOf = (n: UserNote): NoteAnchor | undefined =>
  n.blockId && n.quote && n.occurrence != null ? { blockId: n.blockId, quote: n.quote, occurrence: n.occurrence } : undefined;

/** 화면에 보일 첫 줄 (깃발 이름표) */
const firstLine = (markdown: string) =>
  markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '🖼').split('\n').map((l) => l.replace(/[#>*_`=~-]+/g, '').trim()).find(Boolean) ?? '';

function measure(el: HTMLElement, items: { id: string; nodeId?: Id; anchor?: NoteAnchor }[], draft: { nodeId: Id; anchor?: NoteAnchor } | null): Layout {
  const base = el.getBoundingClientRect();
  const groups = new Map<Element, string>();
  const groupOf = (box: Element) => { let g = groups.get(box); if (g == null) { g = String(groups.size); groups.set(box, g); } return g; };
  const edge = (box: Element) => box.getBoundingClientRect().right - base.left - FLAG_W + FLAG_OUT;
  const placeOf = (nodeId?: Id, anchor?: NoteAnchor): Spot | null => {
    if (anchor) {
      const b = el.querySelector<HTMLElement>(`[data-mark-block="${anchor.blockId}"]`);
      const nodes = b ? textNodes(b) : [];
      const span = nodes.length ? spanOf(nodes.map((t) => t.data).join(''), anchor) : null;
      const rects = span ? rangeFor(nodes, span.start, span.end)?.getClientRects() : undefined;
      const r = rects?.[0];
      if (b && r) {
        const box = b.closest('.read-box') ?? b.closest('.blk') ?? b;
        // 깃발은 문구 첫 줄 높이, 펼친 포스트잇은 문구 바로 아래 — 붙인 문구가 가려지지 않게
        return { x: edge(box), y: r.top + r.height / 2 - FLAG_H / 2 - base.top, home: rects[rects.length - 1]!.bottom - base.top + 4, group: groupOf(box), placed: true };
      }
    }
    // 문구가 없거나 못 찾으면 단원 제목 줄. 펼치면 제목 줄 아래에 (제목 옆 📝·＋를 가리지 않게)
    const head = nodeId ? el.querySelector<HTMLElement>(`[data-unit="${nodeId}"] .read-box-head`) : null;
    if (!head) return null;
    const box = head.closest('.read-box') ?? head;
    const r = head.getBoundingClientRect();
    return { x: edge(box), y: r.top + r.height / 2 - FLAG_H / 2 - base.top, home: r.bottom - base.top + 4, group: groupOf(box), placed: false };
  };
  const raw: Record<string, Spot> = {};
  for (const it of items) { const s = placeOf(it.nodeId, it.anchor); if (s) raw[it.id] = s; }
  const tops = stackFlags(Object.entries(raw).map(([id, s]) => ({ id, group: s.group, y: s.y })));
  const spots: Record<string, Spot> = {};
  const round = (s: Spot): Spot => ({ ...s, x: Math.round(s.x), y: Math.round(s.y), home: Math.round(s.home) });
  for (const [id, s] of Object.entries(raw)) {
    const y = tops.get(id) ?? s.y;
    // 깃발이 비켜 내려가면 그 포스트잇도 그만큼 아래에서 펼친다
    spots[id] = round({ ...s, y, home: s.home + (y - s.y) });
  }
  const d = draft ? placeOf(draft.nodeId, draft.anchor) : null;
  return { area: Math.round(base.width), spots, ...(d && { draft: round(d) }) };
}

export function NoteBoard({ root, snap, urls }: { root: RefObject<HTMLElement | null>; snap: SubjectSnapshot; urls: Map<string, string> }) {
  const { notes } = useNotes(snap.subject.id);
  const { canEdit } = useSubjectView();
  const ui = useNoteUi();
  const motion = useNoteMotion();
  const draft = useNoteDraft();
  const front = useNoteFront();
  const layer = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  // 예전 콘텐츠 블록 포스트잇: 관리자만 (열람자에게 남의 메모가 보이지 않게). 단원 제목 줄에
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
    if (!el) return;
    const list = JSON.parse(itemsKey) as typeof items;
    const at = draftKey ? (JSON.parse(draftKey) as [Id, NoteAnchor | undefined]) : null;
    let frame = 0;
    let last = '';
    const place = () => {
      const next = measure(el, list, at ? { nodeId: at[0], anchor: at[1] } : null);
      const key = JSON.stringify(next);
      if (key !== last) { last = key; setLayout(next); }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
    place();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    // 본문이 다시 그려지면(고치기·펫쌤 켜고 끄기) 다시. 포스트잇 층 안의 변화는 본문 자리와 상관없다
    const mo = new MutationObserver((records) => { if (records.some((r) => !layer.current?.contains(r.target))) schedule(); });
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', schedule); };
  }, [root, itemsKey, draftKey]);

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

  // 끌지 않은 포스트잇(새 칸 포함)은 위에서부터 겹치지 않게 쌓는다
  const stacked = (() => {
    if (!layout) return new Map<string, number>();
    const list = items.filter(({ id }) => ui[id]?.open && layout.spots[id] && !dragged(ui[id]))
      .map(({ id }) => ({ id, group: layout.spots[id]!.group, top: layout.spots[id]!.home, height: heights[id] ?? 80 }));
    if (draft && layout.draft && !dragged(draft)) list.push({ id: DRAFT_ID, group: layout.draft.group, top: layout.draft.home, height: heights[DRAFT_ID] ?? 80 });
    return cascadeCards(list.sort((a, b) => a.top - b.top || (a.id === DRAFT_ID ? 1 : 0) - (b.id === DRAFT_ID ? 1 : 0)));
  })();

  /** 보이는 자리 + 끈 만큼 옮긴 뒤 본문 칸 안으로 맞춘 자리를, 기본 자리에서 얼마나 옮겼는지로 기억한다 */
  const placeFor = (id: string, spot: Spot, off: { dx?: number; dy?: number }, save: (dx: number, dy: number) => void): CardPlace => {
    const home = { left: spot.x - 4 - width, top: spot.home }; // 끌지 않았을 때 (맞추기 전)
    const shown = dragged(off)
      ? cardSpot(spot.x, spot.home, width, area, off.dx, off.dy)
      : cardSpot(spot.x, stacked.get(id) ?? spot.home, width, area);
    return {
      ...shown, width, z: z(id), motion: motion[id],
      // 깃발 가운데(종이 기준) — 펼칠 때 여기서 커져 나오고 접을 때 여기로 줄어든다
      origin: `${spot.x + FLAG_W / 2 - shown.left}px ${spot.y + FLAG_H / 2 - shown.top}px`,
      onMove: (mx, my) => {
        const q = cardSpot(spot.x, spot.home, width, area, shown.left - home.left + mx, shown.top - home.top + my);
        save(q.left - home.left, q.top - home.top);
      },
    };
  };

  const noteById = new Map(notes.map((n) => [n.id, n]));
  return (
    <div className="note-layer" ref={layer}>
      {layout && items.map(({ id }) => {
        const spot = layout.spots[id];
        if (!spot) return null;
        const note = noteById.get(id);
        const block = note ? undefined : legacy.find((b) => b.id === id);
        const open = !!ui[id]?.open && motion[id] !== 'out';
        const name = firstLine(note?.markdown ?? (block ? snap.revisions[block.id]?.markdown ?? '' : ''));
        return (
          <button key={`f-${id}`} type="button" style={{ left: spot.x, top: spot.y }}
            // 접힐 때는 깃발이 종이를 받아 살짝 튀고(taking), 펼 때는 종이를 내보내며 튄다(giving)
            className={`note-flag paper-${note?.color ?? 'yellow'} ${motion[id] === 'out' ? 'taking' : motion[id] === 'in' ? 'giving' : ''}`}
            data-note={note ? id : undefined} aria-pressed={open} aria-label={`포스트잇 ${open ? '접기' : '펴기'}${name ? `: ${name}` : ''}`} title={name || '포스트잇'}
            onClick={() => { toggleNotes([id], !open); if (!open) bringNoteToFront(id); }} />
        );
      })}
      {layout && items.map(({ id }) => {
        const spot = layout.spots[id];
        const off = ui[id];
        if (!spot || !off?.open) return null;
        const place = placeFor(id, spot, off, (dx, dy) => setNoteUi(id, { dx, dy }));
        const note = noteById.get(id);
        if (note) return <MyNoteCard key={id} note={note} place={place} lost={!spot.placed && !!anchorOf(note)} />;
        const block = legacy.find((b) => b.id === id);
        return block ? <LegacyCard key={id} block={block} rev={snap.revisions[block.id]} snap={snap} urls={urls} place={place} /> : null;
      })}
      {layout?.draft && draft && (
        <DraftCard key={draft.token} draft={draft} subjectId={snap.subject.id}
          place={{ ...placeFor(DRAFT_ID, layout.draft, draft, (dx, dy) => patchNoteDraft({ dx, dy })), z: 1000 }} />
      )}
    </div>
  );
}

/**
 * 단원 제목 오른쪽: 📝 = 이 단원 포스트잇 모두 접기/펴기 (포스트잇이 있을 때만), ＋ = 문구 없이 이 단원에 붙이기.
 * ＋는 PC는 제목 줄에 올렸을 때만, 폰은 흐리게 늘.
 */
export function UnitNoteTools({ snap, nodeId, label }: { snap: SubjectSnapshot; nodeId: Id; label: string }) {
  const { notes } = useNotes(snap.subject.id);
  const { canEdit } = useSubjectView();
  const ui = useNoteUi();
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
