/**
 * 포스트잇 본문: 글과 그림을 입력한 순서대로 둔다.
 * 저장은 마크다운 그대로 — 그림은 본문 안 `![](fig:key)` 줄 (key = 내 포스트잇은 Storage 경로, 예전 관리자 포스트잇은 그림 key).
 * 고칠 때 입력칸에는 `[그림 1]`처럼 짧게 보여 주고, 저장할 때 다시 `![](fig:key)`로 바꾼다. `[그림 N]`을 지우면 그 그림이 빠진다.
 */

const FIG = /!\[[^\]]*\]\(fig:([^)\s]+)\)/g;

/** 본문에 나오는 그림 key (나온 순서, 중복 없이) */
export function figKeys(markdown: string): string[] {
  return [...new Set([...markdown.matchAll(FIG)].map((m) => m[1]!))];
}

/** 본문에 없는 예전 그림(순서 정보 없음)은 맨 위에 둔다 — 저장된 모습 그대로 */
export function withLooseFirst(markdown: string, keys: string[]): string {
  const inBody = new Set(figKeys(markdown));
  const loose = keys.filter((k) => !inBody.has(k));
  return [...loose.map(figLine), markdown].filter(Boolean).join('\n\n');
}

export const figLine = (key: string) => `![](fig:${key})`;

/** 고칠 때 입력칸 글: 그림 줄을 `[그림 N]`으로. keys[N-1]이 그 그림 */
export function toEditable(markdown: string, attachments = figKeys(markdown)): { text: string; keys: string[] } {
  const keys = figKeys(markdown).filter((key) => attachments.includes(key));
  // 저장할 때 그림 앞뒤에 넣은 빈 줄은 입력칸에서 한 줄로 줄여 보인다
  const text = markdown.replace(/(\n\n)?!\[[^\]]*\]\(fig:([^)\s]+)\)(\n\n)?/g,
    (whole, before: string | undefined, key: string, after: string | undefined) => {
      const index = keys.indexOf(key);
      return index < 0 ? whole : `${before ? '\n' : ''}${label(index + 1)}${after ? '\n' : ''}`;
    });
  return { text, keys };
}

export const label = (n: number) => `[그림 ${n}]`;

/** 입력칸 글 → 저장할 마크다운. 남은 `[그림 N]`만 그림이 되고, 쓰인 key를 돌려준다 */
export function fromEditable(text: string, keys: string[]): { markdown: string; used: string[] } {
  const used: string[] = [];
  let previousEnd = -1;
  const markdown = text.replace(/(\n)?\[그림 (\d+)\](\n)?/g, (whole, _before, n: string, _after, at: number) => {
    const key = keys[Number(n) - 1];
    if (!key) return whole; // 없는 번호는 글자로 둔다
    if (!used.includes(key)) used.push(key);
    const lead = at > 0 && at !== previousEnd ? '\n\n' : '';
    previousEnd = at + whole.length;
    const tail = previousEnd < text.length ? '\n\n' : '';
    return `${lead}${figLine(key)}${tail}`;
  });
  return { markdown, used };
}

/** 붙인 그림만 분리하고 나머지는 공백과 기호를 포함해 입력한 그대로 보여 준다. */
export function plainNoteParts(body: string, attachments: string[]) {
  const parts: ({ text: string } | { image: string })[] = [];
  let start = 0;
  for (const match of body.matchAll(FIG)) {
    const key = match[1]!;
    if (!attachments.includes(key)) continue;
    if (match.index > start) parts.push({ text: body.slice(start, match.index) });
    parts.push({ image: key });
    start = match.index + match[0].length;
  }
  if (start < body.length) parts.push({ text: body.slice(start) });
  return parts;
}

/** 커서 자리에 `[그림 N]`을 넣는다. 그림은 자기 줄에 오게 앞뒤에 줄바꿈 */
export function insertAt(text: string, at: number, token: string): { text: string; caret: number } {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const lead = before && !before.endsWith('\n') ? '\n' : '';
  const tail = after && !after.startsWith('\n') ? '\n' : '';
  const next = `${before}${lead}${token}${tail}${after}`;
  return { text: next, caret: before.length + lead.length + token.length + tail.length };
}

/** 저장된 본문 끝에 그림을 더한다 (고치지 않는 중에 붙였을 때) */
export const appendFig = (markdown: string, key: string) => [markdown.trim(), figLine(key)].filter(Boolean).join('\n\n');

/** 저장된 본문에서 그림 하나를 뺀다 */
export function removeFig(markdown: string, key: string): string {
  return markdown
    .replace(FIG, (whole, k: string) => (k === key ? '' : whole))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
