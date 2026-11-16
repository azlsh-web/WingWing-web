/**
 * 자료 판정 · 짧은 이름 (순수 함수). v2의 차례·쪽 읽기는 v3 가공(readzip·readresult)으로 바뀌어 지웠다(2026-11-16 L5).
 */
import type { Material } from '../../../types/schema';
import { IMAGE } from './judge';
import type { Processed } from './workbench';

/** 쪽당 글자가 이보다 적으면 스캔본 (subject/magic/extract SPARSE_CHARS_PER_PAGE와 같다) */
const SPARSE = 40;
const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';
export const isImage = (m: Pick<Material, 'name'>) => IMAGE.test(ext(m.name));
export const isPdf = (m: Pick<Material, 'name'>) => ext(m.name) === 'pdf';
/** 글자 수를 모르면(예전 자료) 스캔본으로 보지 않는다 — 사이트 업로드·CLI 등록은 늘 pageChars를 채운다 */
export const isScanned = (m: Pick<Material, 'name' | 'pageCount' | 'pageChars'>) =>
  isPdf(m) && !!m.pageChars && m.pageChars.reduce((n, c) => n + c, 0) < Math.max(1, m.pageCount) * SPARSE;

/** 장이 아닌 강의노트로 보이는 이름 (강의 개요 등) — 화면에서 바꿀 수 있다 */
export const NOT_CHAPTER = /개요|소개|오리엔테이션|syllabus|introduction|orientation|^0+[_\s-]/i;

/** 처음 본 자료에 짧은 이름(출처 {교재 140}의 '교재')을 붙인다. 한번 붙인 이름은 바꾸지 않는다(결과 파일이 그 이름을 쓴다) */
export function assignShorts(p: Processed, mats: Material[]): Processed {
  const used = new Set(Object.values(p.materials).map((m) => m.short));
  const materials = { ...p.materials };
  const base: Record<string, string> = { textbook: '교재', slides: '노트', 'past-exam': '기출', other: '기타' };
  for (const m of [...mats].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (materials[m.id]) continue;
    const b = base[m.kind] ?? '자료';
    let short = b === '교재' && !used.has('교재') ? '교재' : '';
    for (let n = 1; !short; n++) if (!used.has(`${b}${n}`)) short = `${b}${n}`;
    used.add(short);
    materials[m.id] = { materialId: m.id, short, ...(m.pageOffset !== undefined ? { pageOffset: m.pageOffset } : {}) };
  }
  return { ...p, materials };
}
