/**
 * / 메뉴 항목. 노션처럼 /만 치면 뜨고, 이어 친 글자(/표, /list …)로 좁힌다.
 * 고르면 빈 틀(표·목록·제목 …)이 생겨 글만 채우면 된다.
 */
export type SlashId = 'h2' | 'h3' | 'bullet' | 'ordered' | 'table' | 'quote' | 'code' | 'console' | 'math' | 'hr' | 'image';

export type SlashItem = { id: SlashId; label: string; hint: string; keys: string[] };

export const SLASH_ITEMS: SlashItem[] = [
  { id: 'h2', label: '큰 제목', hint: '##', keys: ['제목', '큰제목', 'heading', 'h2', 'title'] },
  { id: 'h3', label: '작은 제목', hint: '###', keys: ['제목', '작은제목', 'heading', 'h3', 'subtitle'] },
  { id: 'bullet', label: '점 목록', hint: '-', keys: ['목록', '점', '글머리', 'list', 'bullet', 'ul'] },
  { id: 'ordered', label: '번호 목록', hint: '1.', keys: ['목록', '번호', '순서', 'list', 'number', 'ol'] },
  { id: 'table', label: '표', hint: '3×2', keys: ['표', '테이블', 'table'] },
  { id: 'quote', label: '인용', hint: '>', keys: ['인용', '따옴', 'quote', 'blockquote'] },
  { id: 'code', label: '코드', hint: '```', keys: ['코드', 'code'] },
  { id: 'console', label: '터미널 기록', hint: 'console', keys: ['터미널', '콘솔', '명령', 'console', 'terminal', 'shell', 'bash'] },
  { id: 'math', label: '수식', hint: '$$', keys: ['수식', '공식', 'math', 'tex', 'latex', 'equation'] },
  { id: 'hr', label: '구분선', hint: '---', keys: ['구분선', '줄', 'divider', 'hr', 'line'] },
  { id: 'image', label: '그림', hint: '', keys: ['그림', '사진', '이미지', 'image', 'img', 'picture'] },
];

/** 친 글자로 좁힌다 (이름·별칭 앞부분이나 안에 들어 있으면) */
export function filterSlash(items: SlashItem[], query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => [it.label.replace(/\s/g, ''), ...it.keys].some((k) => k.toLowerCase().includes(q)));
}
