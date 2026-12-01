/**
 * 노션처럼 고치는 마크다운 입력칸 (✏️ 고치기 · 포스트잇이 같이 쓴다).
 * `- ` 점 목록 · Enter로 다음 점 · **굵게** · ==형광펜== · $수식$은 치는 순간 모양으로, / 는 블록 메뉴.
 * Ctrl+Enter 저장 · Esc 취소. 저장할 글은 안 고친 문단을 원래 글 그대로 쓴다(keepOriginal).
 * 무거워서(ProseMirror) ui/index의 lazy 부품으로만 불러온다 — ✏️를 누를 때 받는다.
 */
import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type FocusEvent, type Ref } from 'react';
import { callCommand } from '@milkdown/kit/utils';
import { createCodeBlockCommand, insertHrCommand, wrapInBlockquoteCommand, wrapInBulletListCommand, wrapInHeadingCommand, wrapInOrderedListCommand } from '@milkdown/kit/preset/commonmark';
import { insertTableCommand } from '@milkdown/kit/preset/gfm';
import { createEditor, type EditorApi, type SlashState } from './setup';
import { SLASH_ITEMS, filterSlash, type SlashItem } from './slashItems';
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
  /** 붙여넣기·끌어놓기한 그림 파일. 있으면 / 메뉴에 "그림"도 나온다 */
  onImageFile?: (file: File) => void;
  /** / 메뉴 "그림": 파일 고르기 창을 연다 */
  onPickImage?: () => void;
  handle?: Ref<MarkdownEditorHandle>;
};

/** / 메뉴 자리: 커서 바로 아래 (아래가 모자라면 위) */
type Place = { left: number; top?: number; bottom?: number };

export default function MarkdownEditor({ value, label, math = true, lineBreaks = false, placeholder, autoFocus, className = '', resolveAsset, onChange, onSave, onCancel, onFocus, onBlur, onImageFile, onPickImage, handle }: MarkdownEditorProps) {
  const box = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<EditorApi | null>(null);
  const [ready, setReady] = useState(false);
  // / 메뉴: 커서 자리(편집기 상자 기준)와 친 글자
  const [slash, setSlash] = useState<(SlashState & { place: Place }) | null>(null);
  const [pick, setPick] = useState(0);
  const items = filterSlash(SLASH_ITEMS.filter((it) => (it.id !== 'math' || math) && (it.id !== 'image' || !!onPickImage)), slash?.query ?? '');
  const dismissed = useRef<number | null>(null);

  function run(item: SlashItem) {
    const a = api.current;
    if (!a || !slash) return;
    a.clearRange(slash.from, slash.to);
    setSlash(null);
    switch (item.id) {
      case 'h2': a.editor.action(callCommand(wrapInHeadingCommand.key, 2)); break;
      case 'h3': a.editor.action(callCommand(wrapInHeadingCommand.key, 3)); break;
      case 'bullet': a.editor.action(callCommand(wrapInBulletListCommand.key)); break;
      case 'ordered': a.editor.action(callCommand(wrapInOrderedListCommand.key)); break;
      case 'table': a.editor.action(callCommand(insertTableCommand.key, { row: 3, col: 2 })); break;
      case 'quote': a.editor.action(callCommand(wrapInBlockquoteCommand.key)); break;
      case 'code': a.editor.action(callCommand(createCodeBlockCommand.key, '')); break;
      case 'console': a.editor.action(callCommand(createCodeBlockCommand.key, 'console')); break;
      case 'math': a.insertMathBlock(); break;
      case 'hr': a.editor.action(callCommand(insertHrCommand.key)); break;
      case 'image': onPickImage?.(); break;
    }
    a.view().focus();
  }

  // 편집기는 한 번만 만들어지므로, 편집기가 부르는 콜백은 늘 최신 props·상태를 보게 effect event로
  const changed = useEffectEvent(() => { if (api.current) onChange?.(api.current.getMarkdown()); });
  const slashed = useEffectEvent((s: SlashState | null) => {
    // Esc로 닫은 / 는 지우고 다시 치기 전까지 열지 않는다
    if (!s) { dismissed.current = null; setSlash(null); return; }
    if (dismissed.current === s.from) { setSlash(null); return; }
    if (slash && slash.from === s.from && slash.query === s.query) return;
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    // 폰은 자판이 화면 아래를 가리므로 보이는 높이(visualViewport)로 잰다
    const seen = window.visualViewport ? window.visualViewport.offsetTop + window.visualViewport.height : window.innerHeight;
    const below = seen - s.bottom > 260;
    const place: Place = { left: Math.max(0, Math.min(s.left - r.left, r.width - 220)), ...(below ? { top: s.bottom - r.top + 4 } : { bottom: r.bottom - s.top + 4 }) };
    setSlash({ ...s, place });
    setPick(0);
  });
  const keyed = useEffectEvent((e: KeyboardEvent) => {
    if (slash && items.length && !e.isComposing) {
      if (e.key === 'ArrowDown') { setPick((pick + 1) % items.length); return true; }
      if (e.key === 'ArrowUp') { setPick((pick - 1 + items.length) % items.length); return true; }
      if (e.key === 'Enter' || e.key === 'Tab') { run(items[pick] ?? items[0]!); return true; }
      if (e.key === 'Escape') { dismissed.current = slash.from; setSlash(null); return true; }
    }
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

  useImperativeHandle(handle, () => ({
    getMarkdown: () => api.current?.getMarkdown() ?? value,
    focus: () => api.current?.view().focus(),
    insertImage: (key) => api.current?.insertImage(key),
  }), [value]);

  return (
    <div ref={box} className={`ed-md ui-markdown ${ready ? '' : 'ed-md-wait'} ${className}`} onFocus={onFocus} onBlur={onBlur}>
      <div ref={mount} />
      {slash && items.length > 0 && (
        <div className="ed-slash" role="listbox" aria-label="블록 넣기" style={slash.place} onMouseDown={(e) => e.preventDefault()}>
          {items.map((it, i) => (
            <button key={it.id} type="button" role="option" aria-selected={i === pick} className={i === pick ? 'on' : ''}
              onMouseEnter={() => setPick(i)} onClick={() => run(it)}>
              <span>{it.label}</span>{it.hint && <em>{it.hint}</em>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
