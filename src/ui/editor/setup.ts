/**
 * Milkdown(ProseMirror) 편집기 만들기. 화면(Markdown 부품)과 같은 마크다운 규칙을 쓴다:
 * GFM 표·목록, ==형광펜==, $수식$(과목에서 켰을 때만), ![설명](fig:key) 그림.
 * 저장할 글은 keepOriginal로 원래 글 조각을 최대한 그대로 쓴다.
 */
import { Editor, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, parserCtx, remarkCtx, remarkStringifyOptionsCtx, rootCtx, schemaCtx, serializerCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { commonmark, imageSchema, wrapInBulletListCommand, wrapInOrderedListCommand } from '@milkdown/kit/preset/commonmark';
import { gfm, remarkGFMPlugin } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { $inputRule, $markSchema, $nodeSchema, $prose, $remark, $view, callCommand } from '@milkdown/kit/utils';
import { markRule } from '@milkdown/kit/prose';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import type { Node as PmNode } from '@milkdown/kit/prose/model';
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView, type NodeView } from '@milkdown/kit/prose/view';
import { CellSelection, TableMap, addColumnAfter, addRowAfter, deleteColumn, deleteRow, goToNextCell, isInTable } from '@milkdown/kit/prose/tables';
import { groupColors, isTextColor, type ColorMd, type TextColor } from '../textColor';
import remarkMath from 'remark-math';
import remarkCjkFriendly from 'remark-cjk-friendly/parseOnly';
import katex from 'katex';
import { makeKeeper, type TopSpan } from './keepOriginal';

type MdNode = { type: string; value?: string; children?: MdNode[]; position?: { start: { offset?: number }; end: { offset?: number } } };

export type SlashState = { query: string; from: number; to: number; left: number; top: number; bottom: number };
/** 글을 끌어 골랐을 때: 고른 자리(화면 좌표)와 지금 켜진 모양 */
export type SelectState = { left: number; right: number; top: number; bottom: number; strong: boolean; em: boolean; strike: boolean; color: TextColor | null };
/** 커서가 표 안일 때: 표 자리(화면 좌표)와 지금 칸이 머리줄인지 */
export type TableState = { left: number; right: number; top: number; bottom: number; inHeader: boolean; rows: number; cols: number };
export type FormatName = 'strong' | 'em' | 'strike';

export type SetupOptions = {
  root: HTMLElement;
  value: string;
  /** 과목에서 수식을 켰을 때만 $…$를 수식으로 (끈 과목은 $를 글자 그대로) */
  math: boolean;
  /** 포스트잇: 줄바꿈 한 번도 그대로 줄바꿈 (예전 메모가 입력한 그대로 보이게) */
  lineBreaks: boolean;
  placeholder?: string;
  label: string;
  resolveAsset?: (key: string) => string | undefined;
  onChange: () => void;
  /** 먼저 받을 키 (/ 메뉴 · 저장 · 취소). true면 편집기는 그 키를 쓰지 않는다 */
  onKey: (event: KeyboardEvent) => boolean;
  onSlash: (state: SlashState | null) => void;
  onSelect?: (state: SelectState | null) => void;
  onTable?: (state: TableState | null) => void;
  /** 붙여넣기·끌어놓은 그림 파일 (없으면 그림을 받지 않는다) */
  onImageFile?: (file: File) => void;
};

// ── 형광펜 ==글== : 화면과 같은 규칙(글자 조각 안에서만 나눈다)
function splitMarks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const c of node.children) {
    if (c.type === 'text' && c.value?.includes('==')) c.value.split(/==(.+?)==/g).forEach((p, i) => { if (p) out.push(i % 2 ? { type: 'wwMark', children: [{ type: 'text', value: p }] } : { type: 'text', value: p }); });
    else { splitMarks(c); out.push(c); }
  }
  node.children = out;
}
/** 포스트잇: 문단 안 줄바꿈을 그대로 줄바꿈으로 (화면 Markdown의 lineBreaks와 같은 규칙) */
export function splitLineBreaks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const c of node.children) {
    if (c.type === 'text' && c.value?.includes('\n')) c.value.split('\n').forEach((p, i) => { if (i) out.push({ type: 'break' }); if (p) out.push({ type: 'text', value: p }); });
    else { splitLineBreaks(c); out.push(c); }
  }
  node.children = out;
}

const imageFile = (data: DataTransfer | null) => Array.from(data?.files ?? []).find((f) => f.type.startsWith('image/')) ?? null;

/** 수식 칸: 평소엔 KaTeX로 그리고, 고르면(누르면) 아래에 TeX 입력칸이 열린다 */
class MathView implements NodeView {
  dom: HTMLElement;
  private shown: HTMLElement;
  private input: HTMLInputElement | HTMLTextAreaElement | null = null;
  private node: PmNode;
  private readonly view: EditorView;
  private readonly getPos: () => number | undefined;
  private readonly display: boolean;
  constructor(node: PmNode, view: EditorView, getPos: () => number | undefined, display: boolean) {
    this.node = node; this.view = view; this.getPos = getPos; this.display = display;
    this.dom = document.createElement(display ? 'div' : 'span');
    this.dom.className = display ? 'ed-math ed-math-block' : 'ed-math';
    this.dom.contentEditable = 'false';
    this.shown = document.createElement(display ? 'div' : 'span');
    this.dom.appendChild(this.shown);
    this.render();
  }
  private render() {
    const value = String(this.node.attrs.value ?? '');
    this.shown.classList.toggle('ed-math-empty', !value.trim());
    if (!value.trim()) { this.shown.textContent = '수식'; return; }
    try { katex.render(value, this.shown, { throwOnError: false, strict: false, displayMode: this.display }); }
    catch { this.shown.textContent = value; }
  }
  update(node: PmNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }
  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode');
    if (this.input) return;
    const input = document.createElement(this.display ? 'textarea' : 'input');
    input.className = 'ed-math-input';
    input.value = String(this.node.attrs.value ?? '');
    input.setAttribute('aria-label', '수식 (TeX)');
    input.spellcheck = false;
    if (input instanceof HTMLTextAreaElement) input.rows = 2;
    input.addEventListener('input', () => {
      const pos = this.getPos();
      if (pos != null) this.view.dispatch(this.view.state.tr.setNodeAttribute(pos, 'value', input.value));
    });
    input.addEventListener('keydown', (ev) => {
      const e = ev as KeyboardEvent;
      // Enter(블록 수식은 Ctrl+Enter)·Esc: 수식에서 나와 바로 뒤에 커서
      if (e.key === 'Escape' || (e.key === 'Enter' && (!this.display || e.ctrlKey || e.metaKey) && !e.isComposing)) { e.preventDefault(); e.stopPropagation(); this.leave(); }
    });
    input.addEventListener('blur', () => window.setTimeout(() => this.dropIfEmpty(), 0));
    this.dom.appendChild(input);
    this.input = input;
    window.setTimeout(() => input.focus(), 0);
  }
  deselectNode() {
    this.dom.classList.remove('ProseMirror-selectednode');
    this.input?.remove();
    this.input = null;
  }
  private leave() {
    const pos = this.getPos();
    if (pos == null) return;
    const { state } = this.view;
    if (!String(this.node.attrs.value ?? '').trim()) { this.view.dispatch(state.tr.delete(pos, pos + this.node.nodeSize)); this.view.focus(); return; }
    const after = pos + this.node.nodeSize;
    this.view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(Math.min(after, state.doc.content.size)))));
    this.view.focus();
  }
  private dropIfEmpty() {
    if (this.input && document.activeElement === this.input) return;
    const pos = this.getPos();
    if (pos == null || String(this.node.attrs.value ?? '').trim()) return;
    const at = this.view.state.doc.nodeAt(pos);
    if (at === this.node) this.view.dispatch(this.view.state.tr.delete(pos, pos + this.node.nodeSize));
  }
  stopEvent(e: Event) { return !!this.input && e.target === this.input; }
  ignoreMutation() { return true; }
}

const slashKey = new PluginKey('ww-slash');

/** 편집기를 만든다. 돌려받은 getMarkdown은 고친 문단만 새로 쓴 마크다운 */
export async function createEditor(o: SetupOptions) {
  const mathRemark = $remark('wwMath', () => remarkMath);
  // 화면(MarkdownView)과 같은 한국어 규칙: 괄호 뒤 한글에서도 굵게, 물결 하나는 취소선이 아님.
  // 읽기만 바꾼다 — 쓰기 쪽(serialize)까지 바꾸면 표 칸을 저장할 때 오류가 났다. 쓰기는 지금처럼 `**…)**&#xC740;`로 남아 어느 규칙으로도 굵게다
  const cjkRemark = $remark('wwCjk', () => remarkCjkFriendly);
  const mathInline = $nodeSchema('math_inline', () => ({
    group: 'inline', inline: true, atom: true, attrs: { value: { default: '' } },
    parseDOM: [{ tag: 'span[data-math-inline]', getAttrs: (d) => ({ value: (d as HTMLElement).dataset.value ?? '' }) }],
    toDOM: (n) => ['span', { 'data-math-inline': '', 'data-value': String(n.attrs.value) }, String(n.attrs.value)],
    parseMarkdown: { match: (n) => n.type === 'inlineMath', runner: (s, n, t) => { s.addNode(t, { value: String(n.value ?? '') }); } },
    toMarkdown: { match: (n) => n.type.name === 'math_inline', runner: (s, n) => { s.addNode('inlineMath', undefined, String(n.attrs.value)); } },
  }));
  const mathBlock = $nodeSchema('math_display', () => ({
    group: 'block', atom: true, attrs: { value: { default: '' } },
    parseDOM: [{ tag: 'div[data-math-block]', getAttrs: (d) => ({ value: (d as HTMLElement).dataset.value ?? '' }) }],
    toDOM: (n) => ['div', { 'data-math-block': '', 'data-value': String(n.attrs.value) }, String(n.attrs.value)],
    parseMarkdown: { match: (n) => n.type === 'math', runner: (s, n, t) => { s.addNode(t, { value: String(n.value ?? '') }); } },
    toMarkdown: { match: (n) => n.type.name === 'math_display', runner: (s, n) => { s.addNode('math', undefined, String(n.attrs.value)); } },
  }));
  const mathInlineView = $view(mathInline.node, () => (node, view, getPos) => new MathView(node, view, getPos, false));
  const mathBlockView = $view(mathBlock.node, () => (node, view, getPos) => new MathView(node, view, getPos, true));
  // $수식$ 을 치면 닫는 $에서 바로 수식으로 ($$는 건드리지 않는다)
  const mathRule = $inputRule((ctx) => new InputRule(/(^|[^$\\])\$([^$\s](?:[^$]*[^$\s])?)\$$/, (state, match, start, end) => {
    const type = ctx.get(schemaCtx).nodes.math_inline;
    if (!type) return null;
    return state.tr.replaceWith(start + match[1]!.length, end, type.create({ value: match[2] }));
  }));

  const markRemark = $remark('wwMark', () => () => (tree: MdNode) => splitMarks(tree));
  const highlight = $markSchema('highlight', () => ({
    parseDOM: [{ tag: 'mark' }], toDOM: () => ['mark', 0],
    parseMarkdown: { match: (n) => n.type === 'wwMark', runner: (s, n, m) => { s.openMark(m); s.next(n.children ?? []); s.closeMark(m); } },
    toMarkdown: { match: (m) => m.type.name === 'highlight', runner: (s, _m, node) => { s.addNode('text', undefined, `==${node.text ?? ''}==`); return true; } },
  }));
  const highlightRule = $inputRule((ctx) => markRule(/(?:==)([^=]+)(?:==)$/, highlight.type(ctx)));
  const breaksRemark = $remark('wwBreaks', () => () => (tree: MdNode) => splitLineBreaks(tree));
  // 글자 색 {red}글{/} (화면 Markdown과 같은 규칙, ../textColor)
  const colorRemark = $remark('wwColor', () => () => (tree: ColorMd) => groupColors(tree));
  const textColor = $markSchema('text_color', () => ({
    attrs: { color: { default: 'red' } },
    parseDOM: [{ tag: 'span[data-tc]', getAttrs: (d) => ({ color: (d as HTMLElement).dataset.tc ?? 'red' }) }],
    toDOM: (m) => ['span', { 'data-tc': String(m.attrs.color), class: `ui-tc ui-tc-${String(m.attrs.color)}` }, 0],
    parseMarkdown: { match: (n) => n.type === 'wwColor', runner: (s, n, m) => { const c = (n as { color?: unknown }).color; s.openMark(m, { color: isTextColor(c) ? c : 'red' }); s.next(n.children ?? []); s.closeMark(m); } },
    toMarkdown: { match: (m) => m.type.name === 'text_color', runner: (s, m) => { s.withMark(m, 'wwColor', undefined, { color: String(m.attrs.color) }); } },
  }));

  // fig:키 그림은 과목 그림으로, 없으면 화면과 같은 "그림 없음" 자리
  const figView = $view(imageSchema.node, () => (node) => {
    const src = String(node.attrs.src ?? '');
    const alt = String(node.attrs.alt ?? '');
    const url = src.startsWith('fig:') ? o.resolveAsset?.(src.slice(4)) : undefined;
    let dom: HTMLElement;
    if (url) { const img = document.createElement('img'); img.src = url; img.alt = alt; img.className = 'ed-fig'; dom = img; }
    else { dom = document.createElement('span'); dom.className = 'ui-missing-figure'; dom.textContent = `[그림${alt ? `: ${alt}` : ''}]`; }
    return { dom, ignoreMutation: () => true };
  });

  const MARK_NAME = { strong: 'strong', em: 'emphasis', strike: 'strike_through', color: 'text_color' } as const;
  const markOf = (view: EditorView, name: FormatName | 'color') => view.state.schema.marks[MARK_NAME[name]];
  /** 고른 글자가 모두 그 모양인가 */
  function allHave(view: EditorView, from: number, to: number, name: FormatName) {
    const type = markOf(view, name);
    if (!type) return false;
    let all = true;
    let any = false;
    view.state.doc.nodesBetween(from, to, (n) => { if (n.isText) { any = true; if (!type.isInSet(n.marks)) all = false; } });
    return any && all;
  }
  /** 굵게 · 기울임 · 취소선 켜고 끄기 (고른 곳 전체가 이미 그 모양이면 끈다) */
  function toggle(view: EditorView, name: FormatName) {
    const type = markOf(view, name);
    const { from, to, empty } = view.state.selection;
    if (!type || empty) return;
    view.focus();
    view.dispatch(allHave(view, from, to, name) ? view.state.tr.removeMark(from, to, type) : view.state.tr.addMark(from, to, type.create()));
  }
  function colorAt(view: EditorView, from: number, to: number): TextColor | null {
    const type = markOf(view, 'color');
    let found: TextColor | null = null;
    view.state.doc.nodesBetween(from, to, (n) => {
      const m = n.isText && type ? type.isInSet(n.marks) : undefined;
      if (m && !found && isTextColor(m.attrs.color)) found = m.attrs.color;
    });
    return found;
  }
  /** / 를 친 자리 (친 글자 · 화면 좌표) */
  function reportSlash(view: EditorView) {
    const sel = view.state.selection;
    if (!inside(view) || !sel.empty || !(sel instanceof TextSelection)) return o.onSlash(null);
    const $from = sel.$from;
    if (!$from.parent.isTextblock || $from.parent.type.spec.code) return o.onSlash(null);
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
    const m = /(?:^|\s)\/([^\s/]{0,12})$/.exec(before);
    if (!m) return o.onSlash(null);
    const rect = view.coordsAtPos(sel.from);
    o.onSlash({ query: m[1]!, from: sel.from - m[1]!.length - 1, to: sel.from, left: rect.left, top: rect.top, bottom: rect.bottom });
  }
  /** 떠 있는 판(/ 메뉴 · 글 모양 막대 · 표 버튼)을 지금 자리로 다시 잰다 */
  function reportAll(view: EditorView) { reportSlash(view); reportSelect(view); reportTable(view); }
  /** 초점이 이 편집기(또는 그 위에 뜬 판)에 있나 */
  const inside = (view: EditorView) => view.hasFocus() || (document.activeElement instanceof Element && (document.activeElement.closest('.ed-md') === view.dom.closest('.ed-md') || !!document.activeElement.closest('[data-editor-pop]')));
  function reportSelect(view: EditorView) {
    if (!o.onSelect) return;
    const sel = view.state.selection;
    if (!inside(view) || sel.empty || !(sel instanceof TextSelection) || sel.$from.parent.type.spec.code) return o.onSelect(null);
    const a = view.coordsAtPos(sel.from);
    const b = view.coordsAtPos(sel.to);
    o.onSelect({
      left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom),
      strong: allHave(view, sel.from, sel.to, 'strong'), em: allHave(view, sel.from, sel.to, 'em'), strike: allHave(view, sel.from, sel.to, 'strike'),
      color: colorAt(view, sel.from, sel.to),
    });
  }
  /** 커서가 든 표 (표 노드 자리 · 노드 · 몇째 줄) */
  function tableAt(view: EditorView) {
    const { $from } = view.state.selection;
    for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.spec.tableRole === 'table') return { pos: $from.before(d), node: $from.node(d), rowIndex: $from.index(d) };
    return null;
  }
  function reportTable(view: EditorView) {
    if (!o.onTable) return;
    const t = inside(view) || view.state.selection instanceof CellSelection ? tableAt(view) : null;
    const dom = t ? view.nodeDOM(t.pos) : null;
    if (!t || !(dom instanceof HTMLElement)) return o.onTable(null);
    const el = dom.tagName === 'TABLE' ? dom : dom.querySelector('table') ?? dom;
    const r = el.getBoundingClientRect();
    const map = TableMap.get(t.node);
    o.onTable({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, inHeader: t.rowIndex === 0, rows: map.height, cols: map.width });
  }
  /** 표 끝에 줄(row) 또는 칸(col)을 더하고 새로 생긴 칸으로 커서 */
  function tableAdd(view: EditorView, what: 'row' | 'col') {
    view.focus();
    const t = tableAt(view);
    if (!t) return;
    const map = TableMap.get(t.node);
    const row = Math.min(t.rowIndex, map.height - 1);
    // 마지막 줄 첫 칸(줄 더하기) 또는 지금 줄 마지막 칸(칸 더하기)에 커서를 두고 그 뒤에 더한다
    const cellAt = (m: TableMap, r: number, c: number) => m.map[r * m.width + c]!;
    const from = what === 'row' ? cellAt(map, map.height - 1, 0) : cellAt(map, row, map.width - 1);
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(t.pos + 1 + from + 1))));
    (what === 'row' ? addRowAfter : addColumnAfter)(view.state, view.dispatch);
    const t2 = tableAt(view);
    if (t2) {
      const m2 = TableMap.get(t2.node);
      const to = what === 'row' ? cellAt(m2, m2.height - 1, 0) : cellAt(m2, row, m2.width - 1);
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(t2.pos + 1 + to + 1))));
    }
    view.focus();
  }

  // 키 · / 메뉴 · 빈 칸 안내 · 그림 붙여넣기
  const behaviour = $prose(() => new Plugin({
    key: slashKey,
    props: {
      handleKeyDown: (view, event) => {
        if (o.onKey(event)) return true;
        // 취소선 Ctrl+Shift+X (노션과 같은 키)
        if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'x') { toggle(view, 'strike'); return true; }
        // 표 마지막 칸에서 Tab → 줄을 하나 더 만들고 그 첫 칸으로 (노션처럼)
        if (event.key === 'Tab' && !event.shiftKey && !event.isComposing && isInTable(view.state)) {
          if (goToNextCell(1)(view.state, view.dispatch)) return true;
          if (addRowAfter(view.state, view.dispatch)) { goToNextCell(1)(view.state, view.dispatch); return true; }
        }
        return false;
      },
      handleDOMEvents: {
        focus: (view) => { window.setTimeout(() => reportAll(view), 0); return false; },
        blur: (view, event) => {
          const next = (event as FocusEvent).relatedTarget;
          if (next instanceof Element && (next.closest('.ed-md') === view.dom.closest('.ed-md') || next.closest('[data-editor-pop]'))) return false;
          o.onSelect?.(null); o.onTable?.(null); o.onSlash(null);
          return false;
        },
      },
      handlePaste: (_view, event) => {
        const f = o.onImageFile ? imageFile(event.clipboardData) : null;
        if (!f) return false;
        event.preventDefault(); event.stopPropagation();
        o.onImageFile!(f);
        return true;
      },
      handleDrop: (_view, event) => {
        const f = o.onImageFile ? imageFile(event.dataTransfer) : null;
        if (!f) return false;
        event.preventDefault(); event.stopPropagation();
        o.onImageFile!(f);
        return true;
      },
      decorations: (state) => {
        const { doc } = state;
        const only = doc.childCount === 1 ? doc.firstChild : null;
        if (!o.placeholder || !only || only.type.name !== 'paragraph' || only.content.size > 0) return null;
        return DecorationSet.create(doc, [Decoration.node(0, only.nodeSize, { class: 'ed-ph', 'data-placeholder': o.placeholder })]);
      },
    },
    view: () => ({
      update: (view, prev) => {
        const { state } = view;
        // 글이 바뀌면 바로 알린다 (Milkdown listener는 늦게 알려서 Ctrl+Enter 직전 글이 빠질 수 있다)
        if (prev.doc !== state.doc) o.onChange();
        reportAll(view);
      },
    }),
  }));

  const editor = Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, o.root);
      ctx.set(defaultValueCtx, o.value);
      ctx.set(remarkGFMPlugin.options.key, { singleTilde: false });
      ctx.update(editorViewOptionsCtx, (prev) => ({ ...prev, attributes: { class: 'ed-prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': o.label, spellcheck: 'false', ...(o.placeholder ? { 'aria-placeholder': o.placeholder } : {}) } }));
      // 목록은 화면에 많은 `-`로. 포스트잇은 줄바꿈을 `\` 없이 그대로 쓴다
      ctx.update(remarkStringifyOptionsCtx, (prev) => ({
        ...prev, bullet: '-' as const, rule: '-' as const,
        handlers: {
          ...prev.handlers,
          ...(o.lineBreaks ? { break: () => '\n' } : {}),
          // 글자 색: {red}…{/}
          wwColor: (node: { color?: string }, _parent: unknown, state: { containerPhrasing: (n: unknown, info: unknown) => string }, info: unknown) => `{${node.color ?? 'red'}}${state.containerPhrasing(node, info)}{/}`,
        } as typeof prev.handlers,
      }));
    })
    .use(commonmark).use(gfm).use(cjkRemark).use(history).use(clipboard)
    .use([colorRemark, textColor, markRemark, highlight, highlightRule, figView, behaviour].flat());
  if (o.math) editor.use([mathRemark, mathInline, mathBlock, mathInlineView, mathBlockView, mathRule].flat());
  if (o.lineBreaks) editor.use(breaksRemark);
  await editor.create();

  return editor.action((ctx: Ctx) => {
    const parse = ctx.get(parserCtx);
    const serialize = ctx.get(serializerCtx);
    const remark = ctx.get(remarkCtx);
    const schema = ctx.get(schemaCtx);
    const view = () => ctx.get(editorViewCtx);
    // 맨 위 블록 하나씩 마크다운으로 — 블록은 바뀌지 않으면 같은 객체라 한 번만 계산한다
    const cache = new WeakMap<PmNode, string>();
    const one = (node: PmNode) => {
      let s = cache.get(node);
      if (s == null) { s = serialize(schema.topNodeType.create(null, [node])).replace(/\n+$/, ''); cache.set(node, s); }
      return s;
    };
    const tree = remark.runSync(remark.parse(o.value), o.value) as MdNode;
    const spans: TopSpan[] = (tree.children ?? []).flatMap((n) => n.position?.start.offset != null && n.position.end.offset != null ? [{ start: n.position.start.offset, end: n.position.end.offset }] : []);
    const first = parse(o.value);
    const kids = (doc: PmNode) => { const out: PmNode[] = []; doc.forEach((n) => { out.push(n); }); return out; };
    const original = typeof first === 'string' ? [] : kids(first);
    const keep = makeKeeper({ original: o.value, spans: spans.length === (tree.children ?? []).length ? spans : [], nodes: original, one });
    const isEmpty = (doc: PmNode) => doc.childCount === 0 || (doc.childCount === 1 && doc.firstChild!.type.name === 'paragraph' && doc.firstChild!.content.size === 0);

    return {
      editor,
      view,
      getMarkdown: () => {
        const doc = view().state.doc;
        if (isEmpty(doc)) return '';
        return keep(kids(doc), () => serialize(doc).replace(/\n+$/, '') + (o.value.endsWith('\n') ? '\n' : ''));
      },
      /** 커서 자리에 그림(![](fig:key))을 넣는다 */
      insertImage: (key: string) => {
        const v = view();
        const type = v.state.schema.nodes.image;
        if (!type) return;
        v.dispatch(v.state.tr.replaceSelectionWith(type.create({ src: `fig:${key}`, alt: '' })).scrollIntoView());
        v.focus();
      },
      /** / 메뉴: 친 /글자를 지운다 */
      clearRange: (from: number, to: number) => { const v = view(); v.dispatch(v.state.tr.delete(from, to)); },
      /** 빈 수식 블록을 넣고 바로 TeX 입력칸을 연다 */
      insertMathBlock: () => {
        const v = view();
        const type = v.state.schema.nodes.math_display;
        if (!type) return;
        const { $from } = v.state.selection;
        const tr = v.state.tr;
        // 빈 문단에서 불렀으면 그 문단을 수식으로 바꾼다
        const emptyPara = $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
        const pos = emptyPara ? $from.before() : $from.after();
        if (emptyPara) tr.replaceWith(pos, pos + $from.parent.nodeSize, type.create()); else tr.insert(pos, type.create());
        tr.setSelection(NodeSelection.create(tr.doc, pos));
        v.dispatch(tr);
      },
      toggle: (name: FormatName) => toggle(view(), name),
      /** 고른 글의 글자 색 (null = 기본색) */
      setColor: (color: TextColor | null) => {
        const v = view();
        const type = v.state.schema.marks.text_color;
        const { from, to, empty } = v.state.selection;
        if (!type || empty) return;
        v.focus();
        const tr = v.state.tr.removeMark(from, to, type);
        if (color) tr.addMark(from, to, type.create({ color }));
        v.dispatch(tr);
      },
      /** 형식 초기화: 굵게 · 기울임 · 취소선 · 글자 색만 지운다 (==형광펜== 핵심어는 셀로판지 빈칸에 쓰여 남긴다) */
      clearFormat: () => {
        const v = view();
        const { from, to, empty } = v.state.selection;
        if (empty) return;
        v.focus();
        const tr = v.state.tr;
        for (const name of ['strong', 'emphasis', 'strike_through', 'text_color']) { const type = v.state.schema.marks[name]; if (type) tr.removeMark(from, to, type); }
        v.dispatch(tr);
      },
      /** 표 넣기 (rows는 머리줄 포함) */
      insertTable: (rows: number, cols: number) => {
        const v = view();
        const n = v.state.schema.nodes;
        const header = n.table_header, cell = n.table_cell, hrow = n.table_header_row, row = n.table_row, table = n.table;
        if (!header || !cell || !hrow || !row || !table) return;
        const cells = (t: NonNullable<typeof cell>) => Array.from({ length: cols }, () => t.createAndFill()!);
        const node = table.create(null, [hrow.create(null, cells(header)), ...Array.from({ length: Math.max(1, rows - 1) }, () => row.create(null, cells(cell)))]);
        const { $from } = v.state.selection;
        const tr = v.state.tr;
        // 맨 위 빈 문단에서 불렀으면 그 자리에, 아니면 그 블록 뒤에
        const emptyPara = $from.depth === 1 && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
        const pos = emptyPara ? $from.before(1) : $from.after(1);
        if (emptyPara) tr.replaceWith(pos, pos + $from.parent.nodeSize, node); else tr.insert(pos, node);
        tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
        v.dispatch(tr.scrollIntoView());
        v.focus();
      },
      tableAdd: (what: 'row' | 'col') => tableAdd(view(), what),
      /** 커서가 든 줄 · 칸 지우기 */
      tableDelete: (what: 'row' | 'col') => { const v = view(); v.focus(); (what === 'row' ? deleteRow : deleteColumn)(v.state, v.dispatch); v.focus(); },
      /** 점 목록 · 번호 목록: 이미 목록 안이면 그 목록의 종류를 바꾸고(노션처럼), 아니면 지금 문단을 목록으로 */
      toList: (kind: 'bullet' | 'ordered') => {
        const v = view();
        const want = v.state.schema.nodes[kind === 'bullet' ? 'bullet_list' : 'ordered_list'];
        const { $from } = v.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const n = $from.node(d);
          if (n.type.name !== 'bullet_list' && n.type.name !== 'ordered_list') continue;
          if (want && n.type !== want) v.dispatch(v.state.tr.setNodeMarkup($from.before(d), want, kind === 'ordered' ? { order: 1 } : {}));
          return;
        }
        editor.action(callCommand((kind === 'bullet' ? wrapInBulletListCommand : wrapInOrderedListCommand).key));
      },
      /** 스크롤 · 크기 바뀜: 떠 있는 판 자리를 다시 잰다 */
      refresh: () => reportAll(view()),
      focusEnd: () => { const v = view(); v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc))); v.focus(); },
      destroy: () => editor.destroy(),
    };
  });
}

export type EditorApi = Awaited<ReturnType<typeof createEditor>>;
