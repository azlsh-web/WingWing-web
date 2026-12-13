import { describe, expect, it } from 'vitest';
import type { Quiz } from '../../../types/schema';
import { buildQuizBooks } from './books';

function quiz(id: string, day: number, authorId: string | undefined, blockIds: string[], overrides: Partial<Quiz> = {}): Quiz {
  return {
    id, subjectId: 'subject', nodeId: 'unit', coveredNodeIds: ['unit'], blockIds, authorId,
    question: id, format: 'ox', source: 'ai', choices: [], answerIndex: 0, retired: false,
    contentHash: id, createdAt: `2026-11-${String(day).padStart(2, '0')}T00:00:00Z`, ...overrides,
  };
}

describe('문제집 = 작성자 + 몇 번째 문제집(book)', () => {
  it('작성자와 book으로 묶는다', () => {
    const first = quiz('first', 2, 'a', ['concept']);
    const second = quiz('second', 5, 'a', ['concept'], { book: 2 });
    const friend = quiz('friend', 3, 'b', ['concept']);
    const official = quiz('official', 1, undefined, ['concept']);
    // 같은 개념에 문제가 여러 개여도 book이 같으면 한 문제집
    const official2 = quiz('official2', 1, undefined, ['concept'], { format: 'mc3' });
    const books = buildQuizBooks([second, official, official2, friend, first], [{ id: 'a', nickname: '다온' }, { id: 'b', nickname: '바다' }]);
    const label = (q: Quiz) => books.labels.get(books.byQuiz.get(q.id)!)?.label;

    // 문제집이 하나뿐인 작성자는 번호 없이, 둘 이상이면 I · II
    expect([official, official2, first, second, friend].map(label)).toEqual(['WingWing', 'WingWing', '다온 I', '다온 II', '바다']);
  });

  it('한 개념에 문제가 여럿이어도 book이 없으면 모두 I, 은퇴한 문제는 빼고, 이름에 공식 같은 글자는 없다', () => {
    const old = quiz('retired', 1, 'a', ['concept'], { retired: true });
    const grouped = quiz('grouped', 2, 'a', ['another', 'concept']);
    const threeChoices = quiz('mc3', 2, 'a', ['concept'], { format: 'mc3' });
    const latest = quiz('latest', 3, 'a', ['concept']);
    const second = quiz('second', 4, undefined, ['concept'], { book: 2 });
    const books = buildQuizBooks([latest, old, threeChoices, grouped, second], []);
    const label = (q: Quiz) => books.labels.get(books.byQuiz.get(q.id)!)?.label;

    expect(books.byQuiz.has(old.id)).toBe(false);
    expect([grouped, threeChoices, latest].map(label)).toEqual(['익명', '익명', '익명']);
    // 하나뿐이어도 두 번째 문제집이면 번호를 남긴다
    expect(label(second)).toBe('WingWing II');
  });

  it('웹과제 기출을 장이나 작성자에 관계없이 한 문제집에 모은다', () => {
    const first = quiz('first', 1, undefined, ['concept'], { source: 'past-exam', pastExamLabel: '웹과제 7장 01번' });
    const second = quiz('second', 2, 'a', ['concept'], { source: 'past-exam', pastExamLabel: '웹과제 13장 12번' });
    const exam = quiz('exam', 3, undefined, ['concept'], { source: 'past-exam', pastExamLabel: '2026 중간 3번' });
    const books = buildQuizBooks([first, second, exam], [{ id: 'a', nickname: '다온' }]);

    expect(books.byQuiz.get(first.id)).toBe(books.byQuiz.get(second.id));
    expect(books.labels.get(books.byQuiz.get(first.id)!)?.label).toBe('웹과제');
    expect(books.labels.get(books.byQuiz.get(exam.id)!)?.label).toBe('WingWing');
  });

  it('내가 만든 문제집도 닉네임 그대로 ("내 문제"로 바꾸지 않는다)', () => {
    const mine = quiz('mine', 1, 'me', ['concept']);
    const friend = quiz('friend', 2, 'b', ['concept']);
    const books = buildQuizBooks([mine, friend], [{ id: 'me', nickname: '다온' }, { id: 'b', nickname: '바다' }]);
    const label = (q: Quiz) => books.labels.get(books.byQuiz.get(q.id)!)?.label;
    expect([mine, friend].map(label)).toEqual(['다온', '바다']);
  });
});
