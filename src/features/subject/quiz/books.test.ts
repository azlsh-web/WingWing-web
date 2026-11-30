import { describe, expect, it } from 'vitest';
import type { Quiz } from '../../../types/schema';
import { buildQuizBooks, resumeBookKey } from './books';

function quiz(id: string, day: number, authorId: string | undefined, blockIds: string[], overrides: Partial<Quiz> = {}): Quiz {
  return {
    id, subjectId: 'subject', nodeId: 'unit', coveredNodeIds: ['unit'], blockIds, authorId,
    question: id, format: 'ox', source: 'ai', choices: [], answerIndex: 0, retired: false,
    contentHash: id, createdAt: `2026-11-${String(day).padStart(2, '0')}T00:00:00Z`, ...overrides,
  };
}

describe('문제집 = 작성자 + 몇 번째 문제집(book)', () => {
  it('작성자와 book으로 묶고, 이어 풀기 기록에는 예전 이름(공식 · 내 것 · 친구)으로 남긴다', () => {
    const first = quiz('first', 2, 'a', ['concept']);
    const second = quiz('second', 5, 'a', ['concept'], { book: 2 });
    const friend = quiz('friend', 3, 'b', ['concept']);
    const official = quiz('official', 1, undefined, ['concept']);
    // 같은 개념에 문제가 여러 개여도 book이 같으면 한 문제집
    const official2 = quiz('official2', 1, undefined, ['concept'], { format: 'mc3' });
    const books = buildQuizBooks([second, official, official2, friend, first], [{ id: 'a', nickname: '다온' }, { id: 'b', nickname: '바다' }]);
    const label = (q: Quiz) => books.labels.get(books.byQuiz.get(q.id)!)?.label;

    expect([official, official2, first, second, friend].map(label)).toEqual(['WingWing I', 'WingWing I', '다온 I', '다온 II', '바다 I']);
    const saved = books.byQuiz.get(second.id)!;
    expect(resumeBookKey(saved, books, 'a')).toBe('mine');
    expect(resumeBookKey(saved, books, 'b')).toBe('friends');
    expect(resumeBookKey(books.byQuiz.get(official.id), books, 'a')).toBe('official');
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
    expect([grouped, threeChoices, latest].map(label)).toEqual(['익명 I', '익명 I', '익명 I']);
    expect(label(second)).toBe('WingWing II');
  });
});
