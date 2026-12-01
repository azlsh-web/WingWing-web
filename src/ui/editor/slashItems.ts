/**
 * / 메뉴 항목. 노션처럼 /만 치면 뜨고, 이어 친 글자(/표, /list …)로 좁힌다.
 * 고르면 빈 틀(목록·표 …)이 생겨 글만 채우면 된다. 2026-12-01 사용자: 점 목록 · 번호 목록 · 표 · 수식 · 구분선만.
 */
export type SlashId = 'bullet' | 'ordered' | 'table' | 'math' | 'hr';

export type SlashItem = { id: SlashId; label: string; hint: string; keys: string[] };

export const SLASH_ITEMS: SlashItem[] = [
  { id: 'bullet', label: '점 목록', hint: '-', keys: ['목록', '점', '글머리', 'list', 'bullet', 'ul'] },
  { id: 'ordered', label: '번호 목록', hint: '1.', keys: ['목록', '번호', '순서', 'list', 'number', 'ol'] },
  { id: 'table', label: '표', hint: '', keys: ['표', '테이블', 'table'] },
  { id: 'math', label: '수식', hint: '$$', keys: ['수식', '공식', 'math', 'tex', 'latex', 'equation'] },
  { id: 'hr', label: '구분선', hint: '---', keys: ['구분선', '줄', 'divider', 'hr', 'line'] },
];

/** 친 글자로 좁힌다 (이름·별칭 안에 들어 있으면) */
export function filterSlash(items: SlashItem[], query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => [it.label.replace(/\s/g, ''), ...it.keys].some((k) => k.toLowerCase().includes(q)));
}

/** 표 크기 고르기 칸 수 (가로 × 세로, 세로는 머리줄 포함) */
export const TABLE_PICK = { cols: 6, rows: 6 };
