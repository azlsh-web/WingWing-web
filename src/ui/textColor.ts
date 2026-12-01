/**
 * 글자 색 (노션처럼 9색). 마크다운에는 `{red}글{/}`로 적는다 — 마크다운에 색 문법이 없어서 우리 규칙.
 * 화면(Markdown)과 편집기가 이 파일 하나로 같은 규칙을 쓴다. 색 값은 tokens.css의 --tc-* (테마마다 잘 보이게).
 * 표시(마커)는 글자에서 빠지므로 펜 문구(보이는 글자)는 바뀌지 않는다.
 */
export const TEXT_COLORS = [
  { id: 'gray', label: '회색' },
  { id: 'brown', label: '갈색' },
  { id: 'orange', label: '주황' },
  { id: 'yellow', label: '노랑' },
  { id: 'green', label: '초록' },
  { id: 'blue', label: '파랑' },
  { id: 'purple', label: '보라' },
  { id: 'pink', label: '분홍' },
  { id: 'red', label: '빨강' },
] as const;
export type TextColor = (typeof TEXT_COLORS)[number]['id'];

const IDS = TEXT_COLORS.map((c) => c.id).join('|');
const MARKER = new RegExp(`(\\{(?:${IDS})\\}|\\{/\\})`);
export const isTextColor = (v: unknown): v is TextColor => TEXT_COLORS.some((c) => c.id === v);

export type ColorMd = { type: string; value?: string; color?: TextColor; children?: ColorMd[]; data?: { hName?: string; hProperties?: Record<string, unknown> } };

type Tok = ColorMd | { open: TextColor; raw: string } | { close: true };

/**
 * 같은 줄(같은 부모) 안의 `{색}` … `{/}`를 색 노드(wwColor)로 묶는다. 짝이 안 맞는 표시는 글자 그대로 둔다.
 * forScreen이면 화면용 span(class ui-tc ui-tc-색)으로 그리게 표시한다.
 */
export function groupColors(node: ColorMd, forScreen = false) {
  if (!node.children) return;
  for (const c of node.children) groupColors(c, forScreen);
  if (!node.children.some((c) => c.type === 'text' && c.value && MARKER.test(c.value))) return;
  const toks: Tok[] = [];
  for (const c of node.children) {
    if (c.type !== 'text' || !c.value) { toks.push(c); continue; }
    for (const part of c.value.split(MARKER)) {
      if (!part) continue;
      if (part === '{/}') toks.push({ close: true });
      else if (part.startsWith('{') && isTextColor(part.slice(1, -1))) toks.push({ open: part.slice(1, -1) as TextColor, raw: part });
      else toks.push({ type: 'text', value: part });
    }
  }
  const out: ColorMd[] = [];
  let open: { at: number; color: TextColor; raw: string } | null = null;
  for (const t of toks) {
    if ('open' in t) {
      if (open) out.push({ type: 'text', value: t.raw });
      else open = { at: out.length, color: t.open, raw: t.raw };
    } else if ('close' in t) {
      if (!open) { out.push({ type: 'text', value: '{/}' }); continue; }
      const children = out.splice(open.at);
      out.push({ type: 'wwColor', color: open.color, children, ...(forScreen ? { data: { hName: 'span', hProperties: { className: ['ui-tc', `ui-tc-${open.color}`] } } } : {}) });
      open = null;
    } else out.push(t);
  }
  if (open) out.splice(open.at, 0, { type: 'text', value: open.raw });
  node.children = out;
}

/** remark 플러그인 (화면용) */
export const remarkTextColor = () => (tree: ColorMd) => groupColors(tree, true);
