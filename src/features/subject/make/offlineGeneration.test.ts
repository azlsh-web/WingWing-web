import { expect, it } from 'vitest';
import { openOfflineDraft, packOfflineDraft } from './offlineArchive';
import { generateOffline } from './offlineGeneration';
import { classifyOfflineFolder } from './offlineSources';

const voices = {
  ttak: '개체군 안의 대립유전자 빈도를 세대별로 비교해 보세요.',
  dajeong: '두 세대를 비교할 때 무엇을 세어야 할까요? 빈도를 적어 보세요.',
  yaya: '다음 세대에서 비율이 달라졌는지만 먼저 확인해 봐.',
};

function question(count: number) {
  return {
    question: count === 2 ? '세대에 따라 개체군의 대립유전자 비율이 달라진다.' : '다음 관찰에 해당하는 것은?',
    answer: 1,
    choices: Array.from({ length: count }, (_, i) => ({ text: `보기 ${i + 1}`, why: i ? `보기 ${i + 1}의 조건에는 대립유전자 빈도의 차이가 없습니다.` : '유전되는 대립유전자의 비율이 달라지는지를 확인해야 합니다.' })),
  };
}

it('장에 없는 자료는 구별하고 전사본의 녹음 파일은 빼요', () => {
  const file = (dir: string, name: string) => Object.defineProperty(new File(['내용'], name), 'webkitRelativePath', { value: `BaseData/${dir}/${name}` });
  expect(classifyOfflineFolder([
    file('강의노트', '7장.md'), file('수업 전사본', '생명1029목.txt'),
    file('수업 전사본', '생명1029목.m4a'), file('기출', '17장.zip'),
    file('교재/그림 모음/7장 그림', '7.01.png'), file('백업', '7장.md'),
  ]).map(({ bin, chapter }) => [bin, chapter])).toEqual([
    ['slides', 7], ['textbook', 7], ['past-exam', 17], ['lecture', undefined],
  ]);
});

it('모델 출력으로 장을 만들고 제외 단원의 문제는 만들지 않아요', async () => {
  const notes = '# #7 진화 사상과 소진화\n\n# 7.1 진화\n\n## 7.1.1 진화의 단위\n\n> 개체군\n\n세대마다 개체군에서 빈도가 달라진다. 그림 7.1\n\n## ~~7.1.2 변이~~\n\n변이는 표현형의 차이다.';
  const result = await generateOffline({
    chapter: 7, title: '생명과학', notes, evidence: [],
    figures: [{ key: 'offline-7-1', number: '7.1', name: '7.01.png' }],
    onProgress: () => {}, signal: new AbortController().signal,
    complete: async ({ schema, text }) => schema.parse({
      intro: voices,
      items: [{
        title: '빈도', note: '대립유전자의 빈도를 비교한다.', voices,
        ...(text.includes('변이는 표현형') ? {} : { ox: question(2), mc3: question(3), mc5: { ...question(5), why: '세대에 따른 변화를 확인한다.' } }),
      }],
    }),
  });
  expect(result.report.errors).toEqual([]);
  expect(result.report.stats).toMatchObject({ units: 2, items: 2, quizzes: 3, coveredByFormat: { ox: 1, mc3: 1, mc5: 1 } });
  expect(result.files['뼈대.md']).toContain('7.1.2 변이 (수업에서 뺌)');
  expect(result.files['뼈대.md']).toContain('![그림 7.1](fig:offline-7-1)');

  const image = new File(['시험용'], '7.01.png', { type: 'image/png' });
  const archive = await packOfflineDraft({
    draft: result,
    sources: { notes, noteName: '7장.md', evidence: [], figures: [{ ...result.figures[0]!, file: image }] },
  }, '생명과학');
  const reopened = await openOfflineDraft(new File([archive], '생명과학_7장.zip'));
  expect(reopened.draft.report).toEqual(result.report);
  expect(reopened.sources.notes).toBe(notes);
  expect(reopened.sources.figures[0]?.file.type).toBe('image/png');
});

it('겹치는 오답만 다시 받아 정답 표시를 유지해요', async () => {
  const result = await generateOffline({
    chapter: 7, title: '생명과학', notes: '# 7장 진화\n\n## 개체군\n\n개체군의 비율이 달라진다.', evidence: [], figures: [],
    onProgress: () => {}, signal: new AbortController().signal,
    complete: async ({ schema, text }) => {
      if (text.includes('필요한오답개수')) {
        return schema.parse({ choices: [{ text: '새 오답', why: '개체군 수준의 비율을 나타내는 선택지가 아닙니다.' }] });
      }
      const q3 = question(3);
      q3.choices[1]!.text = q3.choices[2]!.text;
      return schema.parse({ intro: voices, items: [{ title: '개체군', note: '비율을 비교한다.', voices, ox: question(2), mc3: q3, mc5: { ...question(5), why: '비율을 비교하는 문제가 맞습니다.' } }] });
    },
  });
  expect(result.report.errors).toEqual([]);
  expect(result.files['문제.md']).toContain('- [x] 보기 1');
  expect(result.files['문제.md']).toContain('- [ ] 새 오답');
});
