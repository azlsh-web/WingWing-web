/**
 * 3열 포스트잇: 단원마다 그 단원 2열 옆에 나란히 (Reading renderSide).
 * 맨 위 점선 ＋ 카드로 붙이고, 모두 펼쳐 세로로 쌓는다. 누르면 그 자리에서 고치고, 칸을 벗어나면 저장한다.
 * 비어 있게 두고 벗어나면 새 포스트잇은 사라지고, 고치던 포스트잇은 원래 글로 돌아간다.
 * 모서리 🗑는 두 번 눌러 지운다.
 * 그림: 포스트잇에서 Ctrl+V(캡처)·이미지 끌어다 놓기, 또는 모서리 🖼로 파일 고르기(폰). 글 위에 쌓이고, 그림 모서리 ×를 두 번 눌러 뺀다.
 * 포스트잇 = 내 개인 메모(user_notes): 나만 보이고 열람자도 쓸 수 있다. 예전에 콘텐츠 블록(postit)으로 붙인 것은 관리자에게만 보인다.
 */
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { comparePosition } from '../../../core';
import { useData, useNoteImageUrl, useNotes, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, ContentBlock, NoteAnchor, SubjectSnapshot, TreeNode, UserNote } from '../../../types/schema';
import { setPendingNote, usePendingNote } from './pendingNote';
import { MediaList, useAddImageToBlock, useImageDrop } from '../images';
import { Figure, Markdown, useToast } from '../../../ui';
import { useSubjectView } from './view';

/** 글 길이에 맞춰 늘어나는 입력칸. 칸을 벗어나면 onCommit */
function NoteArea({ initial, placeholder, onCommit }: { initial: string; placeholder?: string; onCommit: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const area = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const el = area.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }
  }, [text]);
  const commit = (value: string) => { if (done.current) return; done.current = true; onCommit(value); };
  return (
    <textarea ref={area} className="pi-input" autoFocus rows={3} value={text} placeholder={placeholder} aria-label="포스트잇 내용"
      onChange={(e) => setText(e.target.value)} onBlur={() => commit(text)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') commit(initial); // 고치기 취소
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) area.current?.blur();
      }} />
  );
}

/** 한 포스트잇에 붙일 수 있는 그림 수 (서버·DB와 같은 값) */
const MAX_IMAGES = 10;
const tooMany = () => new Error(`그림은 포스트잇 한 장에 ${MAX_IMAGES}장까지 붙일 수 있어요.`);

/** 포스트잇 그림들. onRemove가 있으면 그림 모서리 ×(두 번 눌러 빼기) */
function NoteImages({ subjectId, paths, onRemove }: { subjectId: string; paths: string[]; onRemove?: (path: string) => void }) {
  if (!paths.length) return null;
  return <div className="pi-media">{paths.map((p) => <NoteImage key={p} subjectId={subjectId} path={p} onRemove={onRemove} />)}</div>;
}
function NoteImage({ subjectId, path, onRemove }: { subjectId: string; path: string; onRemove?: (path: string) => void }) {
  const url = useNoteImageUrl(subjectId, path);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="pi-img" onMouseLeave={() => setConfirm(false)}>
      {url ? <Figure src={url} alt="포스트잇 그림" /> : <div className="img-loading" />}
      {onRemove && (
        <button className={`pi-del pi-img-del ${confirm ? 'confirm' : ''}`} aria-label={confirm ? '정말 그림 빼기' : '그림 빼기'} title={confirm ? '한 번 더 누르면 빠져요' : '그림 빼기'}
          onClick={(e) => { e.stopPropagation(); if (confirm) onRemove(path); else setConfirm(true); }}>
          {confirm ? '빼기?' : <X size={13} aria-hidden />}
        </button>
      )}
    </div>
  );
}

/** 새 포스트잇 칸: 적는 동안 붙인 그림은 미리 올려 두고, 칸을 벗어날 때 글과 함께 저장한다 */
function NewNote({ subjectId, anchored, placeholder, onUpload, onCommit }: {
  subjectId: string; anchored: boolean; placeholder: string; onUpload: (f: File) => Promise<string>; onCommit: (text: string, media: string[]) => void;
}) {
  const [media, setMedia] = useState<string[]>([]);
  const mediaRef = useRef<string[]>([]);
  const drop = useImageDrop(async (f) => {
    if (mediaRef.current.length >= MAX_IMAGES) throw tooMany();
    const path = await onUpload(f);
    mediaRef.current = [...mediaRef.current, path];
    setMedia(mediaRef.current);
  });
  return (
    <div className={`pi-note editing ${anchored ? 'anchored' : ''} ${drop.over ? 'drop-over' : ''}`} {...drop.handlers}>
      <NoteImages subjectId={subjectId} paths={media} />
      {/* 올린 그림은 ref로 넘겨, 칸을 벗어나는 순간까지 붙인 그림이 함께 저장되게 */}
      <NoteArea initial="" placeholder={placeholder} onCommit={(t) => onCommit(t, mediaRef.current)} />
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
    </div>
  );
}

export function Postits({ snap, unit, urls }: { snap: SubjectSnapshot; unit: TreeNode | null; urls: Map<string, string> }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const mine = useNotes(snap.subject.id);
  const { canEdit } = useSubjectView();
  // 펜툴에서 이 단원 문구로 포스트잇을 눌렀으면 빈 입력칸을 연다 (적기 전에는 저장하지 않는다)
  const pending = usePendingNote();
  const anchor = pending && unit && pending.nodeId === unit.id ? pending.anchor : null;

  if (!unit) return null;
  // 예전 콘텐츠 블록 포스트잇: 관리자만 (열람자에게 남의 메모가 보이지 않게)
  const postits = canEdit ? snap.blocks.filter((b) => b.nodeId === unit.id && b.kind === 'postit').sort(comparePosition) : [];
  const notes = mine.notes.filter((n) => n.nodeId === unit.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  async function create(text: string, at?: NoteAnchor, media: string[] = []) {
    setAdding(false);
    if (at) setPendingNote(null);
    if (!text.trim() && !media.length) return; // 그림만 붙여도 남긴다
    try { await mine.add(unit!.id, text.trim(), at, media); }
    catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
  }
  async function update(block: ContentBlock, rev: BlockRevision | undefined, text: string) {
    setEditing(null);
    if (!text.trim() || text.trim() === rev?.markdown) return; // 비우거나 그대로면 원래 글 유지
    try {
      await port.saveRevision({ blockId: block.id, draft: { markdown: text.trim(), mediaKeys: rev?.mediaKeys ?? [] }, source: 'user-edit', baseRevisionId: block.currentRevisionId });
      await refresh(snap.subject.id);
    } catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
  }
  async function remove(blockId: string) {
    try { await port.deleteBlock(blockId); await refresh(snap.subject.id); }
    catch { toast('지우지 못했어요.', 'error'); }
  }

  async function updateNote(note: UserNote, text: string) {
    setEditing(null);
    if (!text.trim() || text.trim() === note.markdown) return;
    try { await mine.update(note.id, { markdown: text.trim() }); }
    catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
  }
  async function removeNote(id: string) {
    try { await mine.remove(id); }
    catch { toast('지우지 못했어요.', 'error'); }
  }

  return (
    <div className="pi">
      {anchor
        // 문구가 바뀌면 새 입력칸으로 (key)
        ? <NewNote key={`${anchor.blockId}:${anchor.occurrence}:${anchor.quote}`} subjectId={snap.subject.id} anchored placeholder="이 문구에 붙일 메모를 적어요 (그림은 Ctrl+V)"
            onUpload={mine.uploadImage} onCommit={(t, m) => void create(t, anchor, m)} />
        : adding
        ? <NewNote subjectId={snap.subject.id} anchored={false} placeholder="내 말로 정리하거나, 설명이 마음에 안 들면 여기에 고쳐 적어요 (그림은 Ctrl+V)"
            onUpload={mine.uploadImage} onCommit={(t, m) => void create(t, undefined, m)} />
        : <button className="pi-new" onClick={() => setAdding(true)} aria-label={`${unit.label}에 포스트잇 붙이기`} title="포스트잇 붙이기"><Plus size={18} aria-hidden /></button>}
      {notes.map((n) => (
        <MyNote key={n.id} note={n} urls={urls} editing={editing === n.id} onUpload={mine.uploadImage} onMedia={(m) => mine.update(n.id, { mediaPaths: m })}
          onEdit={() => setEditing(n.id)} onCommit={(t) => void updateNote(n, t)} onRemove={() => void removeNote(n.id)} />
      ))}
      {postits.map((b) => (
        <PostitNote key={b.id} block={b} rev={snap.revisions[b.id]} snap={snap} urls={urls} editing={editing === b.id}
          onEdit={() => setEditing(b.id)} onCommit={(t) => void update(b, snap.revisions[b.id], t)} onRemove={() => void remove(b.id)} />
      ))}
    </div>
  );
}

/** 내 포스트잇 한 장 (개인 메모): 누르면 고치기, 모서리 🖼(그림 고르기)·🗑(두 번 눌러 지우기), Ctrl+V·끌어놓기로 그림 */
function MyNote({ note, urls, editing, onEdit, onCommit, onRemove, onUpload, onMedia }: {
  note: UserNote; urls: Map<string, string>; editing: boolean; onEdit: () => void; onCommit: (text: string) => void; onRemove: () => void;
  onUpload: (f: File) => Promise<string>; onMedia: (paths: string[]) => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const media = note.mediaPaths ?? [];
  const drop = useImageDrop(async (f) => {
    if (media.length >= MAX_IMAGES) throw tooMany();
    await onMedia([...media, await onUpload(f)]);
  });
  const removeImage = (path: string) => void onMedia(media.filter((p) => p !== path)).catch(() => toast('그림을 빼지 못했어요.', 'error'));
  return (
    <div className={`pi-note ${editing ? 'editing' : ''} ${note.quote ? 'anchored' : ''} ${drop.over ? 'drop-over' : ''}`} tabIndex={editing ? -1 : 0} aria-label="포스트잇" data-note={note.id}
      onAnimationEnd={(e) => e.currentTarget.classList.remove('flash')}
      onClick={() => { if (!editing) onEdit(); }} onKeyDown={(e) => { if (!editing && e.key === 'Enter' && e.target === e.currentTarget) onEdit(); }} onMouseLeave={() => setConfirm(false)}
      {...drop.handlers}>
      <NoteImages subjectId={note.subjectId} paths={media} onRemove={editing ? undefined : removeImage} />
      {editing ? <NoteArea initial={note.markdown} onCommit={onCommit} /> : <Markdown markdown={note.markdown} resolveAsset={(k) => urls.get(k)} />}
      {drop.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
      {!editing && (
        <div className="pi-tools">
          <input ref={file} type="file" accept="image/*" hidden onClick={(e) => e.stopPropagation()} onChange={(e) => { drop.pick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <button className="pi-del" aria-label="그림 붙이기" title="그림 붙이기 (Ctrl+V로도 돼요)"
            onClick={(e) => { e.stopPropagation(); file.current?.click(); }}>
            <ImagePlus size={13} aria-hidden />
          </button>
          <button className={`pi-del ${confirm ? 'confirm' : ''}`} aria-label={confirm ? '정말 지우기' : '포스트잇 지우기'} title={confirm ? '한 번 더 누르면 지워요' : '지우기'}
            onClick={(e) => { e.stopPropagation(); if (confirm) onRemove(); else setConfirm(true); }}>
            {confirm ? '지우기?' : <Trash2 size={13} aria-hidden />}
          </button>
        </div>
      )}
    </div>
  );
}

/** 포스트잇 한 장: 누르면 고치기, 모서리 🗑(두 번 눌러 지우기), 누른 채 Ctrl+V로 그림 */
function PostitNote({ block, rev, snap, urls, editing, onEdit, onCommit, onRemove }: {
  block: ContentBlock; rev?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; editing: boolean;
  onEdit: () => void; onCommit: (text: string) => void; onRemove: () => void;
}) {
  const add = useAddImageToBlock(snap.subject.id, rev);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={`pi-note ${editing ? 'editing' : ''} ${add.over ? 'drop-over' : ''}`} tabIndex={editing ? -1 : 0} aria-label="포스트잇" data-block={block.id}
      onClick={() => { if (!editing) onEdit(); }} onKeyDown={(e) => { if (!editing && e.key === 'Enter') onEdit(); }}
      onMouseLeave={() => setConfirm(false)} {...add.handlers}>
      <MediaList keys={rev?.mediaKeys ?? []} assets={snap.assets} urls={urls} />
      {editing ? <NoteArea initial={rev?.markdown ?? ''} onCommit={onCommit} /> : <Markdown markdown={rev?.markdown ?? ''} resolveAsset={(k) => urls.get(k)} />}
      {add.busy && <p className="pi-busy" role="status">그림 올리는 중…</p>}
      {!editing && (
        <button className={`pi-del ${confirm ? 'confirm' : ''}`} aria-label={confirm ? '정말 지우기' : '포스트잇 지우기'} title={confirm ? '한 번 더 누르면 지워요' : '지우기'}
          onClick={(e) => { e.stopPropagation(); if (confirm) onRemove(); else setConfirm(true); }}>
          {confirm ? '지우기?' : <Trash2 size={13} aria-hidden />}
        </button>
      )}
    </div>
  );
}
