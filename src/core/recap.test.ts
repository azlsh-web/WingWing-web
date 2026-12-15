import { describe, expect, it } from 'vitest';
import type { QuizAttempt, TextMark, UserNote } from '../types/schema';
import { buildRecap, recapText } from './recap';

const quizzes = [{ id: 'q1', question: '**리눅스**의 심장은?' }, { id: 'q2', question: '커밋이란 ![그림](fig:a) 무엇인가' }];
let n = 0;
/** 내 시간대의 그 시각 (CI는 UTC라 +09:00로 적으면 새벽 · 날짜가 달라진다) */
const T = (mo: number, d: number, h: number, mi = 0) => new Date(2026, mo - 1, d, h, mi).toISOString();
const solve = (quizId: string, at: string, isCorrect: boolean): QuizAttempt => ({ id: `a${++n}`, userId: 'u', quizId, solveId: `s${n}`, selectedChoice: 0, isCorrect, peeked: false, at, contentHash: 'h' });
const mark = (quote: string, createdAt: string): TextMark => ({ id: quote, userId: 'u', subjectId: 's', blockId: 'b', quote, occurrence: 0, style: 'highlight', color: 'yellow', createdAt });
const note = (markdown: string, createdAt: string): UserNote => ({ id: markdown, userId: 'u', subjectId: 's', markdown, createdAt, updatedAt: createdAt });

describe('주마등', () => {
  it('기록이 없으면 null', () => {
    expect(buildRecap({ quizzes, attempts: [], marks: [], notes: [], memos: [], edits: [] })).toBeNull();
  });

  it('내 기록에서 장면을 날짜순으로 고른다', () => {
    const attempts = [
      solve('q1', T(10, 1, 10, 0), false),
      solve('q1', T(10, 5, 1, 30), false), // 새벽 1시 반
      solve('q2', T(10, 5, 10, 0), true),
      solve('q1', T(10, 5, 11, 0), true), // 두 번 틀리고 맞힘
      solve('q2', T(12, 20, 10, 0), true), // 시험 뒤 — 마지막 문제가 아니다
    ];
    const r = buildRecap({
      exam: { id: 'e', subjectId: 's', name: '기말', date: T(12, 15, 17, 0), examType: 'closed-book', scopeNodeIds: [] },
      quizzes, attempts,
      marks: [mark('커널은 운영체제의 심장', T(10, 2, 20, 0))],
      notes: [note('시험에 꼭 나옴!!', T(10, 3, 20, 0)), note('   ', T(10, 4, 20, 0))],
      memos: [{ id: 'm', userId: 'u', quizId: 'q1', text: '4+1=5', createdAt: T(10, 4, 21, 0), updatedAt: T(10, 4, 21, 0) }],
      edits: [],
    })!;
    expect(r.scenes.map((s) => s.kind)).toEqual(['start', 'mark', 'note', 'memo', 'night', 'comeback', 'busy']);
    expect(r.scenes[0]).toMatchObject({ text: '리눅스의 심장은?' });
    expect(r.scenes.find((s) => s.kind === 'comeback')).toMatchObject({ misses: 2, at: T(10, 5, 11, 0) });
    expect(r.scenes.find((s) => s.kind === 'last')).toBeUndefined(); // 다시 맞힌 순간과 같아 하나만
    expect(r.scenes.find((s) => s.kind === 'busy')).toMatchObject({ count: 3, results: ['x', 'o', 'o'] });
    expect(r).toMatchObject({ solves: 5, right: 3, marks: 1, notes: 1, memos: 1, days: 6 });
  });

  it('마크다운은 한 줄 글로', () => {
    expect(recapText('커밋이란 ![그림](fig:a) **무엇**인가 ==중요== $x^2$')).toBe('커밋이란 무엇인가 중요 x^2');
    expect(recapText('4+1=5!')).toBe('4+1=5!'); // = 하나는 글자
    expect(recapText('프롬프트가 `$`로 끝나면? `**`')).toBe('프롬프트가 $로 끝나면? **'); // 코드 안 글자는 그대로
    expect(recapText('가'.repeat(100), 10)).toBe(`${'가'.repeat(9)}…`);
  });
});
