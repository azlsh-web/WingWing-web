/**
 * 포스트잇 한 장: 윗띠와 종이. 붙인 자리와 옮긴 거리는 NoteBoard가 정해 준다.
 * - 윗띠를 끌면 옮겨진다(손가락도). 윗띠: 색 4개 · — 접기(오른쪽 끝). 아래 줄: 🖼 그림 · 🗑 지우기("지울까요?" 창) — 접기와 지우기를 멀리 떼어 둔다.
 *   접기 버튼은 늘 보인다. 마우스로 쓰는 PC의 색·그림·지우기 버튼은 평소엔 흐리게, 포스트잇에 올리거나 초점을 두면 또렷하게(터치 기기는 늘 또렷).
 * - 크기는 자동(폭은 표에 맞춰, 높이는 글에 맞춰). 일반 창처럼 네 변 · 네 모서리를 끌면 그 크기로 남고, 가장자리를 두 번 누르면 다시 자동.
 *   오른쪽 아래 모서리에는 잡을 수 있다는 빗금 손잡이가 보인다.
 * - 글을 누르면 그 자리에서 고치고, 벗어나면 저장한다. 비운 채 벗어나면 원래 글로 돌아가고, 새 포스트잇은 사라진다.
 * - 그림: Ctrl+V(캡처)·이미지 끌어다 놓기·🖼. 쓰는 중이면 커서 자리에 [그림 N]으로 들어가고, 그 글자를 지우면 그림이 빠진다.
 * 포스트잇 = 내 개인 메모(user_notes): 나만 보이고 열람자도 쓸 수 있다. 예전에 콘텐츠 블록(postit)으로 붙인 것은 관리자에게만 보인다.
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type Ref, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, Minus, Trash2 } from 'lucide-react';
import { acceptOf } from '../../../core';
import { useData, useNoteImageUrls, useNotes, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, ContentBlock, MarkColor, SubjectSnapshot, UserNote } from '../../../types/schema';
import { appendFig, figKeys, withLooseFirst } from './noteBody';
import { useImageDrop } from '../images';
import { Button, Markdown, MarkdownEditor, Modal, useToast, type MarkdownEditorHandle } from '../../../ui';
import { PEN_COLORS, PEN_COLOR_LABEL } from './pen';
import { swallowNextClick, TAP_MOVE, tapHandlers } from './noteTap';
import { DRAFT_ID, bringNoteToFront, clearNoteEditing, endNoteDraft, setNoteEditing, revealOnMount, takeReveal, toggleNotes, forgetNoteUi, getNoteDraft, patchNoteDraft, rememberColor, setNoteUi, type NoteDraft } from './noteStore';
import { revealDelta, type Edge, type PaperBox } from './noteLayout';
import { zoomOf } from './noteUnits';
import { allowScroll } from './scrollKeeper';
import './Postits.css';

/** 한 포스트잇에 붙일 수 있는 그림 수 (서버·DB와 같은 값) */
const MAX_IMAGES = 10;
const tooMany = () => new Error(`그림은 포스트잇 한 장에 ${MAX_IMAGES}장까지 붙일 수 있어요.`);
const touch = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

/** 그림 key → 화면 URL 찾기 (내 포스트잇은 Storage 경로, 예전 관리자 포스트잇은 그림 key) */
type Resolve = (key: string) => string | undefined;

/** NoteBoard가 정해 주는 자리. onMove(끈 만큼)로 새 자리를 돌려준다 */
export type CardPlace = {
  left: number; top: number; width: number; /** 손으로 늘린 높이 (없으면 글에 맞춘다) */ height?: number; z: number; onMove: (dx: number, dy: number) => void;
  /** 끈 거리를 여유 규칙 안으로 맞춘 거리 — 끄는 동안에도 칸 가장자리 16px 안쪽에서 멈춘다 */
  limitDrag: (dx: number, dy: number) => { x: number; y: number };
  /** 가장자리를 끈 만큼 바뀐 종이 (최소 크기와 칸 여유 안) */
  resize: (edge: Edge, box: PaperBox, dx: number, dy: number) => PaperBox;
  onResize: (edge: Edge, box: PaperBox) => void;
  /** 자동 크기로 되돌리기 (이미 자동이면 없다) */
  onAutoSize?: () => void;
  /** 누른 점 표시의 가로 위치(종이 윗변 위, 종이 왼쪽에서 잰 거리). 종이가 위아래로 비켜나 있으면 없다 */
  point?: number;
  /** 아이콘 가운데(종이 기준) — 펼칠 때 여기서 커져 나오고 접을 때 여기로 줄어든다 */
  origin?: string; motion?: 'in' | 'out';
  /** 지금 보는 문구를 덮고 있어 흐려져 비켜 준다(눌리지 않음) */
  yielding?: boolean;
};

type NoteEdit = { markdown: string; used: string[] };
type NoteEditorHandle = { saveAndFold: () => void };
// 포스트잇은 ? 버튼 대신 빈 칸 안내로 쓰는 법을 알린다 (사용자 2026-12-01). 기호만 늘어놓으면 깨진 문장처럼 읽혀 줄마다 한 문장으로 (12-13)
const NOTE_PLACEHOLDER = '메모를 적어 보세요.\n/ 를 치면 목록·표를 넣어요.\n바깥을 누르면 저장돼요.';

/**
 * 글·그림 입력칸 (노션식 편집기). 붙인 그림은 커서 자리에 그대로 보이고, 지우면 빠진다.
 * 칸을 벗어나면 onCommit(마크다운, 쓰인 그림 key), Esc는 onCommit(null) = 고치기 취소. Ctrl+Enter는 다 썼다.
 * 줄바꿈 한 번도 그대로 줄바꿈 — 예전 메모가 입력한 그대로 보이게 (lineBreaks).
 */
function BodyEditor({ initial, attachments, resolve, autoFocus = true, editorRef, forceSave, onFocus, onUpload, onCommit }: {
  initial: string; attachments: string[]; resolve: Resolve; autoFocus?: boolean;
  editorRef: Ref<NoteEditorHandle>;
  forceSave?: boolean;
  onFocus?: () => void;
  onUpload: (f: File) => Promise<string>; onCommit: (result: NoteEdit | null, fold: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<MarkdownEditorHandle>(null);
  // 이 포스트잇에 붙일 수 있는 그림 key: 원래 붙인 것 + 지금 올린 것 (남의 key를 글로 쳐 넣어도 그림이 되지 않게)
  const allowed = useRef(new Set(attachments));
  const done = useRef(false);
  const uploading = useRef(0);
  const commitLater = useRef<{ fold: boolean } | null>(null);
  const interacted = useRef(false);
  const current = () => editor.current?.getMarkdown() ?? initial;

  useEffect(() => {
    if (!autoFocus || !touch()) return;
    // 폰: 자판이 올라오며 가린 칸만 다시 보여 준다. 종이를 보여 주는 스크롤은 CardShell이 여유 규칙으로 한다.
    const timer = window.setTimeout(() => {
      const el = box.current;
      if (!el || !el.contains(document.activeElement)) return;
      allowScroll();
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [autoFocus]);

  const finish = useCallback((cancel: boolean, fold = false) => {
    if (done.current) return;
    // 그림이 올라오는 동안 접기를 눌러도 업로드한 뒤 한 번만 저장한다.
    if (!cancel && uploading.current > 0) {
      commitLater.current = { fold: fold || !!commitLater.current?.fold };
      return;
    }
    done.current = true;
    const markdown = current();
    const unchanged = markdown === initial;
    onCommit(cancel || (!forceSave && unchanged) ? null : { markdown, used: figKeys(markdown).filter((k) => allowed.current.has(k)) }, fold);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- current()는 편집기 ref를 읽는다
  }, [forceSave, onCommit, initial]);
  useImperativeHandle(editorRef, () => ({ saveAndFold: () => finish(false, true) }), [finish]);

  useEffect(() => {
    const card = box.current?.closest('.note-card');
    if (!card) return;
    // 빈 배경을 눌렀을 때 포커스가 그대로여도 저장한다.
    const outside = (event: MouseEvent) => {
      if (interacted.current && event.target instanceof Element && !card.contains(event.target)
          && !event.target.closest('[aria-modal="true"], dialog[open], [data-editor-pop]')) finish(false);
    };
    window.addEventListener('click', outside, true);
    return () => window.removeEventListener('click', outside, true);
  }, [finish]);

  const drop = useImageDrop(async (f) => {
    const used = figKeys(current()).filter((k) => allowed.current.has(k));
    if (used.length >= MAX_IMAGES) throw tooMany();
    uploading.current += 1;
    interacted.current = true;
    try {
      const key = await onUpload(f);
      allowed.current.add(key);
      editor.current?.insertImage(key);
    } finally {
      uploading.current -= 1;
      if (commitLater.current && uploading.current === 0) {
        const { fold } = commitLater.current;
        commitLater.current = null;
        finish(false, fold);
      }
    }
  });

  return (
    <div ref={box} className="nc-editor" {...drop.handlers}>
      <MarkdownEditor handle={editor} className="nc-input" value={initial} label="포스트잇 내용" lineBreaks autoFocus={autoFocus} placeholder={NOTE_PLACEHOLDER}
        resolveAsset={(k) => (allowed.current.has(k) ? resolve(k) : undefined)}
        onChange={() => { interacted.current = true; }}
        onFocus={() => { interacted.current = true; onFocus?.(); }}
        onBlur={(e) => {
          const next = e.relatedTarget;
          if (!next || (!e.currentTarget.closest('.note-card')?.contains(next)
              && !next.closest('[aria-modal="true"], dialog[open], [data-editor-pop]'))) finish(false);
        }}
        onSave={() => finish(false)}
        onCancel={() => finish(true)}
        onImageFile={(f) => drop.pick(f)} />
      {drop.busy && <p className="nc-busy" role="status">그림 올리는 중…</p>}
    </div>
  );
}

/** 본문에서 더는 못 찾는 예전 문구: 어디에 붙였던 포스트잇인지 작게 (단원 제목 줄로 옮겨 와 있다) */
function LostQuote({ quote }: { quote?: string }) {
  return quote ? <p className="nc-quote" title="본문이 바뀌어 이 문구를 찾지 못해요">{quote}</p> : null;
}

/** 저장된 본문 보기: 순서 정보 없는 예전 그림은 글 위에(withLooseFirst), 나머지는 본문 순서대로.
 *  편집기와 같은 규칙(마크다운 · 줄바꿈 그대로). 이 포스트잇에 붙인 그림만 그린다 */
function NoteView({ markdown, attachments, resolve }: { markdown: string; attachments: string[]; resolve: Resolve }) {
  return <div className="nc-text"><Markdown markdown={markdown} lineBreaks resolveAsset={(k) => (attachments.includes(k) ? resolve(k) : undefined)} /></div>;
}

/** 누를 때 쓰던 입력칸이 벗어나지 않게 (색을 바꾸거나 지울 때 저장이 먼저 일어나지 않게) */
const keepFocus = (e: ReactPointerEvent) => e.preventDefault();

/** 윗띠: 색 4개(왼쪽) … — 접기(오른쪽 끝). 지우기는 일부러 멀리(종이 아래 줄) — 접으려다 지우지 않게 */
function TopTools({ color, onColor, onFold }: { color: MarkColor; onColor?: (c: MarkColor) => void; onFold?: () => void }) {
  return (
    <>
      {onColor && (
        <span className="nc-colors" role="group" aria-label="포스트잇 색">
          {PEN_COLORS.map((c) => (
            <button key={c} type="button" className={`nc-dot paper-${c}`} aria-pressed={color === c} aria-label={`${PEN_COLOR_LABEL[c]} 포스트잇`} title={PEN_COLOR_LABEL[c]}
              onPointerDown={keepFocus} onClick={() => onColor(c)} />
          ))}
        </span>
      )}
      {onFold && (
        <button type="button" className="nc-btn nc-fold" aria-label="포스트잇 접기" title="저장하고 접기" onPointerDown={keepFocus} onClick={onFold}>
          <Minus size={16} aria-hidden />
        </button>
      )}
    </>
  );
}

/** 종이 아래 줄: 🖼 그림(왼쪽) … 🗑 지우기(오른쪽) — 저장된 포스트잇은 "지울까요?" 창으로 한 번 묻는다 (홈 과목·목차 지우기와 같은 창) */
function FootTools({ onPick, onRemove, removeNow }: {
  onPick?: (f: File | null) => void; onRemove: () => void;
  /** 새 포스트잇(아직 저장 전)은 한 번에 버린다 */
  removeNow?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="nc-foot">
      {onPick && (
        <>
          <input ref={file} type="file" accept={acceptOf('image')} hidden onChange={(e) => { onPick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <button type="button" className="nc-btn" aria-label="그림 붙이기" title="그림 붙이기 (Ctrl+V·끌어놓기도 돼요)" onClick={() => file.current?.click()}>
            <ImagePlus size={15} aria-hidden />
          </button>
        </>
      )}
      <button type="button" className="nc-btn nc-del" aria-label="포스트잇 지우기" title="지우기"
        onPointerDown={keepFocus} onClick={() => { if (removeNow) onRemove(); else setAsking(true); }}>
        <Trash2 size={15} aria-hidden />
      </button>
      {/* 창은 포스트잇 밖(body)에 — 포스트잇 안의 종이·잉크 색이 창에 물들지 않게 */}
      {asking && createPortal(<Modal open title="포스트잇을 지울까요?" onClose={() => setAsking(false)}
        actions={<>
          <Button variant="ghost" onClick={() => setAsking(false)}>취소</Button>
          <Button variant="danger" onClick={() => { setAsking(false); onRemove(); }}>지우기</Button>
        </>}>
        <p>이 포스트잇의 글과 그림이 지워져요. 되돌릴 수 없어요.</p>
      </Modal>, document.body)}
    </div>
  );
}

/** 개념 칸 위에 떠 있는 버튼들 (오른쪽 아래 🎧·📒, 폰 아래 펜툴 막대) — 펼친 종이가 그 밑에 깔리지 않게 */
const FLOATING = '.float-corner > *, .resume-corner > *';
/** 폰 배치 (phone.css와 같은 폭) — 글을 쓰는 동안 아래 막대가 숨는다 */
const PHONE = '(max-width: 760px)';

/** 종이가 개념 칸 안에 여유(ROOM) 있게 다 보이도록 세로로 스크롤한다. 종이와 겹치는 떠 있는 버튼 위까지를 보이는 칸으로 친다 */
function revealCard(card: HTMLElement) {
  const pane = card.closest<HTMLElement>('.col-scroll');
  if (!pane || !card.isConnected) return;
  const view = pane.getBoundingClientRect();
  const r = card.getBoundingClientRect();
  const top = view.top + pane.clientTop;
  let bottom = top + pane.clientHeight;
  for (const f of document.querySelectorAll<HTMLElement>(FLOATING)) {
    const q = f.getBoundingClientRect();
    if (q.height && q.left < r.right && q.right > r.left && q.top < bottom && q.bottom > top + pane.clientHeight / 2) bottom = q.top;
  }
  // 다 가려진(스크롤해 멀리 간) 종이는 끌어오지 않는다 — 걸쳐 있을 때만
  if (r.bottom <= top || r.top >= top + pane.clientHeight) return;
  const delta = revealDelta(r.top, r.bottom, top, bottom);
  if (!delta) return;
  allowScroll();
  pane.scrollTop += delta;
}

const EDGES: Edge[] = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];
const SIZE_STEPS: Record<string, [number, number]> = { ArrowRight: [12, 0], ArrowLeft: [-12, 0], ArrowDown: [0, 12], ArrowUp: [0, -12] };

/** 종이 가장자리 8곳: 끌면 그쪽으로 늘어난다. 오른쪽 아래는 초점을 받아 방향키로도 바꾼다. 두 번 누르면(초점이 있으면 Enter) 자동 크기 */
function ResizeEdges({ card, place, onPreview }: { card: () => HTMLElement | null; place: CardPlace; onPreview: (box: PaperBox | null) => void }) {
  const from = useRef<{ edge: Edge; x: number; y: number; z: number; box: PaperBox } | null>(null);
  const last = useRef<PaperBox | null>(null);
  const boxNow = (): PaperBox => {
    const el = card();
    return { x: place.left, y: place.top, w: el?.offsetWidth ?? place.width, h: el?.offsetHeight ?? 0 };
  };
  const handlers = (edge: Edge) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault(); // 쓰던 칸을 벗어나 저장되지 않게
      e.currentTarget.setPointerCapture(e.pointerId);
      from.current = { edge, x: e.clientX, y: e.clientY, z: zoomOf(e.currentTarget), box: boxNow() };
      last.current = null;
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const f = from.current;
      if (!f) return;
      if (!last.current && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 3) return; // 두 번 누르기의 흔들림
      last.current = place.resize(f.edge, f.box, (e.clientX - f.x) / f.z, (e.clientY - f.y) / f.z);
      onPreview(last.current);
    },
    onPointerUp: () => {
      const f = from.current;
      from.current = null;
      onPreview(null);
      if (f && last.current) place.onResize(f.edge, last.current);
    },
    onPointerCancel: () => { from.current = null; onPreview(null); },
    onDoubleClick: () => place.onAutoSize?.(),
  });
  return EDGES.map((edge) => (edge === 'se'
    ? <button key={edge} type="button" className="nc-edge se" aria-label="포스트잇 크기 조절" title="끌어서 크기 바꾸기 · 두 번 누르면 자동 크기" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter"
        {...handlers(edge)}
        onKeyDown={(e) => {
          const d = SIZE_STEPS[e.key];
          if ((!d && e.key !== 'Enter') || e.altKey || e.ctrlKey || e.metaKey) return;
          e.preventDefault();
          if (!d) { place.onAutoSize?.(); return; }
          const side: Edge = d[0] ? 'e' : 's';
          place.onResize(side, place.resize(side, boxNow(), d[0], d[1]));
        }} />
    : <span key={edge} className={`nc-edge ${edge}`} aria-hidden {...handlers(edge)} />));
}

/**
 * 포스트잇 껍데기: 윗띠(끌어 옮기기 + 색·접기) + 종이(본문) + 아래 줄(그림·지우기). 누르면 맨 위로 올라온다.
 * 윗띠는 버튼을 잡고도 끌 수 있다. 끄는 동안에도 여유 규칙 안에서만 움직이고(limitDrag), 놓으면 그 왼쪽 위가 포스트잇의 자리가 된다.
 * 새로 붙이거나 방금 편 종이는 처음 그려질 때 화면에 다 보이게 한 번 스크롤한다.
 * 펼칠 때는 아이콘 자리에서 커져 나오고, 접을 때는 아이콘 쪽으로 줄어든다(place.motion·origin).
 */
function CardShell({ uiId, noteId, color, place, editing, over, dropHandlers, top, foot, children, saving }: {
  uiId: string; noteId?: string; color: MarkColor; place: CardPlace; editing: boolean; over?: boolean; saving?: boolean;
  dropHandlers?: ReturnType<typeof useImageDrop>['handlers']; top: ReactNode; foot: ReactNode; children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [sizing, setSizing] = useState<PaperBox | null>(null);
  const fixedHeight = sizing?.h ?? place.height;
  const from = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef({ x: 0, y: 0 });
  const scale = useRef(1);
  // 윗띠 버튼(색·접기)을 잡음: 짧게 누르면 버튼, 움직이면 끌기 (폰은 윗띠 절반 넘게가 버튼이라 — 사용자 2026-12-03)
  const onButton = useRef(false);

  useLayoutEffect(() => {
    if (uiId !== DRAFT_ID && !takeReveal(uiId)) return;
    // 입력칸 높이가 잡힌 뒤(다음 그리기)에 잰다. 개발 모드의 두 번 실행에도 한 번은 돌게 취소하지 않는다
    const card = root.current;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (card) revealCard(card); }));
  }, [uiId]);

  // 폰: 쓰는 동안 숨었던 아래 막대가 다 쓰고 나면 다시 올라와 종이 아랫부분을 덮는다 → 그때 한 번 더 여유 있게 보여 준다
  function afterTyping(e: ReactFocusEvent<HTMLDivElement>) {
    const card = root.current;
    if (!card || !window.matchMedia(PHONE).matches || (e.relatedTarget instanceof Node && card.contains(e.relatedTarget))) return;
    requestAnimationFrame(() => requestAnimationFrame(() => revealCard(card)));
  }

  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (saving || !e.isPrimary || e.button !== 0) return;
    e.preventDefault(); // 끄는 동안 글자가 골라지거나(PC) 화면이 스크롤되지(폰) 않게. 쓰던 칸도 그대로 둔다
    const button = (e.target as Element).closest('button');
    onButton.current = !!button;
    (button ?? e.currentTarget).setPointerCapture(e.pointerId); // 버튼이 잡고 있어야 짧게 눌렀을 때 click이 버튼에 간다
    from.current = { x: e.clientX, y: e.clientY };
    scale.current = zoomOf(e.currentTarget); // 화면에서 끈 거리 → 본문 px (글자 크기 zoom)
    moved.current = { x: 0, y: 0 };
    if (!button) setDrag({ x: 0, y: 0 });
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    if (!from.current) return;
    // 버튼 위에서 시작했으면 손가락이 조금 흔들린 것은 누르기로 본다
    if (onButton.current && !drag && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) < TAP_MOVE * 2) return;
    const z = scale.current;
    moved.current = place.limitDrag((e.clientX - from.current.x) / z, (e.clientY - from.current.y) / z);
    setDrag(moved.current);
  }
  function up() {
    if (!from.current) return;
    from.current = null;
    if (onButton.current && drag) swallowNextClick();
    setDrag(null);
    const { x, y } = moved.current;
    if (Math.abs(x) > 2 || Math.abs(y) > 2) place.onMove(x, y);
  }

  return (
    <div ref={root} className={`note-card paper-${color} ${editing ? 'editing' : ''} ${drag || sizing ? 'dragging' : ''} ${fixedHeight ? 'sized' : ''} ${over ? 'drop-over' : ''} ${saving ? 'saving' : ''} ${place.motion === 'in' ? 'opening' : place.motion === 'out' ? 'closing' : ''} ${place.yielding ? 'yielding' : ''}`}
      style={{ left: sizing?.x ?? place.left, top: sizing?.y ?? place.top, width: sizing?.w ?? place.width, height: fixedHeight, zIndex: place.z, transform: drag ? `translate(${drag.x}px, ${drag.y}px)` : undefined, transformOrigin: place.origin }}
      role="group" aria-label="포스트잇" data-note={noteId} data-ui={uiId} onPointerDownCapture={() => bringNoteToFront(uiId)} onBlur={afterTyping} {...dropHandlers}>
      {place.point !== undefined && !drag && !sizing && <span className="note-point" style={{ left: place.point }} aria-hidden />}
      <div className="nc-strip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} title="끌어서 옮기기">
        {top}
      </div>
      {children}
      {foot}
      {!saving && <ResizeEdges card={() => root.current} place={place} onPreview={setSizing} />}
    </div>
  );
}

/**
 * 종이 부분: 보기 ↔ 고치기. 보기에서 짧게 누르거나 Enter면 고친다.
 * 짧게 누름은 pointer로 판정한다(noteTap) — 끌어 글자를 고르거나 길게 누르면 고치지 않고, 어딘가 남은 글자 고르기는 상관없다
 */
function Paper({ editing, onEdit, children }: { editing: boolean; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="nc-body" tabIndex={editing ? -1 : 0} aria-label={editing ? undefined : '누르면 고쳐요'}
      {...tapHandlers<HTMLDivElement>(() => { if (!editing) onEdit(); }, 'click')}
      onKeyDown={(e) => { if (!editing && e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); onEdit(); } }}>
      {children}
    </div>
  );
}

/** 내 포스트잇 한 장 (개인 메모) */
export function MyNoteCard({ note, place, lost, focus }: { note: UserNote; place: CardPlace; lost: boolean; focus?: boolean }) {
  const toast = useToast();
  const { update, remove, uploadImage } = useNotes(note.subjectId);
  const [editing, setEditing] = useState(true);
  const [editActivated, setEditActivated] = useState(false);
  const editorRef = useRef<NoteEditorHandle>(null);
  const media = note.mediaPaths ?? [];
  // 쓰는 중에 새로 올린 그림도 미리 보이게 지도에 더한다
  const [extra, setExtra] = useState<string[]>([]);
  const urls = useNoteImageUrls(note.subjectId, [...media, ...extra.filter((p) => !media.includes(p))]);
  const resolve: Resolve = (k) => urls.get(k);
  const loose = media.filter((p) => !figKeys(note.markdown).includes(p));
  const color = note.color ?? 'yellow';
  // 고치는 동안: 이 문구를 진하게, 이 문구를 덮은 다른 포스트잇은 비켜 주게
  useEffect(() => () => clearNoteEditing(note.id), [note.id]);
  const save = (patch: { markdown?: string; mediaPaths?: string[]; color?: MarkColor }) => update(note.id, patch).catch(() => toast('포스트잇을 저장하지 못했어요.', 'error'));

  // 고치지 않는 중에 붙인 그림은 본문 끝에 (예전 그림은 이때 본문 맨 위로 옮겨 순서를 갖게 한다)
  const drop = useImageDrop(async (f) => {
    if (media.length >= MAX_IMAGES) throw tooMany();
    const p = await uploadImage(f);
    await update(note.id, { markdown: appendFig(withLooseFirst(note.markdown, loose), p), mediaPaths: [...media, p] });
  });

  function commit(r: NoteEdit | null, fold: boolean) {
    clearNoteEditing(note.id);
    setEditing(false);
    setExtra([]);
    if (fold) toggleNotes([note.id], false);
    if (!r || (!r.markdown.trim() && !r.used.length)) return; // 취소·비우기는 원래대로
    if (r.markdown === note.markdown && r.used.join('|') === media.join('|')) return;
    void save({ markdown: r.markdown, mediaPaths: r.used });
  }

  const top = (
    <TopTools color={color}
      onColor={(c) => { rememberColor(c); if (c !== color) void save({ color: c }); }}
      onFold={() => editorRef.current ? editorRef.current.saveAndFold() : toggleNotes([note.id], false)} />
  );
  const foot = <FootTools onPick={editing ? undefined : drop.pick} onRemove={() => void remove(note.id).then(() => forgetNoteUi(note.id), () => toast('지우지 못했어요.', 'error'))} />;
  return (
    <CardShell uiId={note.id} noteId={note.id} color={color} place={place} editing={editing} over={drop.over} top={top} foot={foot}
      dropHandlers={editing ? undefined : drop.handlers}>
      <Paper editing={editing} onEdit={() => { setEditActivated(true); setEditing(true); }}>
        {lost && <LostQuote quote={note.quote} />}
        {editing
          ? <BodyEditor initial={withLooseFirst(note.markdown, loose)} attachments={media} resolve={resolve} editorRef={editorRef} onCommit={commit} autoFocus={focus || editActivated}
              onFocus={() => { setNoteEditing(note.id); bringNoteToFront(note.id); }}
              onUpload={async (f) => { const p = await uploadImage(f); setExtra((x) => [...x, p]); return p; }} />
          : <NoteView markdown={withLooseFirst(note.markdown, loose)} attachments={media} resolve={resolve} />}
        {drop.busy && <p className="nc-busy" role="status">그림 올리는 중…</p>}
      </Paper>
    </CardShell>
  );
}

/** 새 포스트잇: 적는 동안 붙인 그림은 미리 올려 두고, 칸을 벗어날 때 글과 함께 저장한다. 비우고 벗어나면 사라진다 */
export function DraftCard({ draft, subjectId, place }: { draft: NoteDraft; subjectId: string; place: CardPlace }) {
  const toast = useToast();
  const { add, uploadImage } = useNotes(subjectId);
  const [paths, setPaths] = useState<string[]>([]);
  const urls = useNoteImageUrls(subjectId, paths);
  const [saving, setSaving] = useState<NoteEdit | null>(null);
  const [retry, setRetry] = useState<NoteEdit | null>(null);
  const editorRef = useRef<NoteEditorHandle>(null);
  const thrown = useRef(false);
  const upload = async (f: File) => { const p = await uploadImage(f); setPaths((x) => [...x, p]); return p; };

  async function commit(r: NoteEdit | null, fold: boolean) {
    if (thrown.current || saving) return;
    if (!r || (!r.markdown.trim() && !r.used.length)) { endNoteDraft(draft.token); return; }
    setSaving(r);
    // 쓰는 동안 바꾼 색과 위치가 저장된 포스트잇에도 이어지게 한다.
    const now = getNoteDraft()?.token === draft.token ? getNoteDraft()! : draft;
    try {
      const made = await add(now.nodeId, r.markdown, undefined, r.used, now.color, now.place);
      setNoteUi(made.id, { open: !fold });
      if (!fold) { bringNoteToFront(made.id); revealOnMount(made.id); }
      endNoteDraft(draft.token);
    } catch {
      setRetry(r);
      setSaving(null);
      toast('포스트잇을 저장하지 못했어요. 다시 저장해 주세요.', 'error');
    }
  }

  const top = <TopTools color={draft.color} onColor={saving ? undefined : (c) => { rememberColor(c); patchNoteDraft({ color: c }); }}
    onFold={saving ? undefined : () => editorRef.current?.saveAndFold()} />;
  const foot = !saving && <FootTools removeNow onRemove={() => { thrown.current = true; endNoteDraft(draft.token); }} />;
  return (
    <CardShell uiId={DRAFT_ID} color={draft.color} place={place} editing={!saving} saving={!!saving} top={top} foot={foot}>
      <Paper editing onEdit={() => undefined}>
        {saving != null
          ? <NoteView markdown={saving.markdown} attachments={saving.used} resolve={(k) => urls.get(k)} />
          : <BodyEditor initial={retry?.markdown ?? ''} attachments={retry?.used ?? []} forceSave editorRef={editorRef}
              resolve={(k) => urls.get(k)} onUpload={upload} onCommit={(r, fold) => void commit(r, fold)} />}
      </Paper>
    </CardShell>
  );
}

/** 예전 관리자 포스트잇 (콘텐츠 블록): 모양은 같고(노랑), 그림은 과목 그림(assets)으로 올린다 */
export function LegacyCard({ block, rev, snap, urls, place, focus }: {
  block: ContentBlock; rev?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; place: CardPlace; focus?: boolean;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [editing, setEditing] = useState(true);
  const [editActivated, setEditActivated] = useState(false);
  const editorRef = useRef<NoteEditorHandle>(null);
  const markdown = rev?.markdown ?? '';
  const keys = rev?.mediaKeys ?? [];
  const loose = keys.filter((k) => !figKeys(markdown).includes(k));
  const resolve: Resolve = (k) => urls.get(k);
  useEffect(() => () => clearNoteEditing(block.id), [block.id]);

  async function upload(f: File) {
    const key = `img_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    await port.uploadAsset({ subjectId: snap.subject.id, key, blob: f, caption: f.name === 'image.png' ? '캡처' : f.name });
    await refresh(snap.subject.id); // 새 그림 URL을 받아 미리 보이게
    return key;
  }
  async function save(next: string, mediaKeys: string[]) {
    try {
      await port.saveRevision({ blockId: block.id, draft: { markdown: next, mediaKeys }, source: 'user-edit', baseRevisionId: block.currentRevisionId });
      await refresh(snap.subject.id);
    } catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
  }
  const drop = useImageDrop(async (f) => {
    if (!rev) throw new Error('그림을 붙일 포스트잇이 없어요.');
    const key = await upload(f);
    await save(appendFig(withLooseFirst(markdown, loose), key), [...keys, key]);
  });
  function commit(r: NoteEdit | null, fold: boolean) {
    clearNoteEditing(block.id);
    setEditing(false);
    if (fold) toggleNotes([block.id], false);
    if (!r || (!r.markdown.trim() && !r.used.length)) return;
    if (r.markdown === markdown && r.used.join('|') === keys.join('|')) return;
    void save(r.markdown, r.used);
  }
  async function remove() {
    try { await port.deleteBlock(block.id); forgetNoteUi(block.id); await refresh(snap.subject.id); }
    catch { toast('지우지 못했어요.', 'error'); }
  }

  const top = <TopTools color="yellow" onFold={() => editorRef.current ? editorRef.current.saveAndFold() : toggleNotes([block.id], false)} />;
  const foot = <FootTools onPick={editing || !rev ? undefined : drop.pick} onRemove={() => void remove()} />;
  return (
    <CardShell uiId={block.id} color="yellow" place={place} editing={editing} over={drop.over} top={top} foot={foot}
      dropHandlers={editing ? undefined : drop.handlers}>
      <Paper editing={editing} onEdit={() => { setEditActivated(true); setEditing(true); }}>
        {editing
          ? <BodyEditor initial={withLooseFirst(markdown, loose)} attachments={keys} resolve={resolve} editorRef={editorRef} onUpload={upload} onCommit={commit} autoFocus={focus || editActivated}
              onFocus={() => { setNoteEditing(block.id); bringNoteToFront(block.id); }} />
          : <NoteView markdown={withLooseFirst(markdown, loose)} attachments={keys} resolve={resolve} />}
        {drop.busy && <p className="nc-busy" role="status">그림 올리는 중…</p>}
      </Paper>
    </CardShell>
  );
}
