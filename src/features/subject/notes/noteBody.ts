/**
 * 포스트잇 본문: 글과 그림을 입력한 순서대로 둔다.
 * 저장은 마크다운 그대로 — 그림은 본문 안 `![](fig:key)` 줄 (key = 내 포스트잇은 Storage 경로, 예전 관리자 포스트잇은 그림 key).
 * 고칠 때 입력칸에는 `[그림 1]`처럼 짧게 보여 주고, 저장할 때 다시 `![](fig:key)`로 바꾼다. `[그림 N]`을 지우면 그 그림이 빠진다.
 */

const FIG = /!\[[^\]]*\]\(fig:([^)\s]+)\)/g;
const LABEL = /\[그림 (\d+)\]/g;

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
export function toEditable(markdown: string): { text: string; keys: string[] } {
  const keys = figKeys(markdown);
  // 저장할 때 그림 앞뒤에 넣은 빈 줄은 입력칸에서 한 줄로 줄여 보인다
  const text = markdown
    .replace(/\n\n(?=!\[[^\]]*\]\(fig:)/g, '\n')
    .replace(/(!\[[^\]]*\]\(fig:[^)\s]+\))\n\n/g, '$1\n')
    .replace(FIG, (_, key: string) => label(keys.indexOf(key) + 1));
  return { text, keys };
}

export const label = (n: number) => `[그림 ${n}]`;

/** 입력칸 글 → 저장할 마크다운. 남은 `[그림 N]`만 그림이 되고, 쓰인 key를 돌려준다 */
export function fromEditable(text: string, keys: string[]): { markdown: string; used: string[] } {
  const used: string[] = [];
  const markdown = text.replace(LABEL, (whole, n: string) => {
    const key = keys[Number(n) - 1];
    if (!key) return whole; // 없는 번호는 글자로 둔다
    if (!used.includes(key)) used.push(key);
    return `\n\n${figLine(key)}\n\n`; // 그림은 글과 다른 문단 (한 줄 바꿈이면 글 사이에 끼어 한 문단이 된다)
  });
  return { markdown: markdown.replace(/[ \t]*\n{3,}/g, '\n\n').trim(), used };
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
