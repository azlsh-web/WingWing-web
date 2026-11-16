/**
 * 펜툴 계산. 표시는 "블록 글자 전체에서 몇 번째 같은 문구인가"로 기억하고,
 * 화면에서는 그 문구를 다시 찾아 범위(Range)를 만든다. DOM은 고치지 않는다.
 */
import type { MarkColor, MarkStyle, TextMark } from '../../../types/schema';

export const PEN_COLORS: MarkColor[] = ['yellow', 'green', 'blue', 'pink'];
export const PEN_COLOR_LABEL: Record<MarkColor, string> = { yellow: '노랑', green: '초록', blue: '파랑', pink: '분홍' };
export const PEN_STYLES: MarkStyle[] = ['highlight', 'underline'];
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
