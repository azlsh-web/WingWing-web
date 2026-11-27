import { describe, expect, it } from 'vitest';
import type { Quiz } from '../../../types/schema';
import { bookBuckets, booksInScope, buildQuizBooks, pickedBook, resumeBookKey } from './books';

function quiz(id: string, day: number, authorId: string | undefined, blockIds: string[], overrides: Partial<Quiz> = {}): Quiz {
  return {
    id, subjectId: 'subject', nodeId: 'unit', coveredNodeIds: ['unit'], blockIds, authorId,
    question: id, format: 'ox', source: 'ai', choices: [], answerIndex: 0, retired: false,
    contentHash: id, createdAt: `2026-11-${String(day).padStart(2, '0')}T00:00:00Z`, ...overrides,
  };
}

describe('작성자와 개념별 생성 차수', () => {
  it('서로 다른 개념의 첫 문제를 묶고 범위 안에서 생성 순으로 보여 준다', () => {
    const first = quiz('first', 2, 'a', ['concept']);
    const second = quiz('second', 5, 'a', ['concept']);
    const friend = quiz('friend', 3, 'b', ['concept']);
    const anotherConcept = quiz('another', 4, 'a', ['another']);
    const official = quiz('official', 1, undefined, ['concept']);
    const all = [second, anotherConcept, official, friend, first];
    const books = buildQuizBooks(all, [{ id: 'a', nickname: '다온' }, { id: 'b', nickname: '바다' }]);
    const buckets = { unsolved: [second, friend, anotherConcept], wrong: [first], correct: [official], bookmarked: [first] };
    const visible = booksInScope(buckets, books);

    expect(visible.map(({ label, count }) => [label, count])).toEqual([
      ['WingWing I', 1], ['다온 I', 2], ['바다 I', 1], ['다온 II', 1],
    ]);
    expect(pickedBook(visible, 'mine', 'a')).toBe(books.byQuiz.get(first.id));
    expect(pickedBook(visible, 'friends', 'a')).toBe(books.byQuiz.get(friend.id));
    expect(pickedBook(visible, 'official', 'a')).toBe(books.byQuiz.get(official.id));
    const saved = books.byQuiz.get(second.id)!;
    expect(pickedBook(visible, saved, 'a')).toBe(saved);
    expect(resumeBookKey(saved, books, 'a')).toBe('mine');
    expect(resumeBookKey(saved, books, 'b')).toBe('friends');
    expect(resumeBookKey(books.byQuiz.get(official.id), books, 'a')).toBe('official');
    expect(bookBuckets(buckets, saved, books).unsolved).toEqual([second]);
    expect(booksInScope({ ...buckets, unsolved: [second], wrong: [], correct: [] }, books)[0]?.label).toBe('다온 II');
  });

  it('다른 유형의 차수는 따로 세고 대표 개념과 은퇴 기록을 반영한다', () => {
    const old = quiz('retired', 1, 'a', ['concept'], { retired: true });
    const grouped = quiz('grouped', 2, 'a', ['another', 'concept']);
    const threeChoices = quiz('mc3', 2, 'a', ['concept'], { format: 'mc3' });
    const latest = quiz('latest', 3, 'a', ['concept']);
    const books = buildQuizBooks([latest, old, threeChoices, grouped], []);
    const label = (q: Quiz) => books.labels.get(books.byQuiz.get(q.id)!)?.label;

    expect(books.byQuiz.has(old.id)).toBe(false);
    expect(label(grouped)).toBe('익명 I');
    expect(label(threeChoices)).toBe('익명 I');
    expect(label(latest)).toBe('익명 II');
  });
});
