/**
 * 2열 직접 편집 — 브릿지·개념 Box를 블록마다 고치고 내 버전 기록을 본다 (둘을 함께 넘기면 한 화면에서).
 * 누구 과목이든 글·제목은 내 화면에만 고치고(TextEdit), 저장할 때마다 내 버전이 쌓인다. 그림 빼기만 과목(공식)을 고친다(주인만).
 */
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, Id, TextEditTarget, TreeNode } from '../../../types/schema';
import { Button, EditorHelp, Loading, Markdown, MarkdownEditor, SkelRows, useToast } from '../../../ui';
import { useSubjectView } from './view';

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

/** 노션식 입력칸 하나 (설명 · 개념). 글은 편집기가 들고 있고, 바뀔 때마다 마크다운을 올려 준다 */
function Field({ label, value, onChange, onSave, onCancel, autoFocus, assets }: {
  label: string; value: string; onChange: (v: string) => void; onSave: () => void; onCancel: () => void; autoFocus?: boolean; assets: Map<string, string>;
}) {
  return (
    <div className="ed-field">
      <span className="ed-label">{label}</span>
      <MarkdownEditor className="ed-text" value={value} label={label} autoFocus={autoFocus} placeholder="/ 를 치면 목록·표·수식을 넣어요"
        resolveAsset={(k) => assets.get(k)} onChange={onChange} onSave={onSave} onCancel={onCancel} />
    </div>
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
  const { canEdit, mine } = useSubjectView();

  const bridgeDirty = !!bridge && bridgeText !== bridge.markdown;
  const conceptDirty = !!concept && conceptText !== concept.markdown;
  const mediaDirty = !!concept && media.join() !== concept.mediaKeys.join();
  const titleDirty = !!concept && withTitle && title.trim() !== '' && title.trim() !== node.label;
  const dirty = bridgeDirty || conceptDirty || titleDirty || mediaDirty;

  async function save() {
    if (!dirty || busy || !mine) return;
    setBusy(true);
    try {
      if (bridge && bridgeDirty) await mine.save({ blockId: bridge.blockId }, bridgeText);
      if (titleDirty) await mine.save({ nodeId: node.id }, title.trim());
      if (concept && conceptDirty) await mine.save({ blockId: concept.blockId }, conceptText);
      if (concept && mediaDirty) {
        await port.saveRevision({ blockId: concept.blockId, draft: { markdown: mine.officialText(concept.blockId), mediaKeys: media }, source: 'user-edit', baseRevisionId: concept.id });
        await refresh(subjectId);
      }
      toast('고쳤어요.');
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
      {bridge && <Field label="설명" value={bridge.markdown} onChange={setBridgeText} onSave={() => void save()} onCancel={onDone} autoFocus assets={assets} />}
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
                  {canEdit && <button onClick={() => setMedia(media.filter((m) => m !== k))} title="이 그림 빼기" aria-label="이 그림 빼기"><X size={13} aria-hidden /></button>}
                </figure>
              ))}
            </div>
          )}
          <Field label="개념" value={concept.markdown} onChange={setConceptText} onSave={() => void save()} onCancel={onDone} autoFocus={!bridge} assets={assets} />
        </>
      )}
      <div className="ed-actions">
        {/* 안내 줄은 두지 않는다(사용자 2026-11-30: 자질구레) — 쓰는 법은 작은 ? 를 누를 때만 (2026-12-01) */}
        <EditorHelp />
        <Button size="small" variant="ghost" onClick={onDone} title="Esc">취소</Button>
        <Button size="small" variant="primary" disabled={!dirty || busy} onClick={() => void save()} title="Ctrl+Enter">{busy ? '저장 중…' : '저장'}</Button>
      </div>
    </div>
  );
}

type Part = '설명' | '제목' | '개념';
/** 버전 하나. at이 없으면 원래 글(공식) */
type Entry = { key: string; part: Part; target: TextEditTarget; text: string; at?: string; current: boolean };

/** 🕘 내 버전 기록: 설명·제목·개념의 내 버전을 최신순 한 줄로, 맨 아래는 원래 글 */
export function UnitHistory({ node, bridge, concept, subjectId, assets, onDone, withTitle = true }: UnitProps) {
  const port = useData();
  const toast = useToast();
  const { mine } = useSubjectView();
  const [list, setList] = useState<Entry[] | null>(null);
  const [preview, setPreview] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!mine) return;
    let alive = true;
    const load = async (part: Part, id: Id, target: TextEditTarget, now: string): Promise<Entry[]> => {
      const edited = mine.edited.has(id);
      const versions = await port.listTextEditVersions(subjectId, target);
      const nowAt = edited ? versions.findIndex((v) => v.text === now) : -1; // 같은 글이 여럿이면 가장 새것
      // 제목은 고친 적이 있을 때만 — 안 고친 제목까지 늘어놓지 않게
      if (part === '제목' && !versions.length) return [];
      return [
        ...versions.map((v, i) => ({ key: v.id, part, target, text: v.text, at: v.createdAt, current: i === nowAt })),
        { key: `${id}:official`, part, target, text: mine.officialText(id), current: !edited },
      ];
    };
    Promise.all([
      bridge ? load('설명', bridge.blockId, { blockId: bridge.blockId }, bridge.markdown) : [],
      concept && withTitle ? load('제목', node.id, { nodeId: node.id }, node.label) : [],
      concept ? load('개념', concept.blockId, { blockId: concept.blockId }, concept.markdown) : [],
    ])
      .then((all) => { if (alive) setList(all.flat().sort((x, y) => (y.at ? Date.parse(y.at) : 0) - (x.at ? Date.parse(x.at) : 0))); })
      .catch(() => { if (alive) { setList([]); toast('버전 기록을 불러오지 못했어요.', 'error'); } });
    return () => { alive = false; };
  }, [port, mine, subjectId, node.id, node.label, bridge, concept, withTitle, toast]);

  async function restore(e: Entry) {
    if (!mine) return;
    setBusy(true);
    try {
      await (e.at ? mine.save(e.target, e.text) : mine.revert(e.target));
      toast('되돌렸어요.');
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
            <li key={h.key}>
              <button className={preview?.key === h.key ? 'on' : ''} onClick={() => setPreview(h)}>
                {list.some((x) => x.part !== h.part) && <span className="ed-part">{h.part}</span>}{h.at ? <em>{when(h.at)}</em> : <span>원래 글</span>}{h.current && <b>지금</b>}
              </button>
            </li>
          ))}
        </ol>
      )}
      {preview && (
        <div className="ed-preview">
          {preview.part === '제목' ? <strong>{preview.text}</strong> : <Markdown markdown={preview.text} resolveAsset={(k) => assets.get(k)} />}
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
