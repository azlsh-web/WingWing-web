/** 한 줄 마크다운을 나누는 도구. 수식 · 코드 · 괄호 · 강조 안은 자르지 않는다 */

const INLINE = /`[^`]*`|\$[^$\n]+\$|\*\*(.+?)\*\*|==(.+?)==/g;
const COLORED = /\{(?:gray|brown|orange|yellow|green|blue|purple|pink|red)\}([^{}]*)\{\/\}/g;

export type TextPart = { text: string; blank: boolean };
/** 가릴 핵심어(**굵게** · ==형광==)와 나머지로 나눈다 */
export function blankParts(text: string): TextPart[] {
  const plain = text.replace(COLORED, '$1');
  const out: TextPart[] = [];
  let at = 0;
  for (const m of plain.matchAll(INLINE)) {
    if (m[1] === undefined && m[2] === undefined) continue;
    if (m.index > at) out.push({ text: plain.slice(at, m.index), blank: false });
    out.push({ text: m[0], blank: true });
    at = m.index + m[0].length;
  }
  if (at < plain.length) out.push({ text: plain.slice(at), blank: false });
  return out;
}

/** sep를 만날 때마다 자른다 (보호 구역 밖에서만). sep 글자는 빠진다 */
export function splitOutside(text: string, sep: string): string[] {
  const out: string[] = [];
  let from = 0, depth = 0, i = 0;
  while (i < text.length) {
    const guard = ['`', '$', '**', '=='].find((g) => text.startsWith(g, i));
    if (guard) {
      const end = text.indexOf(guard, i + guard.length);
      i = end < 0 ? i + guard.length : end + guard.length;
      continue;
    }
    const c = text[i]!;
    if (c === '\\') { i += 2; continue; }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (!depth && text.startsWith(sep, i)) {
      out.push(text.slice(from, i));
      i += sep.length;
      from = i;
      continue;
    }
    i++;
  }
  out.push(text.slice(from));
  return out;
}

/** SVG에 쓸 짧은 이름표: 첫 핵심어 → "이름: 설명"의 이름. 수식이거나 길면 없음 */
export function shortLabel(text: string): string | undefined {
  const mark = blankParts(text).find((p) => p.blank)?.text.replace(/^(\*\*|==)|(\*\*|==)$/g, '');
  const head = /^([^:：—]{1,18})\s*[:：—]/.exec(text)?.[1]?.trim();
  const label = (mark ?? head)?.replace(/[`*=]/g, '').trim();
  return label && !label.includes('$') && label.length <= 18 ? label : undefined;
}

export const circled = (i: number) => (i < 20 ? String.fromCharCode(0x2460 + i) : `${i + 1}.`);
