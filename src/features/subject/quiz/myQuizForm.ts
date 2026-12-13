/** ✍️ 직접 쓰기 판의 글 다루기 — 묻는 항목 이름 · 빈 칸 찾기 */

/** 한 줄에서 마크다운 표시를 걷는다: 그림 · 링크 · 표 줄 · 맨 앞 목록 표시(- · 1. · ▸ · # · >) · 굵게(**) · 형광(==) · `코드` · $수식$.
 *  글 속 = · + 같은 기호는 남긴다 (예전엔 = 를 지워 "리눅스 = 커널"이 "리눅스  커널"로 붙어 보였다) */
function cleanLine(raw: string): string {
  let line = raw.trim();
  // 표 구분 줄(|---|---|)은 글이 아니다
  if (/^\|?[\s:|-]*-{2,}[\s:|-]*$/.test(line)) return '';
  line = line.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  // 표의 한 줄은 칸을 · 로 이어 보인다
  if (line.startsWith('|')) line = line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()).filter(Boolean).join(' · ');
  line = line.replace(/^(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+|▸\s*)+/, '');
  line = line.replace(/\*\*|__|==|~~/g, '').replace(/`([^`]*)`/g, '$1').replace(/\$([^$\n]+)\$/g, '$1');
  line = line.replace(/(^|[^\p{L}\p{N}*])\*([^*\n]+)\*/gu, '$1$2');
  return line.replace(/\s+/g, ' ').trim();
}

/** [묻는 항목] 고르기에 보일 이름 — 글이 있는 첫 줄을 깨끗하게, 길면 줄임표로 */
export function itemLabel(markdown: string, max = 40): string {
  const line = markdown.split('\n').map(cleanLine).find(Boolean) ?? '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

export type HandDraft = {
  item: string;
  question: string;
  choices: readonly { text: string; explanation: string }[];
  /** OX는 선지 글이 O · X로 정해져 있어 해설만 쓴다 */
  ox: boolean;
};

/** 칸 이름: item · question · c{번호}(선지) · x{번호}(해설) */
export type HandField = 'item' | 'question' | `c${number}` | `x${number}`;

/** 저장하려면 채워야 하는데 비어 있는 칸 (화면 순서대로) */
export function missingHandFields(draft: HandDraft): HandField[] {
  const out: HandField[] = [];
  if (!draft.item) out.push('item');
  if (!draft.question.trim()) out.push('question');
  draft.choices.forEach((choice, i) => {
    if (!draft.ox && !choice.text.trim()) out.push(`c${i}`);
    if (!choice.explanation.trim()) out.push(`x${i}`);
  });
  return out;
}

/** 빈 칸을 사람이 읽는 말로: "지문 · 2번 선지 · 3번 해설" */
export function handFieldNames(fields: readonly HandField[]): string {
  return fields.map((field) => {
    if (field === 'item') return '묻는 항목';
    if (field === 'question') return '지문';
    const n = Number(field.slice(1)) + 1;
    return field.startsWith('c') ? `${n}번 선지` : `${n}번 해설`;
  }).join(' · ');
}
