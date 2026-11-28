/** 표시 문구도 마크다운에 보관해 ZIP 왕복 뒤에도 이어진다. 코드의 문자열은 건드리지 않는다. */
export function learningFlags(markdown: string) {
  const flags: { label: string; detail: string; wholeItem?: true }[] = [];
  let inCode = false;
  const text = markdown.split('\n').filter((line) => {
    if (/^\s*(```|~~~)/.test(line)) { inCode = !inCode; return true; }
    if (inCode) return true;
    const m = /^(?:[-+*]\s+)?\*\*\[(시험 제외|수업 외 보충|선택 학습)([^\]]*)\]\*\*\s*(.*)$/.exec(line.trim());
    if (!m) return true;
    const wholeItem = m[1] === '시험 제외' && m[2]?.split('·').some((part) => part.trim() === '항목 전체');
    flags.push({ label: m[1]!, detail: `${m[2] ?? ''} ${m[3] ?? ''}`.trim().replace(/^[·:—\s]+/, ''), ...(wholeItem ? { wholeItem: true } : {}) });
    return false;
  }).join('\n');
  return { flags, text };
}

export const hasExamExclusion = (markdown: string) => markdown.includes('[시험 제외') && learningFlags(markdown).flags.some((flag) => flag.label === '시험 제외');
export const isWholeItemExcluded = (markdown: string) => markdown.includes('[시험 제외') && learningFlags(markdown).flags.some((flag) => flag.wholeItem);
