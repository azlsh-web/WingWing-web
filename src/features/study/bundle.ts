/**
 * 작업 꾸러미 zip — AI와 주고받는 단위.
 *   보낼 때: 지시서.md(프롬프트 전체) + 자료/교재·강의노트·기출·기타/원본 + 그림/(문제 만들기)
 *   받을 때: AI가 준 결과 zip(answer.txt + figures/fig_번호.png)을 ③에 끌어다 놓는다
 * 무엇을 담을지(반영 안 된 것만, 큰 교재는 쪽 범위)는 사이트가 정한다 — AI가 거르지 않는다.
 */
import type { MaterialKind } from '../../types/schema';
import { figKey, imageType, makeZip, readZipEntries } from './zip';

/** 사용자가 AI 대화창에 붙여넣는 한 줄 (zip과 함께) */
export const ONE_LINER = '첨부한 zip 파일 안의 "지시서.md"를 끝까지 읽고 그대로 작업해 줘. 결과는 지시서 맨 끝 "결과 돌려주는 법"대로 zip 파일 하나로 줘.';

/** 지시서 맨 끝에 붙는 결과 형식 */
export function returnGuide(withFigures: boolean): string {
  return [
    '',
    '## 함께 보낸 파일',
    '- 자료/ 폴더: 교재·강의노트·기출·기타 원본. 위 "자료" 글은 이 파일에서 뽑은 글자다. 글자가 부족하거나 그림이 필요하면 원본을 직접 본다.',
    withFigures ? '- 그림/ 폴더: 단원 "그림" 목록의 이름과 같은 파일이다.' : '',
    '',
    '## 결과 돌려주는 법',
    '- 결과는 zip 파일 하나로 준다. 파일 이름은 결과.zip.',
    '- zip 안에 answer.txt를 넣는다. 내용은 위 "답 형식" 그대로다.',
    '- 원본에서 그림을 잘랐으면 figures/fig_번호.png로 함께 넣는다. 번호는 answer.txt의 [IMAGE_SLOT] 번호와 같다.',
    '- zip 파일을 만들 수 없는 환경이면 answer.txt 내용을 그대로 답 글로 쓴다.',
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
}

export const KIND_FOLDER: Record<MaterialKind, string> = { textbook: '교재', slides: '강의노트', 'past-exam': '기출', other: '기타' };

export type BundleFile = { path: string; blob: Blob };

/** 꾸러미 zip: 지시서.md + 파일들 */
export function makeBundle(instructions: string, files: BundleFile[]): Promise<Blob> {
  return makeZip([{ name: '지시서.md', blob: new Blob([instructions], { type: 'text/markdown' }) }, ...files.map((f) => ({ name: f.path, blob: f.blob }))]);
}

/** AI가 준 결과 zip 읽기: 답 글(answer.txt, 없으면 아무 .txt/.md) + 그림(fig 이름 → 그림) */
export async function readResultZip(file: Blob): Promise<{ text: string | null; figures: Map<string, Blob> }> {
  const entries = await readZipEntries(file);
  const texts = entries.filter((e) => /\.(txt|md)$/i.test(e.name));
  const answer = texts.find((e) => /(^|\/)answer\.txt$/i.test(e.name)) ?? texts.find((e) => !/지시서/.test(e.name)) ?? null;
  const figures = new Map<string, Blob>();
  for (const e of entries) {
    const type = imageType(e.name);
    if (type) figures.set(figKey(e.name), new Blob([e.blob], { type }));
  }
  return { text: answer ? await answer.blob.text() : null, figures };
}
