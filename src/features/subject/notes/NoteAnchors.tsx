/**
 * 포스트잇 주석: 펜툴로 고른 문구에 붙인 내 포스트잇은 본문 그 문구에 그 포스트잇 색 굵은 점선 밑줄로 보인다(펜은 점선이 없다).
 * 문구에는 점선 밑줄만 — 펼쳤는지는 문구 왼쪽 위 아이콘이 보여 준다(접힘 = 테두리, 펼침 = 색 채움, NoteBoard). 쓰는 중인 새 포스트잇 문구도 그 색 점선.
 * 펜 표시처럼 CSS Custom Highlight로만 칠한다 — 본문 DOM·콘텐츠는 그대로.
 * 밑줄을 짧게 누르면 그 문구의 포스트잇이 펼쳐지고(다 펼쳐져 있으면 접힌다), 포스트잇·아이콘에 마우스를 올리면 밑줄이 진해진다.
 * 누르기는 어떤 화면 상태에서도 반응하게 (2026-11-27 C11): document에 한 번만 달고(noteTap watchTaps), 누를 때마다 지금의 본문(.read)과
 * 지금의 문구 범위를 다시 찾는다 — 본문이 다시 그려지거나 반반 · 📒 · 컨닝으로 바뀌어도 끊기지 않는다. 글자 고르기 상태는 보지 않는다.
 * 포스트잇을 지우면 같은 행이라 밑줄도 사라진다. 아이콘·펼친 자리는 NoteBoard가 그린다.
 * 컨닝 중(readOnly)엔 점선만 보이고 누르기 · 올리기는 받지 않는다(포스트잇이 숨어 있다).
 */
import { useEffect, useRef, type RefObject } from 'react';
import { useNotes } from '../../../data/DataProvider';
import type { Id, MarkColor, NoteAnchor, UserNote } from '../../../types/schema';
import { bringNoteToFront, getNoteUi, sameAnchor, setNoteHot, toggleNotes, useNoteDraft } from './noteStore';
import { anchorRange, hitUnderline, watchTaps } from './noteTap';
import { PEN_COLORS } from './pen';
import { useSubjectView } from './view';

const BASE = (c: MarkColor) => `note-anchor-${c}`;
const canPaint = () => typeof CSS !== 'undefined' && 'highlights' in CSS;
/** 포스트잇 층(아이콘 · 종이)과 본문 안 단추 · 입력칸 · 빈칸은 밑줄 누르기가 아니다 — 그것들이 스스로 받는다 */
const NOT_UNDERLINE = '.note-layer > *, button, a[href], input, textarea, select, [contenteditable="true"], .ui-blank, .pen-bar';

type Painted = { id: Id; range: Range; color: MarkColor };
const anchorOf = (n: UserNote): NoteAnchor | null =>
  n.blockId && n.quote && n.occurrence != null ? { blockId: n.blockId, quote: n.quote, occurrence: n.occurrence } : null;

/** 지금 본문에서 포스트잇 문구들의 범위 (못 찾는 문구는 빠진다) */
function rangesOf(el: HTMLElement, notes: UserNote[]): Painted[] {
  const out: Painted[] = [];
  for (const n of notes) {
    const a = anchorOf(n);
    const range = a && anchorRange(el, a);
    if (range) out.push({ id: n.id, range, color: n.color ?? 'yellow' });
  }
  return out;
}

export function NoteAnchors({ root, subjectId }: { root: RefObject<HTMLElement | null>; subjectId: Id }) {
  const { notes } = useNotes(subjectId);
  const { readOnly } = useSubjectView();
  // 쓰는 중인 새 포스트잇: 아직 저장 전이라 밑줄이 없다 — 어디에 쓰는지 그 문구에도 그 색 점선
  const draft = useNoteDraft();
  const draftKey = draft?.anchor ? JSON.stringify([draft.anchor, draft.color]) : '';
  const painted = useRef<Painted[]>([]);
  // 누르기 처리는 document에 한 번만 달아 두므로 최신 포스트잇 · 읽기 전용은 ref로 읽는다
  const notesRef = useRef(notes);
  const readOnlyRef = useRef(readOnly);
  useEffect(() => { notesRef.current = notes; readOnlyRef.current = readOnly; }, [notes, readOnly]);
  /** 진하게 · 손 모양 거두기 (아래 누르기 처리가 채운다 — 컨닝이 시작될 때 부른다) */
  const calm = useRef<() => void>(() => undefined);

  // 칠하기: 포스트잇이 바뀌거나 본문이 다시 그려질 때마다 범위를 새로 찾는다
  useEffect(() => {
    const el = root.current;
    if (!el || !canPaint()) return;
    let frame = 0;
    const paint = () => {
      const mine = rangesOf(el, notes);
      painted.current = mine;
      const out = [...mine];
      if (draftKey) {
        const [a, color] = JSON.parse(draftKey) as [NoteAnchor, MarkColor];
        const range = anchorRange(el, a);
        if (range) out.push({ id: 'draft', range, color });
      }
      // 펜 표시보다 위에 (같은 글자에 형광펜이 있어도 포스트잇 자리가 보이게)
      const hl = (ranges: Range[], priority: number) => { const h = new Highlight(...ranges); h.priority = priority; return h; };
      for (const c of PEN_COLORS) {
        CSS.highlights.set(BASE(c), hl(out.filter((p) => p.color === c).map((p) => p.range), 1));
      }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
    schedule();
    const mo = new MutationObserver(schedule);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => { mo.disconnect(); cancelAnimationFrame(frame); };
  }, [root, notes, draftKey]);

  useEffect(() => () => {
    if (canPaint()) for (const c of PEN_COLORS) CSS.highlights.delete(BASE(c));
  }, []);

  // 밑줄 누르기 · 올리기: Highlight는 이벤트를 받지 않아 좌표로 찾는다. 처음 그릴 때 잡은 요소가 아니라 그때그때의 본문으로
  useEffect(() => {
    /** 지금 본문 — 컨닝 중 · 본문이 없으면 null */
    const live = () => {
      const el = root.current;
      return el?.isConnected && !readOnlyRef.current ? el : null;
    };
    const hitAt = (list: Painted[], x: number, y: number) =>
      hitUnderline(list.map((p) => ({ id: p.id, rects: p.range.getClientRects() })), x, y);

    // 짧게 누름: 그 자리에서 문구 범위를 새로 찾아 맞힌다 (칠해 둔 범위가 낡았어도 상관없다)
    const stop = watchTaps(({ x, y, target }) => {
      const el = live();
      if (!el || !el.contains(target) || target.closest(NOT_UNDERLINE)) return;
      const list = rangesOf(el, notesRef.current);
      painted.current = list;
      const id = hitAt(list, x, y);
      const n = id && notesRef.current.find((m) => m.id === id);
      const anchor = n && anchorOf(n);
      if (!anchor) return;
      // 같은 문구에 붙은 포스트잇을 한꺼번에: 하나라도 접혀 있으면 모두 펴고, 다 펴져 있으면 접는다
      const ids = notesRef.current.filter((m) => sameAnchor(anchor, m)).map((m) => m.id);
      const now = getNoteUi();
      const open = ids.some((k) => !now[k]?.open);
      toggleNotes(ids, open);
      if (open) ids.forEach(bringNoteToFront);
    });

    // 마우스를 올린 밑줄: 손 모양 + 그 문구 진하게. 한 프레임에 한 번만 재고, 칠해 둔 범위가 끊겼으면 다시 찾는다
    let frame = 0;
    let at: { x: number; y: number; target: Element } | null = null;
    let cursorOn: HTMLElement | null = null;
    const cursor = (el: HTMLElement | null, on: boolean) => {
      if (cursorOn && cursorOn !== el) cursorOn.style.cursor = '';
      cursorOn = el;
      if (el && el.style.cursor !== (on ? 'pointer' : '')) el.style.cursor = on ? 'pointer' : '';
    };
    const hover = () => {
      frame = 0;
      const el = live();
      if (!el || !at || !el.contains(at.target)) { cursor(null, false); return; }
      // 포스트잇 층도 본문 안에 있다 — 포스트잇 · 아이콘 위에서는 밑의 밑줄을 찾지 않는다
      if (at.target.closest('.note-layer > *')) { cursor(el, false); return; }
      if (painted.current.some((p) => !el.contains(p.range.startContainer))) painted.current = rangesOf(el, notesRef.current);
      const id = hitAt(painted.current, at.x, at.y);
      cursor(el, !!id);
      // 포스트잇 쪽에서 올린 진하게는 건드리지 않는다
      if (!at.target.closest('[data-note]')) setNoteHot(id ?? '');
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
      at = { x: e.clientX, y: e.clientY, target: e.target };
      if (!frame) frame = requestAnimationFrame(hover);
    };
    // 포스트잇에 마우스를 올리면 그 밑줄을 진하게
    const onOver = (e: MouseEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      const note = t?.closest<HTMLElement>('[data-note]');
      if (note) setNoteHot(note.dataset.note ?? '');
      else if (!root.current?.contains(t)) setNoteHot('');
    };
    document.addEventListener('pointermove', onMove, { passive: true, capture: true });
    document.addEventListener('mouseover', onOver);
    calm.current = () => { cursor(null, false); setNoteHot(''); };
    return () => {
      stop();
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', onMove, { capture: true });
      document.removeEventListener('mouseover', onOver);
      cursor(null, false);
      setNoteHot('');
    };
  }, [root]);

  // 컨닝이 시작되면 진하게 · 손 모양을 거둔다
  useEffect(() => { if (readOnly) calm.current(); }, [readOnly]);

  return null;
}
