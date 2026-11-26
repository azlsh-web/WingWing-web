/**
 * 포스트잇 목록: 문구 옆·단원 제목 옆 창(NotePop) 안에 그린다.
 * 문구 창에는 문구가 바로 위에 있으니 머리 없이 글·그림만, 단원 창의 "문구를 못 찾는" 포스트잇은 예전 문구를 작게 위에 둔다.
 * 글과 그림은 입력한 순서대로. 누르면 그 자리에서 고치고, 칸을 벗어나면 저장한다.
 * 비어 있게 두고 벗어나면 새 포스트잇은 사라지고, 고치던 포스트잇은 원래 글로 돌아간다. 모서리 🗑는 두 번 눌러 지운다.
 * 그림: Ctrl+V(캡처)·이미지 끌어다 놓기·모서리 🖼(폰). 쓰는 중이면 커서 자리에 [그림 N]으로 들어가고, 그 글자를 지우면 그림이 빠진다.
 * 포스트잇 = 내 개인 메모(user_notes): 나만 보이고 열람자도 쓸 수 있다. 예전에 콘텐츠 블록(postit)으로 붙인 것은 관리자에게만 보인다.
 */
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { acceptOf, comparePosition } from '../../../core';
import { useData, useNoteImageUrls, useNotes, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, ContentBlock, Id, NoteAnchor, SubjectSnapshot, UserNote } from '../../../types/schema';
import { appendFig, figKeys, fromEditable, insertAt, label, toEditable, withLooseFirst } from './noteBody';
import { useImageDrop } from '../images';
import { Markdown, useToast } from '../../../ui';
import { useSubjectView } from './view';

/** 한 포스트잇에 붙일 수 있는 그림 수 (서버·DB와 같은 값) */
const MAX_IMAGES = 10;
const tooMany = () => new Error(`그림은 포스트잇 한 장에 ${MAX_IMAGES}장까지 붙일 수 있어요.`);
const LABEL_IN_TEXT = /\[그림 (\d+)\]/g;

/** 그림 key → 화면 URL 찾기 (내 포스트잇은 Storage 경로, 예전 관리자 포스트잇은 그림 key) */
type Resolve = (key: string) => string | undefined;

/**
 * 글·그림 입력칸. 저장된 본문(그림 줄 포함)을 [그림 N]으로 바꿔 보여 주고, 붙인 그림은 커서 자리에 넣는다.
 * 칸을 벗어나면 onCommit(마크다운, 쓰인 그림 key), Esc는 onCommit(null) = 고치기 취소.
 */
function BodyEditor({ initial, placeholder, resolve, onUpload, onCommit }: {
  initial: string; placeholder?: string; resolve: Resolve;
  onUpload: (f: File) => Promise<string>; onCommit: (result: { markdown: string; used: string[] } | null) => void;
}) {
  const [start] = useState(() => toEditable(initial));
  const [text, setText] = useState(start.text);
  const textRef = useRef(start.text);
  const keys = useRef(start.keys);
  const [keyList, setKeyList] = useState(start.keys); // 그리기용 (ref는 저장할 때 최신 값)
  const area = useRef<HTMLTextAreaElement>(null);
  // 열자마자 쓸 수 있게 — 창이 자리를 잡은 뒤에만 그려지므로 여기서 포커스, 화면은 움직이지 않게
  useEffect(() => { area.current?.focus({ preventScroll: true }); }, []);
  const caret = useRef<number | null>(null);
  const done = useRef(false);
  const uploading = useRef(0);
  const commitLater = useRef(false);

  const change = (next: string) => { textRef.current = next; setText(next); };
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
    if (caret.current != null) { el.setSelectionRange(caret.current, caret.current); caret.current = null; }
  }, [text]);

  const finish = (cancel: boolean) => {
    if (done.current) return;
    // 그림을 올리는 중에 칸을 벗어나면 다 올린 뒤 그 그림까지 넣고 저장한다
    if (!cancel && uploading.current > 0) { commitLater.current = true; return; }
    done.current = true;
    onCommit(cancel ? null : fromEditable(textRef.current, keys.current));
  };

  const drop = useImageDrop(async (f) => {
    const used = new Set([...textRef.current.matchAll(LABEL_IN_TEXT)].map((m) => m[1]));
    if (used.size >= MAX_IMAGES) throw tooMany();
    const at = area.current?.selectionStart ?? textRef.current.length;
    uploading.current += 1;
    try {
      const key = await onUpload(f);
      keys.current = [...keys.current, key];
      setKeyList(keys.current);
      const next = insertAt(textRef.current, Math.min(at, textRef.current.length), label(keys.current.length));
      caret.current = next.caret;
      change(next.text);
    } finally {
      uploading.current -= 1;
      if (commitLater.current && uploading.current === 0) { commitLater.current = false; finish(false); }
    }
  });

  // 입력칸에 남아 있는 [그림 N]만 아래에 작게 보여 준다 (무엇이 몇 번인지)
  const shown = [...new Set([...text.matchAll(LABEL_IN_TEXT)].map((m) => Number(m[1])))].filter((n) => keyList[n - 1]);
  return (
    <div className="pi-editor" {...drop.handlers}>
      <textarea ref={area} className="pi-input" rows={3} value={text} placeholder={placeholder} aria-label="포스트잇 내용"
        onChange={(e) => change(e.target.value)} onBlur={() => finish(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finish(true);
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) area.current?.blur();
        }} />
      {shown.length > 0 && (
        <div className="pi-thumbs">
          {shown.map((n) => {
            const url = resolve(keyList[n - 1]!);
            return <figure key={n}>{url ? <img src={url} alt="" /> : <span className="img-loading" />}<figcaption>그림 {n}</figcaption></figure>;
          })}
        </div>
      )}
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
    </div>
  );
}

/** 단원 창에서만: 본문에서 더는 못 찾는 예전 문구 (문구 창은 문구가 바로 위에 있어 다시 쓰지 않는다) */
function LostQuote({ quote }: { quote?: string }) {
  return quote ? <p className="pi-quote" title="본문을 고쳐 이 문구를 찾지 못해요">{quote}</p> : null;
}

/** 저장된 본문 보기: 순서 정보 없는 예전 그림은 글 위에, 나머지는 본문 순서대로 */
function NoteView({ markdown, loose, resolve }: { markdown: string; loose: string[]; resolve: Resolve }) {
  return <Markdown markdown={withLooseFirst(markdown, loose)} resolveAsset={resolve} />;
}

/** 모서리 ＋(같은 자리에 한 장 더, 늘 보임)·🖼(그림 고르기, 폰)·🗑(두 번 눌러 지우기) */
function NoteTools({ onAdd, onPick, onRemove, canPick }: { onAdd: () => void; onPick: (f: File | null) => void; onRemove: () => void; canPick: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="pi-tools" onMouseLeave={() => setConfirm(false)}>
      {canPick && (
        <>
          <input ref={file} type="file" accept={acceptOf('image')} hidden onClick={(e) => e.stopPropagation()} onChange={(e) => { onPick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <button className="pi-del" aria-label="그림 붙이기" title="그림 붙이기 (Ctrl+V로도 돼요)" onClick={(e) => { e.stopPropagation(); file.current?.click(); }}>
            <ImagePlus size={13} aria-hidden />
          </button>
        </>
      )}
      <button className={`pi-del ${confirm ? 'confirm' : ''}`} aria-label={confirm ? '정말 지우기' : '포스트잇 지우기'} title={confirm ? '한 번 더 누르면 지워요' : '지우기'}
        onClick={(e) => { e.stopPropagation(); if (confirm) onRemove(); else setConfirm(true); }}>
        {confirm ? '지우기?' : <Trash2 size={13} aria-hidden />}
      </button>
      {/* ＋: 같은 자리(문구·단원)에 한 장 더 — 늘 보이고 맨 오른쪽 끝 */}
      <button className="pi-del pi-add" aria-label="여기에 포스트잇 하나 더" title="포스트잇 하나 더" onClick={(e) => { e.stopPropagation(); onAdd(); }}>
        <Plus size={14} aria-hidden />
      </button>
    </div>
  );
}

/** 새 포스트잇 칸: 적는 동안 붙인 그림은 미리 올려 두고, 칸을 벗어날 때 글과 함께 저장한다 */
function NewNote({ subjectId, placeholder, onUpload, onCommit }: {
  subjectId: string; placeholder: string;
  onUpload: (f: File) => Promise<string>; onCommit: (markdown: string, media: string[]) => void;
}) {
  const [paths, setPaths] = useState<string[]>([]);
  const urls = useNoteImageUrls(subjectId, paths);
  const upload = async (f: File) => { const p = await onUpload(f); setPaths((x) => [...x, p]); return p; };
  return (
    <div className="pi-note editing">
      <BodyEditor initial="" placeholder={placeholder} resolve={(k) => urls.get(k)} onUpload={upload}
        onCommit={(r) => onCommit(r?.markdown ?? '', r?.used ?? [])} />
    </div>
  );
}

export function NoteList({ snap, nodeId, anchor, adding: startAdding, filter, legacy, urls }: {
  snap: SubjectSnapshot; nodeId: Id;
  /** 문구 창: 이 문구 자리로 새 포스트잇을 붙인다 */
  anchor?: NoteAnchor;
  /** 열자마자 빈 입력칸 (펜툴 [포스트잇으로]) */
  adding?: boolean;
  /** 이 창에 보일 내 포스트잇 */
  filter: (n: UserNote) => boolean;
  /** 예전 관리자 포스트잇(콘텐츠 블록)도 보일지 — 단원 창에서만 */
  legacy?: boolean;
  urls: Map<string, string>;
}) {
  const [adding, setAdding] = useState(!!startAdding);
  const [editing, setEditing] = useState<string | null>(null);
  const mine = useNotes(snap.subject.id);
  const toast = useToast();
  const { canEdit } = useSubjectView();

  // 예전 콘텐츠 블록 포스트잇: 관리자만 (열람자에게 남의 메모가 보이지 않게)
  const postits = legacy && canEdit ? snap.blocks.filter((b) => b.nodeId === nodeId && b.kind === 'postit').sort(comparePosition) : [];
  const notes = mine.notes.filter((n) => n.nodeId === nodeId && filter(n)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  async function create(markdown: string, media: string[]) {
    setAdding(false);
    if (!markdown.trim() && !media.length) return; // 그림만 붙여도 남긴다
    try { await mine.add(nodeId, markdown.trim(), anchor, media); }
    catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
  }

  // ＋: 같은 자리에 한 장 더. 고치던 칸은 먼저 닫는다(blur로 저장)
  const add = () => { setEditing(null); setAdding(true); };

  return (
    <div className="pi">
      {notes.map((n) => (
        <MyNote key={n.id} note={n} lost={!anchor} editing={editing === n.id} onEdit={() => setEditing(n.id)} onDone={() => setEditing(null)}
          onUpload={mine.uploadImage} onSave={(patch) => mine.update(n.id, patch)} onRemove={() => mine.remove(n.id)} onAdd={add} />
      ))}
      {postits.map((b) => (
        <PostitNote key={b.id} block={b} rev={snap.revisions[b.id]} snap={snap} urls={urls} editing={editing === b.id}
          onEdit={() => setEditing(b.id)} onDone={() => setEditing(null)} onAdd={add} />
      ))}
      {/* 아직 한 장도 없으면 바로 입력칸 (＋는 포스트잇 오른쪽 위에 있다) */}
      {(adding || (!notes.length && !postits.length))
        && <NewNote subjectId={snap.subject.id} placeholder={anchor ? '이 문구에 붙일 메모를 적어요 (그림은 Ctrl+V)' : '내 말로 정리하거나, 설명이 마음에 안 들면 여기에 고쳐 적어요 (그림은 Ctrl+V)'}
            onUpload={mine.uploadImage} onCommit={(t, m) => void create(t, m)} />}
    </div>
  );
}

/** 내 포스트잇 한 장 (개인 메모) */
function MyNote({ note, lost, editing, onEdit, onDone, onUpload, onSave, onRemove, onAdd }: {
  note: UserNote; lost: boolean; editing: boolean; onEdit: () => void; onDone: () => void; onAdd: () => void;
  onUpload: (f: File) => Promise<string>; onSave: (patch: { markdown?: string; mediaPaths?: string[] }) => Promise<void>; onRemove: () => Promise<void>;
}) {
  const toast = useToast();
  const media = note.mediaPaths ?? [];
  // 쓰는 중에 새로 올린 그림도 미리 보이게 지도에 더한다
  const [extra, setExtra] = useState<string[]>([]);
  const urls = useNoteImageUrls(note.subjectId, [...media, ...extra.filter((p) => !media.includes(p))]);
  const resolve: Resolve = (k) => urls.get(k);
  const loose = media.filter((p) => !figKeys(note.markdown).includes(p));
  const save = (patch: { markdown?: string; mediaPaths?: string[] }) => onSave(patch).catch(() => toast('포스트잇을 저장하지 못했어요.', 'error'));

  // 고치지 않는 중에 붙인 그림은 본문 끝에 (예전 그림은 이때 본문 맨 위로 옮겨 순서를 갖게 한다)
  const drop = useImageDrop(async (f) => {
    if (media.length >= MAX_IMAGES) throw tooMany();
    const p = await onUpload(f);
    await onSave({ markdown: appendFig(withLooseFirst(note.markdown, loose), p), mediaPaths: [...media, p] });
  });

  function commit(r: { markdown: string; used: string[] } | null) {
    onDone();
    setExtra([]);
    if (!r || (!r.markdown && !r.used.length)) return; // 취소·비우기는 원래대로
    if (r.markdown === note.markdown && r.used.join('|') === media.join('|')) return;
    void save({ markdown: r.markdown, mediaPaths: r.used });
  }

  return (
    <div className={`pi-note ${editing ? 'editing' : ''} ${drop.over ? 'drop-over' : ''}`} tabIndex={editing ? -1 : 0} aria-label="포스트잇" data-note={note.id}
      onClick={() => { if (!editing) onEdit(); }} onKeyDown={(e) => { if (!editing && e.key === 'Enter' && e.target === e.currentTarget) onEdit(); }}
      {...(editing ? {} : drop.handlers)}>
      {/* 도구는 맨 앞에 두고 오른쪽으로 띄운다(float) — 글이 ＋ 밑으로 들어가지 않고 옆으로 흐른다 */}
      {!editing && <NoteTools onAdd={onAdd} canPick onPick={drop.pick} onRemove={() => void onRemove().catch(() => toast('지우지 못했어요.', 'error'))} />}
      {lost && <LostQuote quote={note.quote} />}
      {editing
        ? <BodyEditor initial={withLooseFirst(note.markdown, loose)} resolve={resolve} onCommit={commit}
            onUpload={async (f) => { const p = await onUpload(f); setExtra((x) => [...x, p]); return p; }} />
        : <NoteView markdown={note.markdown} loose={loose} resolve={resolve} />}
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
    </div>
  );
}

/** 예전 관리자 포스트잇 (콘텐츠 블록): 모양은 같고, 그림은 과목 그림(assets)으로 올린다 */
function PostitNote({ block, rev, snap, urls, editing, onEdit, onDone, onAdd }: {
  block: ContentBlock; rev?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; editing: boolean;
  onEdit: () => void; onDone: () => void; onAdd: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const markdown = rev?.markdown ?? '';
  const keys = rev?.mediaKeys ?? [];
  const loose = keys.filter((k) => !figKeys(markdown).includes(k));
  const resolve: Resolve = (k) => urls.get(k);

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
  function commit(r: { markdown: string; used: string[] } | null) {
    onDone();
    if (!r || (!r.markdown && !r.used.length)) return;
    if (r.markdown === markdown && r.used.join('|') === keys.join('|')) return;
    void save(r.markdown, r.used);
  }
  async function remove() {
    try { await port.deleteBlock(block.id); await refresh(snap.subject.id); }
    catch { toast('지우지 못했어요.', 'error'); }
  }

  return (
    <div className={`pi-note ${editing ? 'editing' : ''} ${drop.over ? 'drop-over' : ''}`} tabIndex={editing ? -1 : 0} aria-label="포스트잇" data-block={block.id}
      onClick={() => { if (!editing) onEdit(); }} onKeyDown={(e) => { if (!editing && e.key === 'Enter' && e.target === e.currentTarget) onEdit(); }}
      {...(editing ? {} : drop.handlers)}>
      {!editing && <NoteTools onAdd={onAdd} canPick={!!rev} onPick={drop.pick} onRemove={() => void remove()} />}
      {editing
        ? <BodyEditor initial={withLooseFirst(markdown, loose)} resolve={resolve} onUpload={upload} onCommit={commit} />
        : <NoteView markdown={markdown} loose={loose} resolve={resolve} />}
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
    </div>
  );
}

