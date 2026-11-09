/**
 * 2열 직접 편집: 브릿지·개념 Box 본문 고치기, 그림 빼기, 버전 보기·되돌리기, 단원 제목 바꾸기.
 * 고칠 때마다 새 BlockRevision(user-edit / restore)이 쌓이고, 예전 버전은 지우지 않는다.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { History, Pencil, X } from 'lucide-react';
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

type Props = {
  rev: BlockRevision;
  subjectId: Id;
  kind: 'bridge' | 'concept';
  assets: Map<string, string>;
  children: ReactNode; // 평소 보기
};

export function EditableBlock({ rev, subjectId, kind, assets, children }: Props) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const [text, setText] = useState(rev.markdown);
  const [media, setMedia] = useState(rev.mediaKeys);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<BlockRevision[] | null>(null);
  const [preview, setPreview] = useState<BlockRevision | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const label = kind === 'bridge' ? '설명' : '개념';

  // 글 길이에 맞춰 입력칸 높이를 늘린다
  useEffect(() => {
    const el = area.current;
    if (mode === 'edit' && el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 4}px`; }
  }, [mode, text]);

  function startEdit() { setText(rev.markdown); setMedia(rev.mediaKeys); setMode('edit'); }

  async function save(draft: { markdown: string; mediaKeys: string[] }, source: 'user-edit' | 'restore') {
    setBusy(true);
    try {
      await port.saveRevision({ blockId: rev.blockId, draft, source, baseRevisionId: rev.id });
      await refresh(subjectId);
      setMode('view');
      setPreview(null);
      toast(source === 'restore' ? '예전 버전으로 되돌렸어요.' : `${label}을 고쳤어요.`);
    } catch {
      toast('저장하지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function openHistory() {
    setMode('history');
    try { setHistory(await port.listRevisions(rev.blockId)); } catch { toast('버전 기록을 불러오지 못했어요.', 'error'); }
  }

  const tools = (
    <span className="ed-tools" onClick={(e) => e.stopPropagation()}>
      <button onClick={startEdit} title={`${label} 고치기`} aria-label={`${label} 고치기`}><Pencil size={13} aria-hidden /></button>
      <button onClick={() => void openHistory()} title="버전 기록" aria-label={`${label} 버전 기록`}><History size={13} aria-hidden /></button>
    </span>
  );

  if (mode === 'edit') {
    const dirty = text !== rev.markdown || media.join() !== rev.mediaKeys.join();
    return (
      <div className="ed-box" onClick={(e) => e.stopPropagation()}>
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
        <textarea
          ref={area}
          className="ui-input ed-text"
          value={text}
          autoFocus
          aria-label={`${label} 마크다운`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && dirty) void save({ markdown: text, mediaKeys: media }, 'user-edit');
            if (e.key === 'Escape') setMode('view');
          }}
        />
        <div className="ed-actions">
          <span className="muted ed-hint">마크다운 · ==형광펜== · Ctrl+Enter 저장 · Esc 취소</span>
          <Button size="small" variant="ghost" onClick={() => setMode('view')}>취소</Button>
          <Button size="small" variant="primary" disabled={!dirty || busy} onClick={() => void save({ markdown: text, mediaKeys: media }, 'user-edit')}>{busy ? '저장 중…' : '저장'}</Button>
        </div>
      </div>
    );
  }

  if (mode === 'history') {
    return (
      <div className="ed-box" onClick={(e) => e.stopPropagation()}>
        <div className="ed-hist-head"><strong>{label} 버전 기록</strong><Button size="small" variant="ghost" onClick={() => { setMode('view'); setPreview(null); }}>닫기</Button></div>
        {!history ? <p className="muted">불러오는 중…</p> : (
          <ol className="ed-hist">
            {history.map((h, i) => (
              <li key={h.id}>
                <button className={preview?.id === h.id ? 'on' : ''} onClick={() => setPreview(h)}>
                  <span>{SOURCE_LABEL[h.source]}</span><em>{when(h.createdAt)}</em>{i === 0 && <b>지금</b>}
                </button>
              </li>
            ))}
          </ol>
        )}
        {preview && (
          <div className="ed-preview">
            <Markdown markdown={preview.markdown} resolveAsset={(k) => assets.get(k)} />
            {preview.id !== rev.id && (
              <Button size="small" variant="primary" disabled={busy} onClick={() => void save({ markdown: preview.markdown, mediaKeys: preview.mediaKeys }, 'restore')}>이 버전으로 되돌리기</Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="ed-wrap">
      {tools}
      {children}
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
