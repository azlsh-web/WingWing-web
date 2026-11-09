/** 3열 포스트잇 스택: 2열 개념 Box와 1:1(단원). 기본은 한 장씩 넘겨보기, ⊞로 모두 펼치기. */
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { comparePosition } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { SubjectSnapshot, TreeNode } from '../../types/schema';
import { Button, Markdown, useToast } from '../../ui';

export function Postits({ snap, unit, assets }: { snap: SubjectSnapshot; unit: TreeNode | null; assets: Map<string, string> }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [index, setIndex] = useState(0);
  const [spread, setSpread] = useState(false);
  const [draft, setDraft] = useState<{ blockId: string | null; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!unit) return <p className="muted pi-empty">2열에서 개념 Box를 고르면 그 단원의 포스트잇이 여기에 보여요.</p>;
  const postits = snap.blocks.filter((b) => b.nodeId === unit.id && b.kind === 'postit').sort(comparePosition);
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

      {shown.map((b) => {
        const rev = snap.revisions[b.id];
        if (draft?.blockId === b.id) return null;
        return (
          <div key={b.id} className="pi-note">
            <Markdown markdown={rev?.markdown ?? ''} resolveAsset={(k) => assets.get(k)} />
            <div className="pi-tools">
              <button onClick={() => setDraft({ blockId: b.id, text: rev?.markdown ?? '' })}>고치기</button>
              <button onClick={() => void remove(b.id)} disabled={busy}>지우기</button>
            </div>
          </div>
        );
      })}

      {draft ? (
        <div className="pi-note editing">
          <textarea className="ui-input" autoFocus rows={5} value={draft.text} placeholder="내 말로 정리하거나, 설명이 마음에 안 들면 여기에 고쳐 적어요" onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save(); if (e.key === 'Escape') setDraft(null); }} />
          <div className="pi-tools">
            <Button size="small" variant="primary" disabled={busy || !draft.text.trim()} onClick={() => void save()}>붙이기</Button>
            <Button size="small" variant="ghost" onClick={() => setDraft(null)}>취소</Button>
          </div>
        </div>
      ) : (
        <button className="pi-add" onClick={() => setDraft({ blockId: null, text: '' })}><Plus size={14} aria-hidden />포스트잇 붙이기</button>
      )}
    </div>
  );
}
