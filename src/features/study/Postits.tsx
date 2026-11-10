/** 3열 포스트잇 스택: 2열 단원과 1:1. 기본은 한 장씩 넘겨보기, ⊞로 모두 펼치기. 붙이기는 2열 단원 오른쪽 [🟨]·펜툴·위 [+ 붙이기] */
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { comparePosition } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { BlockRevision, ContentBlock, SubjectSnapshot, TreeNode } from '../../types/schema';
import { MediaList, useAddImageToBlock } from './images';
import { Button, Markdown, useToast } from '../../ui';

/** 평소에는 비어 있고, 그 단원에 포스트잇이 있거나 새로 쓰는 중일 때만 보인다 */
export function Postits({ snap, unit, urls, startDraft = false, onDraftEnd }: {
  snap: SubjectSnapshot; unit: TreeNode | null; urls: Map<string, string>; startDraft?: boolean; onDraftEnd?: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [index, setIndex] = useState(0);
  const [spread, setSpread] = useState(false);
  const [draft, setDraftState] = useState<{ blockId: string | null; text: string } | null>(startDraft ? { blockId: null, text: '' } : null);
  const setDraft = (d: { blockId: string | null; text: string } | null) => { setDraftState(d); if (!d) onDraftEnd?.(); };
  const [busy, setBusy] = useState(false);

  const title = <span className="col3-title">🟨 포스트잇</span>;
  const postits = unit ? snap.blocks.filter((b) => b.nodeId === unit.id && b.kind === 'postit').sort(comparePosition) : [];
  if (!unit || (!postits.length && !draft)) return null;
  const at = Math.min(index, Math.max(0, postits.length - 1));
  const shown = spread ? postits : postits.slice(at, at + 1);

  async function save() {
    if (!draft || !draft.text.trim() || busy) return;
    setBusy(true);
    try {
      const body = { markdown: draft.text.trim(), mediaKeys: [] };
      if (draft.blockId) {
        const block = postits.find((b) => b.id === draft.blockId)!;
        await port.saveRevision({ blockId: block.id, draft: body, source: 'user-edit', baseRevisionId: block.currentRevisionId });
      } else {
        await port.createPostit(unit!.id, body);
        setIndex(postits.length);
      }
      await refresh(snap.subject.id);
      setDraft(null);
    } catch { toast('포스트잇을 저장하지 못했어요.', 'error'); }
    finally { setBusy(false); }
  }

  async function remove(blockId: string) {
    setBusy(true);
    try { await port.deleteBlock(blockId); await refresh(snap.subject.id); setIndex(Math.max(0, at - 1)); }
    catch { toast('지우지 못했어요.', 'error'); }
    finally { setBusy(false); }
  }

  return (
    <div className="pi">
      <div className="col3-top">
        {title}
        {!draft && <button className="pi-add" onClick={() => setDraft({ blockId: null, text: '' })}><Plus size={14} aria-hidden />붙이기</button>}
      </div>
      <header className="pi-head">
        <span className="pi-unit" title={unit.label}>{unit.label}</span>
        {postits.length > 1 && !spread && (
          <span className="pi-pager">
            <button aria-label="이전 포스트잇" disabled={at === 0} onClick={() => setIndex(at - 1)}><ChevronLeft size={14} /></button>
            <span>{at + 1}/{postits.length}</span>
            <button aria-label="다음 포스트잇" disabled={at >= postits.length - 1} onClick={() => setIndex(at + 1)}><ChevronRight size={14} /></button>
          </span>
        )}
        {postits.length > 1 && <Button size="small" variant="ghost" aria-pressed={spread} onClick={() => setSpread((v) => !v)}>{spread ? '⊟ 한 장씩' : '⊞ 모두 펼치기'}</Button>}
      </header>

      {shown.map((b) => draft?.blockId === b.id ? null : (
        <PostitNote key={b.id} block={b} rev={snap.revisions[b.id]} snap={snap} urls={urls} busy={busy}
          onEdit={() => setDraft({ blockId: b.id, text: snap.revisions[b.id]?.markdown ?? '' })} onRemove={() => void remove(b.id)} />
      ))}

      {draft ? (
        <div className="pi-note editing">
          <textarea className="ui-input" autoFocus rows={5} value={draft.text} placeholder="내 말로 정리하거나, 설명이 마음에 안 들면 여기에 고쳐 적어요" onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save(); if (e.key === 'Escape') setDraft(null); }} />
          <div className="pi-tools">
            <Button size="small" variant="primary" disabled={busy || !draft.text.trim()} onClick={() => void save()}>붙이기</Button>
            <Button size="small" variant="ghost" onClick={() => setDraft(null)}>취소</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** 포스트잇 한 장: 글 + 그림. 누르고 캡처를 Ctrl+V 하거나 끌어다 놓으면 그림이 붙는다 */
function PostitNote({ block, rev, snap, urls, busy, onEdit, onRemove }: {
  block: ContentBlock; rev?: BlockRevision; snap: SubjectSnapshot; urls: Map<string, string>; busy: boolean; onEdit: () => void; onRemove: () => void;
}) {
  const add = useAddImageToBlock(snap.subject.id, rev);
  return (
    <div className={`pi-note ${add.over ? 'drop-over' : ''}`} tabIndex={0} aria-label="포스트잇" data-block={block.id} {...add.handlers}>
      <MediaList keys={rev?.mediaKeys ?? []} assets={snap.assets} urls={urls} />
      <Markdown markdown={rev?.markdown ?? ''} resolveAsset={(k) => urls.get(k)} />
      <div className="pi-tools">
        <button onClick={onEdit}>고치기</button>
        <button onClick={onRemove} disabled={busy}>지우기</button>
        <span className="pi-paste">{add.busy ? '올리는 중…' : '🖼️ Ctrl+V로 그림'}</span>
      </div>
    </div>
  );
}
