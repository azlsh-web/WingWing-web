/**
 * Milkdown(ProseMirror) 편집기 만들기. 화면(Markdown 부품)과 같은 마크다운 규칙을 쓴다:
 * GFM 표·목록, ==형광펜==, $수식$(과목에서 켰을 때만), ![설명](fig:key) 그림.
 * 저장할 글은 keepOriginal로 원래 글 조각을 최대한 그대로 쓴다.
 */
import { Editor, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, parserCtx, remarkCtx, remarkStringifyOptionsCtx, rootCtx, schemaCtx, serializerCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { commonmark, imageSchema } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { $inputRule, $markSchema, $nodeSchema, $prose, $remark, $view } from '@milkdown/kit/utils';
import { markRule } from '@milkdown/kit/prose';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import type { Node as PmNode } from '@milkdown/kit/prose/model';
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView, type NodeView } from '@milkdown/kit/prose/view';
import { addRowAfter, goToNextCell, isInTable } from '@milkdown/kit/prose/tables';
import remarkMath from 'remark-math';
import katex from 'katex';
import { makeKeeper, type TopSpan } from './keepOriginal';

type MdNode = { type: string; value?: string; children?: MdNode[]; position?: { start: { offset?: number }; end: { offset?: number } } };

export type SlashState = { query: string; from: number; to: number; left: number; top: number; bottom: number };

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

  // 키 · / 메뉴 · 빈 칸 안내 · 그림 붙여넣기
  const behaviour = $prose(() => new Plugin({
    key: slashKey,
    props: {
      handleKeyDown: (view, event) => {
        if (o.onKey(event)) return true;
        // 표 마지막 칸에서 Tab → 줄을 하나 더 만들고 그 첫 칸으로 (노션처럼)
        if (event.key === 'Tab' && !event.shiftKey && !event.isComposing && isInTable(view.state)) {
          if (goToNextCell(1)(view.state, view.dispatch)) return true;
          if (addRowAfter(view.state, view.dispatch)) { goToNextCell(1)(view.state, view.dispatch); return true; }
        }
        return false;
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
        const sel = state.selection;
        if (!view.hasFocus() || !sel.empty || !(sel instanceof TextSelection)) return o.onSlash(null);
        const $from = sel.$from;
        if (!$from.parent.isTextblock || $from.parent.type.spec.code) return o.onSlash(null);
        const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
        const m = /(?:^|\s)\/([^\s/]{0,12})$/.exec(before);
        if (!m) return o.onSlash(null);
        const from = sel.from - m[1]!.length - 1;
        const rect = view.coordsAtPos(sel.from);
        o.onSlash({ query: m[1]!, from, to: sel.from, left: rect.left, top: rect.top, bottom: rect.bottom });
      },
    }),
  }));

  const editor = Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, o.root);
      ctx.set(defaultValueCtx, o.value);
      ctx.update(editorViewOptionsCtx, (prev) => ({ ...prev, attributes: { class: 'ed-prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': o.label, spellcheck: 'false', ...(o.placeholder ? { 'aria-placeholder': o.placeholder } : {}) } }));
      // 목록은 화면에 많은 `-`로. 포스트잇은 줄바꿈을 `\` 없이 그대로 쓴다
      ctx.update(remarkStringifyOptionsCtx, (prev) => ({
        ...prev, bullet: '-' as const, rule: '-' as const,
        handlers: { ...prev.handlers, ...(o.lineBreaks ? { break: () => '\n' } : {}) },
      }));
    })
    .use(commonmark).use(gfm).use(history).use(clipboard)
    .use([markRemark, highlight, highlightRule, figView, behaviour].flat());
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
      focusEnd: () => { const v = view(); v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc))); v.focus(); },
      destroy: () => editor.destroy(),
    };
  });
}

export type EditorApi = Awaited<ReturnType<typeof createEditor>>;
