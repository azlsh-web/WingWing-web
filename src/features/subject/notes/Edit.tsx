/**
 * 2열 직접 편집 — 브릿지·개념 Box를 블록마다 고치고 버전 기록을 본다 (둘을 함께 넘기면 한 화면에서).
 * 고칠 때마다 바뀐 블록에만 새 BlockRevision(user-edit / restore)이 쌓이고, 예전 버전은 지우지 않는다.
 */
import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, Id, RevisionSource, TreeNode } from '../../../types/schema';
import { Button, Loading, Markdown, SkelRows, useToast } from '../../../ui';
import { submitOnShortcut } from '../submitShortcut';
import { useSubjectView } from './view';

const SOURCE_LABEL: Record<RevisionSource, string> = { skeleton: '뼈대', lecture: '수업 반영', 'user-edit': '직접 수정', restore: '되돌림' };
/** 저장 시각(UTC ISO)을 내 시간대로 "11/09 23:08" */
const when = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return Number.isNaN(d.getTime()) ? iso : `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

type UnitProps = {
  node: TreeNode;
  bridge?: BlockRevision;
  concept?: BlockRevision;
  subjectId: Id;
  assets: Map<string, string>;
  onDone: () => void;
  /** 개념과 함께 단원 제목도 고칠지 (v2 항목은 첫 항목에서만) */
  withTitle?: boolean;
};

/** 글 길이에 맞춰 늘어나는 입력칸 */
function GrowArea({ label, value, onChange, onSave, onCancel, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; onSave: () => void; onCancel: () => void; autoFocus?: boolean;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = area.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 4}px`; }
  }, [value]);
  return (
    <label className="ed-field">
      <span className="ed-label">{label}</span>
      <textarea ref={area} className="ui-input ed-text" value={value} autoFocus={autoFocus} aria-label={`${label} 마크다운`}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          submitOnShortcut(e, onSave);
          if (e.key === 'Escape') onCancel();
        }} />
    </label>
  );
}

/** ✏️ 단원 고치기: 설명(브릿지)과 개념을 한 화면에서 */
export function UnitEdit({ node, bridge, concept, subjectId, assets, onDone, withTitle = true }: UnitProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [bridgeText, setBridgeText] = useState(bridge?.markdown ?? '');
  const [title, setTitle] = useState(node.label);
  const [conceptText, setConceptText] = useState(concept?.markdown ?? '');
  const [media, setMedia] = useState(concept?.mediaKeys ?? []);
  const [busy, setBusy] = useState(false);
  // 남의 과목: 내 화면 글로만 저장 (그림 · 버전 기록은 공식 글만)
  const { mine } = useSubjectView();
  const mineTargets = mine ? [bridge?.blockId, concept?.blockId, withTitle ? node.id : undefined].filter((id): id is Id => !!id && mine.edited.has(id)) : [];

  const bridgeDirty = !!bridge && bridgeText !== bridge.markdown;
  const conceptDirty = !!concept && (conceptText !== concept.markdown || media.join() !== concept.mediaKeys.join());
  const titleDirty = !!concept && withTitle && title.trim() !== '' && title.trim() !== node.label;
  const dirty = bridgeDirty || conceptDirty || titleDirty;

  async function save() {
    if (!dirty || busy) return;
    setBusy(true);
    if (mine) {
      try {
        if (bridge && bridgeDirty) await mine.save({ blockId: bridge.blockId }, bridgeText);
        if (titleDirty) await mine.save({ nodeId: node.id }, title.trim());
        if (concept && conceptDirty) await mine.save({ blockId: concept.blockId }, conceptText);
        toast('내 화면에만 고쳤어요.');
        onDone();
      } catch { toast('저장하지 못했어요. 다시 시도해 주세요.', 'error'); }
      finally { setBusy(false); }
      return;
    }
    try {
      if (bridge && bridgeDirty) await port.saveRevision({ blockId: bridge.blockId, draft: { markdown: bridgeText, mediaKeys: bridge.mediaKeys }, source: 'user-edit', baseRevisionId: bridge.id });
      if (titleDirty) await port.renameNode(node.id, title.trim());
      if (concept && conceptDirty) await port.saveRevision({ blockId: concept.blockId, draft: { markdown: conceptText, mediaKeys: media }, source: 'user-edit', baseRevisionId: concept.id });
      await refresh(subjectId);
      toast(bridgeDirty && (conceptDirty || titleDirty) ? '설명과 개념을 고쳤어요.' : bridgeDirty ? '설명을 고쳤어요.' : '개념을 고쳤어요.');
      onDone();
    } catch {
      toast('저장하지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function revert() {
    if (!mine || busy) return;
    setBusy(true);
    try {
      for (const id of mineTargets) await mine.revert(id === node.id ? { nodeId: id } : { blockId: id });
      toast('원래 글로 돌렸어요.');
      onDone();
    } catch { toast('되돌리지 못했어요. 다시 시도해 주세요.', 'error'); }
    finally { setBusy(false); }
  }

  return (
    <div className="ed-box" onClick={(e) => e.stopPropagation()}>
      <div className="ed-hist-head"><strong>✏️ {node.label} · {bridge && concept ? '설명·개념' : bridge ? '설명' : '개념'} 고치기</strong></div>
      {bridge && <GrowArea label="설명" value={bridgeText} onChange={setBridgeText} onSave={() => void save()} onCancel={onDone} autoFocus />}
      {concept && (
        <>
          {withTitle && <label className="ed-field">
            <span className="ed-label">제목</span>
            <input className="ui-input ed-title" value={title} aria-label="단원 제목" onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') onDone(); }} />
          </label>}
          {media.length > 0 && (
            <div className="ed-media">
              {media.map((k) => (
                <figure key={k}>
                  {assets.get(k) ? <img src={assets.get(k)} alt="" /> : <span className="muted">{k}</span>}
                  {!mine && <button onClick={() => setMedia(media.filter((m) => m !== k))} title="이 그림 빼기" aria-label="이 그림 빼기"><X size={13} aria-hidden /></button>}
                </figure>
              ))}
            </div>
          )}
          <GrowArea label="개념" value={conceptText} onChange={setConceptText} onSave={() => void save()} onCancel={onDone} autoFocus={!bridge} />
        </>
      )}
      <div className="ed-actions">
        {/* 안내 줄은 두지 않는다 — '내 화면에만'은 ✏️ 설명 · 저장 알림 · 점이 이미 알리고, 단축키는 버튼에 올리면 보인다 (사용자 2026-11-30: 자질구레한 설명이 길다) */}
        {mineTargets.length > 0 && <Button size="small" variant="ghost" className="ed-revert" disabled={busy} onClick={() => void revert()} title="내가 고친 글을 지우고 원래 글로"><RotateCcw size={14} aria-hidden /> 원래대로</Button>}
        <Button size="small" variant="ghost" onClick={onDone} title="Esc">취소</Button>
        <Button size="small" variant="primary" disabled={!dirty || busy} onClick={() => void save()} title="Ctrl+Enter">{busy ? '저장 중…' : '저장'}</Button>
      </div>
    </div>
  );
}

type Entry = BlockRevision & { part: '설명' | '개념'; current: boolean };

/** 🕘 단원 버전 기록: 설명·개념 두 블록의 기록을 최신순 한 줄로 */
export function UnitHistory({ node, bridge, concept, subjectId, assets, onDone }: UnitProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [list, setList] = useState<Entry[] | null>(null);
  const [preview, setPreview] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async (rev: BlockRevision | undefined, part: Entry['part']) =>
      rev ? (await port.listRevisions(rev.blockId)).map((r) => ({ ...r, part, current: r.id === rev.id })) : [];
    Promise.all([load(bridge, '설명'), load(concept, '개념')])
      .then(([a, b]) => { if (alive) setList([...a, ...b].sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt))); })
      .catch(() => toast('버전 기록을 불러오지 못했어요.', 'error'));
    return () => { alive = false; };
  }, [port, bridge, concept, toast]);

  async function restore(e: Entry) {
    const now = e.part === '설명' ? bridge : concept;
    if (!now) return;
    setBusy(true);
    try {
      await port.saveRevision({ blockId: e.blockId, draft: { markdown: e.markdown, mediaKeys: e.mediaKeys }, source: 'restore', baseRevisionId: now.id });
      await refresh(subjectId);
      toast(`${e.part}을 예전 버전으로 되돌렸어요.`);
      onDone();
    } catch {
      toast('되돌리지 못했어요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ed-box" onClick={(e) => e.stopPropagation()}>
      <div className="ed-hist-head"><strong>🕘 {node.label} · {bridge && concept ? '설명·개념' : bridge ? '설명' : '개념'} 버전 기록</strong><Button size="small" variant="ghost" onClick={onDone}>닫기</Button></div>
      {!list ? <Loading what="버전 기록"><SkelRows n={4} /></Loading> : (
        <ol className="ed-hist">
          {list.map((h) => (
            <li key={h.id}>
              <button className={preview?.id === h.id ? 'on' : ''} onClick={() => setPreview(h)}>
                <span className="ed-part">{h.part}</span><span>{SOURCE_LABEL[h.source]}</span><em>{when(h.createdAt)}</em>{h.current && <b>지금</b>}
              </button>
            </li>
          ))}
        </ol>
      )}
      {preview && (
        <div className="ed-preview">
          <Markdown markdown={preview.markdown} resolveAsset={(k) => assets.get(k)} />
          {!preview.current && (
            <Button size="small" variant="primary" disabled={busy} onClick={() => void restore(preview)}>이 버전으로 되돌리기</Button>
          )}
        </div>
      )}
    </div>
  );
}

/** 단원 제목 (고치기는 개념 Box ✏️에서 본문과 함께) */
export { UnitTitle } from './UnitTitle';
