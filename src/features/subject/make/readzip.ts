/**
 * 🪄 v3 가공 zip 만들기 (docs/MAGIC_V3.md 4절 ①) — 순수 함수: 글 파일과 "그려 넣을 쪽·복사할 파일" 목록만 낸다.
 * 쪽 그리기·zip 묶기는 부르는 쪽(화면 또는 확인용 실행 페이지)이 한다 — 둘 다 같은 이 함수를 쓴다.
 */
import type { Id, Material } from '../../../types/schema';
import guideRead from '../../../../tools/workflow/지시서/가공.md?raw';
import { materialDir, pagePath, type ReadAsk } from './todo';
import { byChapter, type Processed } from './workbench';

export type ReadZipPlan = {
  /** zip 안 경로 → 글 (README.md · 작업.json · 지금장.md) */
  texts: Record<string, string>;
  /** 그려 넣을 PDF 쪽 */
  pages: { path: string; materialId: Id; pdfPage: number }[];
  /** 그대로 넣을 파일 (사진·md·txt 원본) */
  copies: { path: string; materialId: Id }[];
};

/** 지시서 둘째 줄의 "판 N" */
export const guideVersion = (text: string) => /판\s*(\d+)/.exec(text.split('\n')[1] ?? '')?.[1] ?? '?';
export const READ_GUIDE = { text: guideRead, version: guideVersion(guideRead) };

const KIND: Record<Material['kind'], string> = { textbook: '교재', slides: '강의노트·슬라이드', 'past-exam': '기출·문제', other: '기타 자료' };

export function buildReadZip(input: { subject: string; run: number; asks: ReadAsk[]; materials: Material[]; processed: Processed }): ReadZipPlan {
  const { subject, run, asks, materials, processed: p } = input;
  const pages: ReadZipPlan['pages'] = [];
  const copies: ReadZipPlan['copies'] = [];
  const lines: string[] = [];
  for (const a of asks) {
    const m = materials.find((x) => x.id === a.materialId);
    if (!m) throw new Error(`자료 ${a.materialId}를 찾지 못했어요`);
    const dir = materialDir(p, m);
    if (a.pdfPages?.length) {
      for (const pg of a.pdfPages) pages.push({ path: pagePath(dir, pg), materialId: m.id, pdfPage: pg });
      const span = a.pdfPages.length === 1 ? `${a.pdfPages[0]}쪽` : `${a.pdfPages[0]}~${a.pdfPages.at(-1)}쪽 (${a.pdfPages.length}쪽)`;
      lines.push(`| \`${dir}/\` | ${KIND[m.kind]} · ${m.name} | PDF ${span}, 쪽마다 그림 \`p0001.jpg\` 모양 |`);
    } else {
      copies.push({ path: `${dir}/${m.name}`, materialId: m.id });
      lines.push(`| \`${dir}/\` | ${KIND[m.kind]} · ${m.name} | 파일 하나 |`);
    }
  }
  const chapters = Object.keys(p.chapters).sort(byChapter);
  const known = chapters.length
    ? `지금까지 알게 된 장입니다. 같은 장이면 같은 번호를 적습니다(새 장이면 쪽에 보이는 대로).\n\n${chapters.map((c) => `- ${c} ${p.chapters[c]!.title}`).join('\n')}\n`
    : '아직 알게 된 장이 없습니다. 쪽에 보이는 장 번호·제목을 그대로 적습니다.\n';
  const job = { 작업: '가공', 과목: subject, 번호: run };
  const readme = `# 이 zip을 받은 AI에게 — 이 파일이 지시의 전부입니다

사람은 아무 말도 하지 않습니다. 묻지 말고 이 파일대로 끝까지 하고, 결과를 \`결과.zip\` 하나로 돌려주세요.
코드는 그림 자르기·파일 만들기·점검에만 씁니다. **글은 쪽 그림을 직접 보고 옮깁니다**(글자 인식 프로그램 결과를 그대로 쓰지 않습니다).

## 할 일
${subject} 자료 ${pages.length + copies.length}개(쪽·파일)를 글 문서로 바꾸기 — 맡김 ${run}번

## 받은 파일
| 폴더 | 무엇 | 들어 있는 것 |
|---|---|---|
| \`작업.json\` | 이 일의 이름표 | 결과 zip에 **그대로** 넣습니다 |
| \`지금장.md\` | 지금까지 알게 된 장 | |
${lines.join('\n')}

## 만드는 법
${guideRead.split('\n').slice(2).join('\n').trim()}
`;
  return {
    texts: { 'README.md': readme, '작업.json': JSON.stringify(job, null, 2) + '\n', '지금장.md': `# 지금까지 알게 된 장\n\n${known}` },
    pages,
    copies,
  };
}
