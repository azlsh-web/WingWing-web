/**
 * 2열 직접 편집 — 브릿지·개념 Box를 블록마다 고치고 버전 기록을 본다 (둘을 함께 넘기면 한 화면에서).
 * 고칠 때마다 바뀐 블록에만 새 BlockRevision(user-edit / restore)이 쌓이고, 예전 버전은 지우지 않는다.
 */
import { useEffect, useRef, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { BlockRevision, Id, RevisionSource, TreeNode } from '../../types/schema';
import { Button, Markdown, useToast } from '../../ui';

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
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave();
          if (e.key === 'Escape') onCancel();
        }} />
    </label>
  );
}

/** ✏️ 단원 고치기: 설명(브릿지)과 개념을 한 화면에서 */
export function UnitEdit({ node, bridge, concept, subjectId, assets, onDone }: UnitProps) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [bridgeText, setBridgeText] = useState(bridge?.markdown ?? '');
  const [conceptText, setConceptText] = useState(concept?.markdown ?? '');
  const [media, setMedia] = useState(concept?.mediaKeys ?? []);
  const [busy, setBusy] = useState(false);

  const bridgeDirty = !!bridge && bridgeText !== bridge.markdown;
  const conceptDirty = !!concept && (conceptText !== concept.markdown || media.join() !== concept.mediaKeys.join());
  const dirty = bridgeDirty || conceptDirty;

  async function save() {
    if (!dirty || busy) return;
    setBusy(true);
    try {
      if (bridge && bridgeDirty) await port.saveRevision({ blockId: bridge.blockId, draft: { markdown: bridgeText, mediaKeys: bridge.mediaKeys }, source: 'user-edit', baseRevisionId: bridge.id });
      if (concept && conceptDirty) await port.saveRevision({ blockId: concept.blockId, draft: { markdown: conceptText, mediaKeys: media }, source: 'user-edit', baseRevisionId: concept.id });
      await refresh(subjectId);
      toast(bridgeDirty && conceptDirty ? '설명과 개념을 고쳤어요.' : bridgeDirty ? '설명을 고쳤어요.' : '개념을 고쳤어요.');
      onDone();
    } catch {
      toast('저장하지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ed-box" onClick={(e) => e.stopPropagation()}>
      <div className="ed-hist-head"><strong>✏️ {node.label} · {bridge && concept ? '설명·개념' : bridge ? '설명' : '개념'} 고치기</strong></div>
      {bridge && <GrowArea label="설명" value={bridgeText} onChange={setBridgeText} onSave={() => void save()} onCancel={onDone} autoFocus />}
      {concept && (
        <>
          {media.length > 0 && (
            <div className="ed-media">
              {media.map((k) => (
                <figure key={k}>
                  {assets.get(k) ? <img src={assets.get(k)} alt="" /> : <span className="muted">{k}</span>}
                  <button onClick={() => setMedia(media.filter((m) => m !== k))} title="이 그림 빼기" aria-label="이 그림 빼기"><X size={13} aria-hidden /></button>
                </figure>
              ))}
            </div>
          )}
          <GrowArea label="개념" value={conceptText} onChange={setConceptText} onSave={() => void save()} onCancel={onDone} autoFocus={!bridge} />
        </>
      )}
      <div className="ed-actions">
        <span className="muted ed-hint">마크다운 · ==형광펜== · $수식$ · Ctrl+Enter 저장 · Esc 취소</span>
        <Button size="small" variant="ghost" onClick={onDone}>취소</Button>
        <Button size="small" variant="primary" disabled={!dirty || busy} onClick={() => void save()}>{busy ? '저장 중…' : '저장'}</Button>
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
      {!list ? <p className="muted">불러오는 중…</p> : (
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

/** 단원 제목: 연필을 누르면 그 자리에서 바꾼다 */
export function UnitTitle({ node, subjectId }: { node: TreeNode; subjectId: Id }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(node.label);

  async function save() {
    const label = value.trim();
    setEditing(false);
    if (!label || label === node.label) { setValue(node.label); return; }
    try { await port.renameNode(node.id, label); await refresh(subjectId); }
    catch { toast('제목을 바꾸지 못했어요.', 'error'); setValue(node.label); }
  }

  if (editing) {
    return (
      <input className="ed-title" autoFocus value={value} aria-label="단원 제목" onClick={(e) => e.stopPropagation()}
        onChange={(e) => setValue(e.target.value)} onBlur={() => void save()}
        onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') { setValue(node.label); setEditing(false); } }} />
    );
  }
  return (
    <h2 className="ed-h2">
      {node.label}
      <button className="ed-title-btn" onClick={(e) => { e.stopPropagation(); setValue(node.label); setEditing(true); }} title="제목 바꾸기" aria-label="단원 제목 바꾸기"><Pencil size={12} aria-hidden /></button>
    </h2>
  );
}
