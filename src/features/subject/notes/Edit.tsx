/**
 * 2열 직접 편집 — 브릿지·개념 Box를 블록마다 고치고 내 버전 기록을 본다 (둘을 함께 넘기면 한 화면에서).
 * 누구 과목이든 글·제목은 내 화면에만 고치고(TextEdit), 저장할 때마다 내 버전이 쌓인다. 그림 빼기만 과목(공식)을 고친다(주인만).
 * ✏️ 고치기 칸은 블록 자리에, 🕘 기록은 원래 블록 바로 아래에 열린다(보는 동안 블록이 그대로, 12-13). 둘 다 화면 밖에서 열리면 보이게 옮긴다.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { X } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, Id, TextEditTarget, TreeNode } from '../../../types/schema';
import { Button, EditorHelp, Loading, Markdown, MarkdownEditor, SkelRows, useToast } from '../../../ui';
import { allowScroll } from './scrollKeeper';
import { LineChanges } from './LineChanges';
import { useSubjectView } from './view';
import './Edit.css';

/** 저장 시각(UTC ISO)을 내 시간대로 "11/09 23:08" */
const when = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return Number.isNaN(d.getTime()) ? iso : `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * 칸이 개념 칸 안에 다 보이지 않으면 보이게 옮긴다 — 맨 아래 블록에서 열면 칸이 화면 밖에 생겼다(12-13).
 * 위아래 여유는 칸의 scroll-margin(Edit.css: 아래는 떠 있는 🎧 · 셀로판지 자리)으로 잰다. 칸이 화면보다 크면 머리부터 보이게
 */
function reveal(el: HTMLElement | null) {
  if (!el?.isConnected) return;
  const sc = el.closest<HTMLElement>('.col-scroll');
  const own = !!sc && /^(auto|scroll)$/.test(getComputedStyle(sc).overflowY);
  const view = own ? sc.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  const css = getComputedStyle(el);
  const top = view.top + (parseFloat(css.scrollMarginTop) || 0);
  const bottom = view.bottom - (parseFloat(css.scrollMarginBottom) || 0);
  const r = el.getBoundingClientRect();
  if (r.top >= top && r.bottom <= bottom) return;
  // 위로 벗어났거나 칸이 화면보다 크면 머리를, 아니면 끝을 맞춘다. 개념 칸만 옮긴다(바깥 틀까지 밀리지 않게 scrollIntoView 대신)
  const by = r.top < top || r.height > bottom - top ? r.top - top : r.bottom - bottom;
  allowScroll(); // 개념 칸의 스크롤 지킴이에게 "누른 이동"이라고 알린다
  const opts: ScrollToOptions = { top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' };
  if (own) sc.scrollBy(opts);
  else window.scrollBy(opts);
}

/** 열릴 때 한 번, 처음 초점을 받을 때 한 번(편집기가 늦게 떠 칸이 길어진 뒤) 보이게 옮긴다 */
function useReveal(): [RefObject<HTMLDivElement | null>, () => void] {
  const box = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  useLayoutEffect(() => {
    // 스크롤 지킴이가 커진 높이를 먼저 맞춘 다음 그리기에서 옮긴다 (같은 그리기면 지킴이가 도로 되돌린다)
    let inner = 0;
    const outer = requestAnimationFrame(() => { inner = requestAnimationFrame(() => reveal(box.current)); });
    return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner); };
  }, []);
  const onFocus = () => {
    if (focused.current) return;
    focused.current = true;
    requestAnimationFrame(() => reveal(box.current));
  };
  return [box, onFocus];
}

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
  const [box, revealOnFocus] = useReveal();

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
    <div ref={box} className="ed-box unit-edit" onClick={(e) => e.stopPropagation()} onFocus={revealOnFocus}>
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

/** 같은 자리(설명 · 제목 · 개념)의 바로 앞(더 오래된) 버전. 목록은 최신순이고 원래 글이 맨 끝이라 원래 글은 앞 버전이 없다 */
function olderOf(list: Entry[], e: Entry): Entry | null {
  const at = list.findIndex((x) => x.key === e.key);
  return at < 0 ? null : list.slice(at + 1).find((x) => x.part === e.part) ?? null;
}

/**
 * 🕘 내 버전 기록: 설명·제목·개념의 내 버전을 최신순 한 줄로, 맨 아래는 원래 글.
 * 원래 블록 바로 아래에 열려 블록은 그대로 보인다(12-13). 버전을 고르면 바로 앞 버전과 달라진 줄을, [이 버전 글]이면 그 버전을 그려 보여 준다
 */
export function UnitHistory({ node, bridge, concept, subjectId, assets, onDone, withTitle = true }: UnitProps) {
  const port = useData();
  const toast = useToast();
  const { mine } = useSubjectView();
  const [list, setList] = useState<Entry[] | null>(null);
  const [preview, setPreview] = useState<Entry | null>(null);
  const [view, setView] = useState<'diff' | 'text'>('diff');
  const [busy, setBusy] = useState(false);
  const [box] = useReveal();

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
      .then((all) => {
        if (!alive) return;
        const next = all.flat().sort((x, y) => (y.at ? Date.parse(y.at) : 0) - (x.at ? Date.parse(x.at) : 0));
        setList(next);
        // 고친 적이 있으면 가장 새 버전을 바로 골라 무엇이 바뀌었는지 보여 준다 (원래 글뿐이면 위 블록과 같아 고르지 않는다).
        // 다시 불러와도 고르던 버전은 그대로
        setPreview((p) => next.find((x) => x.key === p?.key) ?? (next.length > 1 ? next[0]! : null));
      })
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

  const older = preview && list ? olderOf(list, preview) : null;
  const diffShown = !!older && view === 'diff';
  return (
    <div ref={box} className="ed-box ed-hist-box unit-edit" onClick={(e) => e.stopPropagation()}>
      <div className="ed-hist-head"><strong>🕘 {node.label} · {bridge && concept ? '설명·개념' : bridge ? '설명' : '개념'} 버전 기록</strong><Button size="small" variant="ghost" onClick={onDone}>닫기</Button></div>
      {!list ? <Loading what="버전 기록"><SkelRows n={4} /></Loading> : (
        <ol className="ed-hist">
          {list.map((h) => (
            <li key={h.key}>
              <button className={preview?.key === h.key ? 'on' : ''} aria-pressed={preview?.key === h.key} onClick={() => setPreview(h)}>
                {list.some((x) => x.part !== h.part) && <span className="ed-part">{h.part}</span>}{h.at ? <em>{when(h.at)}</em> : <span>원래 글</span>}{h.current && <b>지금</b>}
              </button>
            </li>
          ))}
        </ol>
      )}
      {preview && (
        <div className="ed-preview">
          {older && (
            <div className="ed-view" role="group" aria-label="보는 방법">
              <button type="button" aria-pressed={view === 'diff'} onClick={() => setView('diff')}>달라진 줄</button>
              <button type="button" aria-pressed={view === 'text'} onClick={() => setView('text')}>이 버전 글</button>
            </div>
          )}
          {diffShown ? <LineChanges before={older.text} after={preview.text} />
            : preview.part === '제목' ? <strong>{preview.text}</strong> : <Markdown markdown={preview.text} resolveAsset={(k) => assets.get(k)} />}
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
