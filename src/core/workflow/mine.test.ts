import { describe, expect, it } from 'vitest';
import { itemKey, myQuizzesFromText, skeletonText } from './mine';

const A = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('내가 만드는 문제', () => {
  it('뼈대 글은 블록 id 앞 8자리 키로', () => {
    expect(itemKey(A)).toBe('11111111');
    expect(skeletonText([{ label: '7.1.1', items: [{ id: A, markdown: '**자연신학**\n![그림](fig:x)\n- 종은 안 변한다' }] }])).toBe('### 7.1.1\n▸ 11111111\n**자연신학**\n- 종은 안 변한다');
  });

  it('문제.md → 저장할 문제, 틀린 곳은 빼고 줄 번호로', () => {
    const text = `Q ox | 11111111
자연신학은 종이 변한다고 봤다.
- [ ] O | 아니에요
- [x] X | 맞아요
Q mc3 | 99999999
범위 밖
- [x] a | 1
- [ ] b | 2
- [ ] c | 3
Q mc3 | 22222222
옳은 것은?
- [x] 맞음 | 맞아요
- [ ] 틀림 | 아니에요 | 11111111
- [ ] 또 틀림 | 아니에요
`;
    const { quizzes, errors } = myQuizzesFromText(text, [{ id: A }, { id: B }]);
    expect(quizzes).toHaveLength(2);
    expect(quizzes[0]).toMatchObject({ format: 'ox', answerIndex: 1, blockIds: [A] });
    expect(quizzes[0]!.choices[0]!.reviewBlockId).toBe(A);
    expect(quizzes[1]!.choices.map((c) => c.reviewBlockId)).toEqual([undefined, A, B]);
    expect(errors.map((e) => e.message)).toEqual(['범위에 없는 항목 99999999']);
  });
});
