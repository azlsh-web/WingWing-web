/**
 * 펜툴 계산. 표시는 "블록 글자 전체에서 몇 번째 같은 문구인가"로 기억하고,
 * 화면에서는 그 문구를 다시 찾아 범위(Range)를 만든다. DOM은 고치지 않는다.
 */
import type { Id, MarkColor, MarkStyle, QuizPart, TextMark } from '../../../types/schema';

export const PEN_COLORS: MarkColor[] = ['yellow', 'green', 'blue', 'pink'];
export const PEN_COLOR_LABEL: Record<MarkColor, string> = { yellow: '노랑', green: '초록', blue: '파랑', pink: '분홍' };
export const PEN_STYLES: MarkStyle[] = ['highlight', 'underline'];
/**
 * 화면의 펜 자리 이름(data-mark-block). 개념 글은 블록 id, 문제 글은 "문제id:칸"(q · e · c<n> · x<n>).
 * 표시(TextMark)와 자리 이름을 오가는 길은 이 두 함수뿐이다.
 */
export const quizMarkKey = (quizId: Id, part: QuizPart) => `${quizId}:${part}`;
export const markKey = (m: Pick<TextMark, 'blockId' | 'quizId' | 'quizPart'>) =>
  m.quizId && m.quizPart ? quizMarkKey(m.quizId, m.quizPart) : (m.blockId ?? '');
export function markTarget(key: string): Pick<TextMark, 'blockId' | 'quizId' | 'quizPart'> {
  const at = key.indexOf(':');
  return at < 0 ? { blockId: key } : { quizId: key.slice(0, at), quizPart: key.slice(at + 1) as QuizPart };
}
/** 마지막에 고른 펜 색 — 펜툴과 포스트잇이 같이 쓴다 (이 브라우저에만) */
const COLOR_KEY = 'wingwing:pen-color';
export function loadPenColor(): MarkColor {
  try {
    const color = localStorage.getItem(COLOR_KEY);
    return PEN_COLORS.find((c) => c === color) ?? 'yellow';
  } catch { return 'yellow'; }
}
export function savePenColor(color: MarkColor) {
  try { localStorage.setItem(COLOR_KEY, color); } catch { /* 저장은 다음 방문 때만 필요하다 */ }
}
export const highlightName = (style: MarkStyle, color: MarkColor) => `pen-${style}-${color}`;

/** text 안에서 quote의 occurrence번째(0부터) 위치. 없으면 -1 */
export function findOccurrence(text: string, quote: string, occurrence: number): number {
  if (!quote) return -1;
  let at = -1;
  for (let i = 0; i <= occurrence; i++) {
    at = text.indexOf(quote, at + 1);
    if (at < 0) return -1;
  }
  return at;
}

/** start 위치의 quote가 text 안에서 몇 번째 같은 문구인지 */
export function occurrenceAt(text: string, quote: string, start: number): number {
  let n = 0;
  for (let at = text.indexOf(quote); at >= 0 && at < start; at = text.indexOf(quote, at + 1)) n++;
  return n;
}

/** 고른 구간에서 앞뒤 공백을 덜어 낸다 */
export function trimSpan(text: string, start: number, end: number): { start: number; end: number } {
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  return { start, end };
}

/** 표시가 지금 글에서 차지하는 구간 (문구가 사라졌으면 null) */
export function spanOf(text: string, mark: Pick<TextMark, 'quote' | 'occurrence'>): { start: number; end: number } | null {
  const at = findOccurrence(text, mark.quote, mark.occurrence);
  return at < 0 ? null : { start: at, end: at + mark.quote.length };
}

/**
 * 예전 표시 구간(old)에서 새로 칠한 구간(cut)을 빼고 남는 조각들.
 * 일부만 겹쳐 덧칠해도 겹치지 않은 앞뒤는 예전 색 그대로 남기려고 쓴다.
 */
export function leftovers(text: string, old: { start: number; end: number }, cut: { start: number; end: number }): { quote: string; occurrence: number }[] {
  const pieces = [trimSpan(text, old.start, Math.min(old.end, cut.start)), trimSpan(text, Math.max(old.start, cut.end), old.end)];
  return pieces
    .filter((p) => p.end > p.start)
    .map((p) => {
      const quote = text.slice(p.start, p.end);
      return { quote, occurrence: occurrenceAt(text, quote, p.start) };
    });
}

// ── DOM

/** 블록 안 글자 노드들. 수식의 MathML 사본(화면에 안 보이는 글자)은 건너뛴다 */
export function textNodes(root: Element): Text[] {
  const out: Text[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('.katex-mathml') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

/** 경계(node, offset)가 블록 글자 전체에서 몇 번째 글자인지 */
export function positionOf(nodes: Text[], node: Node, offset: number): number {
  let acc = 0;
  if (node.nodeType === Node.TEXT_NODE) {
    for (const t of nodes) {
      if (t === node) return acc + offset;
      acc += t.data.length;
    }
    acc = 0;
  }
  // 요소 경계(세 번 눌러 고르기 등): 경계보다 앞에서 끝나는 글자 노드 길이를 더한다
  const probe = node.ownerDocument!.createRange();
  probe.setStart(node, offset);
  probe.collapse(true);
  for (const t of nodes) {
    if (probe.comparePoint(t, t.data.length) <= 0) acc += t.data.length;
    else break;
  }
  return acc;
}

/** 블록 글자 구간 → 화면 범위 */
export function rangeFor(nodes: Text[], start: number, end: number): Range | null {
  let acc = 0;
  let from: [Text, number] | null = null;
  let to: [Text, number] | null = null;
  for (const t of nodes) {
    const len = t.data.length;
    if (!from && start < acc + len) from = [t, start - acc];
    if (from && end <= acc + len) { to = [t, end - acc]; break; }
    acc += len;
  }
  if (!from || !to) return null;
  const r = nodes[0]!.ownerDocument.createRange();
  r.setStart(from[0], from[1]);
  r.setEnd(to[0], to[1]);
  return r;
}

export const PEN_TEXT = '[data-mark-block]:not([data-pen-off])';

type Caret = { node: Node; offset: number };

/** 빈 여백에서는 브라우저가 가장 가까운 글자로 보정하므로, 시작할 때에는 실제 글자 자리도 확인한다. */
export function penCaret(block: Element, x: number, y: number, requireText = false): Caret | null {
  const doc = block.ownerDocument;
  const point = doc.caretPositionFromPoint?.(x, y);
  const legacy = point ? null : doc.caretRangeFromPoint?.(x, y);
  const node = point?.offsetNode ?? legacy?.startContainer;
  const offset = point?.offset ?? legacy?.startOffset;
  if (!node || offset == null || !block.contains(node)) return null;
  if (requireText) {
    if (!(node instanceof Text) || node.parentElement?.closest('.katex-mathml')) return null;
    const glyph = rangeFor([node], Math.max(0, offset - 1), Math.min(node.length, offset + 1));
    if (!glyph || !Array.from(glyph.getClientRects()).some((r) => r.left <= x && x <= r.right && r.top <= y && y <= r.bottom)) return null;
  }
  return { node, offset };
}

/** 한 Box 안의 여러 항목에 걸친 드래그도 서버에 저장하는 블록별 범위로 나눈다. */
export function penSpans(box: Element, from: Caret, to: Caret) {
  if (!box.contains(from.node) || !box.contains(to.node)) return [];
  const probe = box.ownerDocument.createRange();
  probe.setStart(from.node, from.offset);
  probe.collapse(true);
  if (probe.comparePoint(to.node, to.offset) < 0) {
    probe.setStart(to.node, to.offset);
    probe.setEnd(from.node, from.offset);
  } else {
    probe.setEnd(to.node, to.offset);
  }
  if (probe.collapsed) return [];
  const blockOf = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(PEN_TEXT);
  const first = blockOf(probe.startContainer);
  // 글 한 칸 안에서 칠할 때는 같은 단원의 다른 항목을 훑지 않는다.
  const blocks = first && first !== box && first === blockOf(probe.endContainer) && box.contains(first) &&
    !first.querySelector(PEN_TEXT) && !first.parentElement?.closest(PEN_TEXT)
    ? [first] : [...box.querySelectorAll<HTMLElement>(PEN_TEXT)];
  return blocks.flatMap((block) => {
    if (!probe.intersectsNode(block)) return [];
    const nodes = textNodes(block);
    const text = nodes.map((t) => t.data).join('');
    const span = trimSpan(text,
      block.contains(probe.startContainer) ? positionOf(nodes, probe.startContainer, probe.startOffset) : 0,
      block.contains(probe.endContainer) ? positionOf(nodes, probe.endContainer, probe.endOffset) : text.length);
    const range = rangeFor(nodes, span.start, span.end);
    return span.start < span.end && range ? [{ key: block.dataset.markBlock!, text, ...span, range }] : [];
  });
}
