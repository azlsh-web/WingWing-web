/**
 * 3열 포스트잇: 단원마다 그 단원 2열 옆에 나란히 (Reading renderSide).
 * 모든 포스트잇은 같은 모양: 맨 위 단원 이름 → (펜툴로 붙였으면) 고른 문구 콜아웃 → 글과 그림을 입력한 순서대로.
 * 맨 위 점선 ＋ 카드로 붙이고, 모두 펼쳐 세로로 쌓는다. 누르면 그 자리에서 고치고, 칸을 벗어나면 저장한다.
 * 비어 있게 두고 벗어나면 새 포스트잇은 사라지고, 고치던 포스트잇은 원래 글로 돌아간다. 모서리 🗑는 두 번 눌러 지운다.
 * 그림: Ctrl+V(캡처)·이미지 끌어다 놓기·모서리 🖼(폰). 쓰는 중이면 커서 자리에 [그림 N]으로 들어가고, 그 글자를 지우면 그림이 빠진다.
 * 문구 콜아웃을 누르면 본문 그 문구로 가서 밑줄이 깜빡인다.
 * 포스트잇 = 내 개인 메모(user_notes): 나만 보이고 열람자도 쓸 수 있다. 예전에 콘텐츠 블록(postit)으로 붙인 것은 관리자에게만 보인다.
 */
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { acceptOf, comparePosition } from '../../../core';
import { useData, useNoteImageUrls, useNotes, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, ContentBlock, NoteAnchor, SubjectSnapshot, TreeNode, UserNote } from '../../../types/schema';
import { setPendingNote, usePendingNote } from './pendingNote';
import { jumpToAnchor } from './anchorJump';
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
      <textarea ref={area} className="pi-input" autoFocus rows={3} value={text} placeholder={placeholder} aria-label="포스트잇 내용"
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

/** 포스트잇 머리: 단원 이름, 펜툴로 붙였으면 고른 문구 콜아웃(누르면 본문 그 문구로) */
function NoteHead({ unit, quote, noteId }: { unit: string; quote?: string; noteId?: string }) {
  return (
    <div className="pi-head">
      <p className="pi-unit" title={unit}>{unit}</p>
      {quote && (noteId
        ? <button className="pi-quote" title="본문에서 이 문구 보기" onClick={(e) => { e.stopPropagation(); jumpToAnchor(noteId); }}>{quote}</button>
        : <p className="pi-quote">{quote}</p>)}
    </div>
  );
}

/** 저장된 본문 보기: 순서 정보 없는 예전 그림은 글 위에, 나머지는 본문 순서대로 */
function NoteView({ markdown, loose, resolve }: { markdown: string; loose: string[]; resolve: Resolve }) {
  return <Markdown markdown={withLooseFirst(markdown, loose)} resolveAsset={resolve} />;
}

/** 모서리 🖼(그림 고르기, 폰)·🗑(두 번 눌러 지우기) */
function NoteTools({ onPick, onRemove, canPick }: { onPick: (f: File | null) => void; onRemove: () => void; canPick: boolean }) {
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
    </div>
  );
}

/** 새 포스트잇 칸: 적는 동안 붙인 그림은 미리 올려 두고, 칸을 벗어날 때 글과 함께 저장한다 */
function NewNote({ subjectId, unit, quote, placeholder, onUpload, onCommit }: {
  subjectId: string; unit: string; quote?: string; placeholder: string;
  onUpload: (f: File) => Promise<string>; onCommit: (markdown: string, media: string[]) => void;
}) {
  const [paths, setPaths] = useState<string[]>([]);
  const urls = useNoteImageUrls(subjectId, paths);
  const upload = async (f: File) => { const p = await onUpload(f); setPaths((x) => [...x, p]); return p; };
  return (
    <div className={`pi-note editing ${quote ? 'anchored' : ''}`}>
      <NoteHead unit={unit} quote={quote} />
      <BodyEditor initial="" placeholder={placeholder} resolve={(k) => urls.get(k)} onUpload={upload}
        onCommit={(r) => onCommit(r?.markdown ?? '', r?.used ?? [])} />
    </div>
  );
}

export function Postits({ snap, unit, urls }: { snap: SubjectSnapshot; unit: TreeNode | null; urls: Map<string, string> }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const mine = useNotes(snap.subject.id);
  const toast = useToast();
  const { canEdit } = useSubjectView();
  // 펜툴에서 이 단원 문구로 포스트잇을 눌렀으면 빈 입력칸을 연다 (적기 전에는 저장하지 않는다)
  const pending = usePendingNote();
  const anchor = pending && unit && pending.nodeId === unit.id ? pending.anchor : null;

  if (!unit) return null;
  // 예전 콘텐츠 블록 포스트잇: 관리자만 (열람자에게 남의 메모가 보이지 않게)
  const postits = canEdit ? snap.blocks.filter((b) => b.nodeId === unit.id && b.kind === 'postit').sort(comparePosition) : [];
  const notes = mine.notes.filter((n) => n.nodeId === unit.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  async function create(markdown: string, at: NoteAnchor | undefined, media: string[]) {
    setAdding(false);
    if (at) setPendingNote(null);
    if (!markdown.trim() && !media.length) return; // 그림만 붙여도 남긴다
    try { await mine.add(unit!.id, markdown.trim(), at, media); }
    catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
  }

  return (
    <div className="pi">
      {anchor
        // 문구가 바뀌면 새 입력칸으로 (key)
        ? <NewNote key={`${anchor.blockId}:${anchor.occurrence}:${anchor.quote}`} subjectId={snap.subject.id} unit={unit.label} quote={anchor.quote}
            placeholder="이 문구에 붙일 메모를 적어요 (그림은 Ctrl+V)" onUpload={mine.uploadImage} onCommit={(t, m) => void create(t, anchor, m)} />
        : adding
        ? <NewNote subjectId={snap.subject.id} unit={unit.label} placeholder="내 말로 정리하거나, 설명이 마음에 안 들면 여기에 고쳐 적어요 (그림은 Ctrl+V)"
            onUpload={mine.uploadImage} onCommit={(t, m) => void create(t, undefined, m)} />
        : <button className="pi-new" onClick={() => setAdding(true)} aria-label={`${unit.label}에 포스트잇 붙이기`} title="포스트잇 붙이기"><Plus size={18} aria-hidden /></button>}
      {notes.map((n) => (
        <MyNote key={n.id} note={n} unit={unit.label} editing={editing === n.id} onEdit={() => setEditing(n.id)} onDone={() => setEditing(null)}
          onUpload={mine.uploadImage} onSave={(patch) => mine.update(n.id, patch)} onRemove={() => mine.remove(n.id)} />
      ))}
      {postits.map((b) => (
        <PostitNote key={b.id} block={b} rev={snap.revisions[b.id]} snap={snap} unit={unit.label} urls={urls} editing={editing === b.id}
          onEdit={() => setEditing(b.id)} onDone={() => setEditing(null)} />
      ))}
    </div>
  );
}

/** 내 포스트잇 한 장 (개인 메모) */
function MyNote({ note, unit, editing, onEdit, onDone, onUpload, onSave, onRemove }: {
  note: UserNote; unit: string; editing: boolean; onEdit: () => void; onDone: () => void;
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
    <div className={`pi-note ${editing ? 'editing' : ''} ${note.quote ? 'anchored' : ''} ${drop.over ? 'drop-over' : ''}`} tabIndex={editing ? -1 : 0} aria-label="포스트잇" data-note={note.id}
      onAnimationEnd={(e) => e.currentTarget.classList.remove('flash')}
      onClick={() => { if (!editing) onEdit(); }} onKeyDown={(e) => { if (!editing && e.key === 'Enter' && e.target === e.currentTarget) onEdit(); }}
      {...(editing ? {} : drop.handlers)}>
      <NoteHead unit={unit} quote={note.quote} noteId={note.id} />
      {editing
        ? <BodyEditor initial={withLooseFirst(note.markdown, loose)} resolve={resolve} onCommit={commit}
            onUpload={async (f) => { const p = await onUpload(f); setExtra((x) => [...x, p]); return p; }} />
        : <NoteView markdown={note.markdown} loose={loose} resolve={resolve} />}
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
      {!editing && <NoteTools canPick onPick={drop.pick} onRemove={() => void onRemove().catch(() => toast('지우지 못했어요.', 'error'))} />}
    </div>
  );
}

/** 예전 관리자 포스트잇 (콘텐츠 블록): 모양은 같고, 그림은 과목 그림(assets)으로 올린다 */
function PostitNote({ block, rev, snap, unit, urls, editing, onEdit, onDone }: {
  block: ContentBlock; rev?: BlockRevision; snap: SubjectSnapshot; unit: string; urls: Map<string, string>; editing: boolean;
  onEdit: () => void; onDone: () => void;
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
      <NoteHead unit={unit} />
      {editing
        ? <BodyEditor initial={withLooseFirst(markdown, loose)} resolve={resolve} onUpload={upload} onCommit={commit} />
        : <NoteView markdown={markdown} loose={loose} resolve={resolve} />}
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
      {!editing && <NoteTools canPick={!!rev} onPick={drop.pick} onRemove={() => void remove()} />}
    </div>
  );
}

