/**
 * 포스트잇 본문: 글과 그림을 입력한 순서대로 둔다.
 * 저장은 마크다운 그대로 — 그림은 본문 안 `![](fig:key)` 줄 (key = 내 포스트잇은 Storage 경로, 예전 관리자 포스트잇은 그림 key).
 * 고칠 때는 노션식 편집기가 그림을 그 자리에 그대로 보여 준다(지우면 빠진다).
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

/** 저장된 본문 끝에 그림을 더한다 (고치지 않는 중에 붙였을 때) */
export const appendFig = (markdown: string, key: string) => [markdown.trim(), figLine(key)].filter(Boolean).join('\n\n');

/** 저장된 본문에서 그림 하나를 뺀다 */
export function removeFig(markdown: string, key: string): string {
  return markdown
    .replace(FIG, (whole, k: string) => (k === key ? '' : whole))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
