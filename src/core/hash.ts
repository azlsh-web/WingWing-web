import type { Quiz } from '../types/schema';

/** 짧은 내용 해시 (FNV-1a 32bit). 보안용이 아니라 "같은 문제인가"를 가르는 용도. */
export function contentHash(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** 문제의 해시. 공백 차이로 다른 문제가 되지 않게 정규화한다. */
export function quizHash(q: Pick<Quiz, 'question' | 'choices' | 'answerIndex'> & { acceptedAnswers?: string[] }): string {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  return contentHash({
    q: norm(q.question),
    c: q.choices.map((c) => norm(c.text)),
    a: q.answerIndex,
    s: q.acceptedAnswers?.map(norm) ?? null,
  });
}
