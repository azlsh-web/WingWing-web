// 터미널 색(ANSI SGR) 읽기 — 그리는 Terminal.tsx와 나눈다 (컴포넌트 파일은 컴포넌트만 내보낸다: fast refresh)
export type HastNode = { type: string; tagName?: string; value?: string; properties?: { className?: unknown }; children?: HastNode[] };
export type Pen = { fg?: number; bg?: number; bold: boolean };
export type Seg = { text: string; pen: Pen };
const SGR = new RegExp(`${String.fromCharCode(27)}\\[([0-9;]*)m`, 'g'); // ESC[…m (색·굵게)

/** 한 줄을 색 조각으로. 굵게 + 기본 8색은 밝은 색으로(Git Bash의 mintty처럼) */
export function ansiSegments(line: string): Seg[] {
  const out: Seg[] = [];
  let pen: Pen = { bold: false };
  let at = 0;
  for (const m of line.matchAll(SGR)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index), pen });
    at = m.index + m[0].length;
    const codes = (m[1] || '0').split(';').map(Number);
    pen = { ...pen };
    for (const c of codes) {
      if (c === 0) pen = { bold: false };
      else if (c === 1) pen.bold = true;
      else if (c === 22) pen.bold = false;
      else if (c >= 30 && c <= 37) pen.fg = c - 30;
      else if (c >= 90 && c <= 97) pen.fg = c - 90 + 8;
      else if (c === 39) pen.fg = undefined;
      else if (c >= 40 && c <= 47) pen.bg = c - 40;
      else if (c >= 100 && c <= 107) pen.bg = c - 100 + 8;
      else if (c === 49) pen.bg = undefined;
    }
  }
  if (at < line.length) out.push({ text: line.slice(at), pen });
  return out;
}
