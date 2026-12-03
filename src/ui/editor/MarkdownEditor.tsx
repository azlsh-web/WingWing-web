/**
 * 노션처럼 고치는 마크다운 입력칸 (✏️ 고치기 · 포스트잇이 같이 쓴다).
 * - `- ` 점 목록 · Enter로 다음 점 · **굵게** · ==형광펜== · $수식$은 치는 순간 모양으로
 * - / 메뉴: 점 목록 · 번호 목록 · 표(크기 고르기) · 수식 · 구분선
 * - 글을 끌어 고르면 작은 막대: 글자 색 · 굵게(Ctrl+B) · 기울임(Ctrl+I) · 취소선(Ctrl+Shift+X) · 형식 초기화
 * - 표 안에 커서가 있으면 오른쪽 끝 + (칸 더하기) · 아래 끝 + (줄 더하기) · 지금 줄/칸 지우기
 * Ctrl+Enter 저장 · Esc 취소. 저장할 글은 안 고친 문단을 원래 글 그대로 쓴다(keepOriginal).
 * 무거워서(ProseMirror) ui/index의 lazy 부품으로만 불러온다 — ✏️를 누를 때 받는다.
 */
import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type FocusEvent, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Bold, Italic, Plus, RemoveFormatting, Strikethrough, TableColumnsSplit, TableRowsSplit } from 'lucide-react';
import { callCommand } from '@milkdown/kit/utils';
import { insertHrCommand } from '@milkdown/kit/preset/commonmark';
import { TEXT_COLORS, type TextColor } from '../textColor';
import { createEditor, type EditorApi, type FormatName, type SelectState, type SlashState, type TableState } from './setup';
import { SLASH_ITEMS, TABLE_PICK, filterSlash, type SlashItem } from './slashItems';
import './MarkdownEditor.css';

export type MarkdownEditorHandle = {
  /** 지금 글 (안 고친 문단은 원래 글 그대로) */
  getMarkdown: () => string;
  focus: () => void;
  /** 커서 자리에 그림 ![](fig:key) */
  insertImage: (key: string) => void;
};

export type MarkdownEditorProps = {
  value: string;
  /** 화면 읽기용 이름 (예: "개념") */
  label: string;
  math?: boolean;
  lineBreaks?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  resolveAsset?: (key: string) => string | undefined;
  onChange?: (markdown: string) => void;
  onSave?: () => void;
  onCancel?: () => void;
  onFocus?: () => void;
  onBlur?: (e: FocusEvent<HTMLDivElement>) => void;
  /** 붙여넣기·끌어놓기한 그림 파일 (없으면 그림을 받지 않는다) */
  onImageFile?: (file: File) => void;
  handle?: Ref<MarkdownEditorHandle>;
};

/** 떠 있는 판 자리: 화면 기준(fixed). 판은 body에 붙인다 — 포스트잇 종이가 자르거나 종이 잉크색이 물들지 않게 */
type Place = { left: number; top?: number; bottom?: number };
type Rect = { left: number; right: number; top: number; bottom: number };
const touch = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

/** 스크롤 칸들에 잘리고 남는 보이는 자리 — 표 버튼이 포스트잇 종이나 개념 칸 밖으로 튀어나가지 않게 */
function visibleIn(el: HTMLElement): Rect {
  const out = { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
    const r = p.getBoundingClientRect();
    if (s.overflowX !== 'visible') { out.left = Math.max(out.left, r.left); out.right = Math.min(out.right, r.right); }
    if (s.overflowY !== 'visible') { out.top = Math.max(out.top, r.top); out.bottom = Math.min(out.bottom, r.bottom); }
  }
  return out;
}
/** 표 버튼 두께 (MarkdownEditor.css .ed-tbl-add) */
const ADD = 20;

const FORMATS: { name: FormatName; label: string; keys: string; Icon: typeof Bold }[] = [
  { name: 'strong', label: '굵게', keys: 'Ctrl+B', Icon: Bold },
  { name: 'em', label: '기울임', keys: 'Ctrl+I', Icon: Italic },
  { name: 'strike', label: '취소선', keys: 'Ctrl+Shift+X', Icon: Strikethrough },
];

export default function MarkdownEditor({ value, label, math = true, lineBreaks = false, placeholder, autoFocus, className = '', resolveAsset, onChange, onSave, onCancel, onFocus, onBlur, onImageFile, handle }: MarkdownEditorProps) {
  const box = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<EditorApi | null>(null);
  const [ready, setReady] = useState(false);
  // / 메뉴: 커서 자리와 친 글자. sizing이면 표 크기 고르기 칸
  const [slash, setSlash] = useState<(SlashState & { place: Place }) | null>(null);
  const [pick, setPick] = useState(0);
  const [sizing, setSizing] = useState<{ cols: number; rows: number } | null>(null);
  const items = filterSlash(SLASH_ITEMS.filter((it) => it.id !== 'math' || math), slash?.query ?? '');
  const dismissed = useRef<number | null>(null);
  // 글을 고르면 뜨는 막대 · 글자 색 판
  const [select, setSelect] = useState<(SelectState & { place: Place }) | null>(null);
  const [palette, setPalette] = useState(false);
  // 커서가 든 표 (편집기 상자 기준 자리)
  const [table, setTable] = useState<(TableState & { box: Rect; /** 스크롤 칸(포스트잇 종이 · 개념 칸)에서 보이는 자리 */ view: Rect; paper: boolean }) | null>(null);

  /** 화면 좌표 그대로. 아래 자리가 모자라면(폰 자판 포함) 위로, 화면 밖으로 나가지 않게 */
  function placeAt(r: { left: number; top: number; bottom: number }, height: number, width: number, preferBelow = true): Place | null {
    const seen = window.visualViewport ? window.visualViewport.offsetTop + window.visualViewport.height : window.innerHeight;
    const below = preferBelow ? seen - r.bottom > height : r.top - height < 8;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    return below ? { left, top: r.bottom + 4 } : { left, bottom: window.innerHeight - r.top + 4 };
  }

  function closeSlash() { setSlash(null); setSizing(null); }

  function run(item: SlashItem) {
    const a = api.current;
    if (!a || !slash) return;
    if (item.id === 'table') { setSizing({ cols: 2, rows: 2 }); return; }
    a.clearRange(slash.from, slash.to);
    closeSlash();
    switch (item.id) {
      case 'bullet': a.toList('bullet'); break;
      case 'ordered': a.toList('ordered'); break;
      case 'math': a.insertMathBlock(); break;
      case 'hr': a.editor.action(callCommand(insertHrCommand.key)); break;
    }
    a.view().focus();
  }
  function putTable(cols: number, rows: number) {
    const a = api.current;
    if (!a || !slash) return;
    a.clearRange(slash.from, slash.to);
    closeSlash();
    a.insertTable(rows, cols);
  }

  // 편집기는 한 번만 만들어지므로, 편집기가 부르는 콜백은 늘 최신 props·상태를 보게 effect event로
  const changed = useEffectEvent(() => { if (api.current) onChange?.(api.current.getMarkdown()); });
  const slashed = useEffectEvent((s: SlashState | null) => {
    // Esc로 닫은 / 는 지우고 다시 치기 전까지 열지 않는다
    if (!s) { dismissed.current = null; closeSlash(); return; }
    if (dismissed.current === s.from) { closeSlash(); return; }
    const place = placeAt(s, 260, 220);
    if (!place) return;
    // 같은 / 를 다시 잰 것(스크롤 등)이면 자리만 옮기고 고르던 항목 · 표 크기는 그대로
    const same = !!slash && slash.from === s.from && slash.query === s.query;
    setSlash({ ...s, place });
    if (!same) { setSizing(null); setPick(0); }
  });
  const selected = useEffectEvent((s: SelectState | null) => {
    if (!s) { setSelect(null); setPalette(false); return; }
    // PC는 고른 글 위, 폰은 아래 (위에는 폰의 복사·붙여넣기 메뉴가 뜬다)
    const place = placeAt(s, 44, 240, touch());
    if (place) setSelect({ ...s, place });
  });
  const tabled = useEffectEvent((t: TableState | null) => {
    if (!t) { setTable(null); return; }
    const view = box.current ? visibleIn(box.current) : { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
    setTable({
      ...t, view, paper: !!box.current?.closest('.note-card'),
      box: { left: Math.max(t.left, view.left), right: t.right, top: Math.max(t.top, view.top), bottom: t.bottom },
    });
  });
  const keyed = useEffectEvent((e: KeyboardEvent) => {
    if (slash && sizing && !e.isComposing) {
      const step: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
      const d = step[e.key];
      if (d) { setSizing({ cols: Math.min(TABLE_PICK.cols, Math.max(1, sizing.cols + d[0])), rows: Math.min(TABLE_PICK.rows, Math.max(2, sizing.rows + d[1])) }); return true; }
      if (e.key === 'Enter' || e.key === 'Tab') { putTable(sizing.cols, sizing.rows); return true; }
      if (e.key === 'Escape') { setSizing(null); return true; }
    }
    if (slash && items.length && !e.isComposing) {
      if (e.key === 'ArrowDown') { setPick((pick + 1) % items.length); return true; }
      if (e.key === 'ArrowUp') { setPick((pick - 1 + items.length) % items.length); return true; }
      if (e.key === 'Enter' || e.key === 'Tab') { run(items[pick] ?? items[0]!); return true; }
      if (e.key === 'Escape') { dismissed.current = slash.from; closeSlash(); return true; }
    }
    if (palette && e.key === 'Escape') { setPalette(false); return true; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); onSave?.(); return true; }
    if (e.key === 'Escape') { e.stopPropagation(); onCancel?.(); return true; }
    return false;
  });
  const imaged = useEffectEvent((f: File) => onImageFile?.(f));

  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    let alive = true;
    let made: EditorApi | null = null;
    void createEditor({
      root, value, math, lineBreaks, placeholder, label, resolveAsset,
      onChange: () => changed(),
      onSlash: (s) => slashed(s),
      onSelect: (s) => selected(s),
      onTable: (t) => tabled(t),
      onKey: (e) => keyed(e),
      onImageFile: onImageFile ? (f) => imaged(f) : undefined,
    }).then((a) => {
      if (!alive) { void a.destroy(); return; }
      made = a;
      api.current = a;
      setReady(true);
      if (autoFocus) a.focusEnd();
    });
    return () => { alive = false; api.current = null; if (made) void made.destroy(); };
    // 편집기는 처음 값으로 한 번만 만든다 (글은 편집기가 들고 있다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const floating = !!(slash || select || table);
  useEffect(() => {
    if (!floating) return;
    // 판이 떠 있는 동안 편집기 상자가 움직이면(스크롤 · 포스트잇을 끌거나 자리 맞춤 · 글이 늘어남) 다시 잰다.
    // 움직임마다 이벤트가 따로라 화면 한 장마다 상자 자리만 비교한다 (안 움직이면 아무것도 안 함)
    let last = '';
    let frame = 0;
    const tick = () => {
      const r = box.current?.getBoundingClientRect();
      const now = r ? `${r.left},${r.top},${r.width},${r.height}` : '';
      if (now !== last) { if (last) api.current?.refresh(); last = now; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const again = () => api.current?.refresh();
    window.visualViewport?.addEventListener('resize', again);
    return () => { cancelAnimationFrame(frame); window.visualViewport?.removeEventListener('resize', again); };
  }, [floating]);

  useImperativeHandle(handle, () => ({
    getMarkdown: () => api.current?.getMarkdown() ?? value,
    focus: () => api.current?.view().focus(),
    insertImage: (key) => api.current?.insertImage(key),
  }), [value]);

  /** 떠 있는 판을 누를 때 편집기 선택이 풀리지 않게 */
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  const colorName = (c: TextColor | null) => (c ? TEXT_COLORS.find((x) => x.id === c)?.label ?? '' : '기본');

  return (
    <div ref={box} className={`ed-md ui-markdown ${ready ? '' : 'ed-md-wait'} ${className}`} onFocus={onFocus} onBlur={onBlur}>
      <div ref={mount} />

      {floating && createPortal(
        <div className="ed-layer" data-editor-pop="">
          {slash && !sizing && items.length > 0 && (
            <div className="ed-pop ed-slash" role="listbox" aria-label="블록 넣기" style={slash.place} onMouseDown={keep}>
              {items.map((it, i) => (
                <button key={it.id} type="button" role="option" aria-selected={i === pick} className={i === pick ? 'on' : ''}
                  onMouseEnter={() => setPick(i)} onClick={() => run(it)}>
                  <span>{it.label}</span>{it.hint && <em>{it.hint}</em>}
                </button>
              ))}
            </div>
          )}
    
          {slash && sizing && (
            <div className="ed-pop ed-size" role="group" aria-label="표 크기 고르기" style={slash.place} onMouseDown={keep}>
              <div className="ed-size-grid" style={{ gridTemplateColumns: `repeat(${TABLE_PICK.cols}, 1fr)` }}>
                {Array.from({ length: TABLE_PICK.rows * TABLE_PICK.cols }, (_, i) => {
                  const c = (i % TABLE_PICK.cols) + 1;
                  const r = Math.floor(i / TABLE_PICK.cols) + 1;
                  return <button key={i} type="button" className={c <= sizing.cols && r <= sizing.rows ? 'on' : ''} aria-label={`가로 ${c}칸 세로 ${r}줄`}
                    onMouseEnter={() => setSizing({ cols: c, rows: Math.max(2, r) })} onFocus={() => setSizing({ cols: c, rows: Math.max(2, r) })}
                    onClick={() => putTable(c, Math.max(2, r))} />;
                })}
              </div>
              <p className="ed-size-n" aria-live="polite">{sizing.cols} × {sizing.rows}</p>
            </div>
          )}
    
          {select && !slash && (
            <div className="ed-pop ed-bubble" role="toolbar" aria-label="글 모양" style={select.place} onMouseDown={keep} onPointerDown={keep}>
              <button type="button" className={`ed-tc-btn ${select.color ? `ui-tc-${select.color}` : ''}`} aria-label={`글자 색 (지금 ${colorName(select.color)})`} title="글자 색"
                aria-expanded={palette} onClick={() => setPalette(!palette)}>A</button>
              {FORMATS.map(({ name, label: l, keys, Icon }) => (
                <button key={name} type="button" aria-pressed={select[name]} aria-label={l} title={`${l} (${keys})`} onClick={() => api.current?.toggle(name)}>
                  <Icon size={16} aria-hidden />
                </button>
              ))}
              <button type="button" aria-label="형식 초기화" title="형식 초기화 (굵게 · 기울임 · 취소선 · 글자 색)" onClick={() => { api.current?.clearFormat(); setPalette(false); }}>
                <RemoveFormatting size={16} aria-hidden />
              </button>
              {palette && (
                <div className="ed-palette" role="group" aria-label="글자 색">
                  {[null, ...TEXT_COLORS.map((c) => c.id)].map((c) => (
                    <button key={c ?? 'none'} type="button" className={c ? `ui-tc-${c}` : ''} aria-pressed={select.color === c} aria-label={colorName(c)} title={colorName(c)}
                      onClick={() => { api.current?.setColor(c); setPalette(false); }}>A</button>
                  ))}
                </div>
              )}
            </div>
          )}
    
          {table && (
            <>
              {/* 끝이 스크롤에 가려 안 보이면 그 버튼은 쉰다 — 종이 밖에 떠 있지 않게 */}
              {table.box.right + 4 + ADD <= table.view.right && <button type="button" className={`ed-tbl-add ed-tbl-col ${table.paper ? 'ed-on-paper' : ''}`} aria-label="칸 더하기" title="오른쪽에 칸 더하기" onMouseDown={keep}
                style={{ left: table.box.right + 4, top: table.box.top, height: Math.max(ADD, Math.min(table.box.bottom, table.view.bottom) - table.box.top) }} onClick={() => api.current?.tableAdd('col')}>
                <Plus size={14} aria-hidden />
              </button>}
              {table.box.bottom + 4 + ADD <= table.view.bottom && <button type="button" className={`ed-tbl-add ed-tbl-row ${table.paper ? 'ed-on-paper' : ''}`} aria-label="줄 더하기" title="아래에 줄 더하기" onMouseDown={keep}
                style={{ left: table.box.left, top: table.box.bottom + 4, width: Math.min(table.box.right, table.view.right) - table.box.left }} onClick={() => api.current?.tableAdd('row')}>
                <Plus size={14} aria-hidden />
              </button>}
              {table.box.bottom + 28 + 24 <= table.view.bottom && <span className={`ed-tbl-del ${table.paper ? 'ed-on-paper' : ''}`} style={{ left: table.box.left, top: table.box.bottom + 28 }}>
                <button type="button" aria-label="이 줄 지우기" title={table.inHeader ? '머리줄은 지울 수 없어요' : '이 줄 지우기'} disabled={table.inHeader || table.rows <= 2}
                  onMouseDown={keep} onClick={() => api.current?.tableDelete('row')}><TableRowsSplit size={14} aria-hidden /></button>
                <button type="button" aria-label="이 칸 지우기" title="이 칸 지우기" disabled={table.cols <= 1}
                  onMouseDown={keep} onClick={() => api.current?.tableDelete('col')}><TableColumnsSplit size={14} aria-hidden /></button>
              </span>}
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
