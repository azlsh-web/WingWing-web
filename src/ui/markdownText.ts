/** AI가 남긴 출처 표시([cite: 6], [cite_start])는 학습에 필요 없어서 보여 주지 않는다 (예전에 저장된 글 포함) */
export const stripCites = (md: string) => md.replace(/\[cite_start\]/gi, '').replace(/\s*\[cite(?:_end)?(?::[^\]]*)?\]/gi, '');
