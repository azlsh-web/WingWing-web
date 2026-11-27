/**
 * 문제 패널의 문제집 · 묶음 (설계 지도 F3, 사용자 2026-11-27).
 * 문제집은 하나만 고른다: 공식(만든 사람 없음) · 친구(남이 만든 것 전부) · 내 것. '모두'(섞기)는 없다 — 섞어 풀기는 📒 오답노트에서.
 */
import { useEffect, useState } from 'react';
import { quizBuckets, type QuizBuckets } from '../../../core';
import { useData } from '../../../data/DataProvider';
import type { Id, Quiz, QuizFormat, SubjectSnapshot } from '../../../types/schema';

export type Book = 'official' | 'friends' | 'mine';
export const BOOKS: { id: Book; label: string }[] = [
  { id: 'official', label: '공식' }, { id: 'friends', label: '친구' }, { id: 'mine', label: '내 것' },
];
export const isBook = (v: unknown): v is Book => BOOKS.some((b) => b.id === v);

/** 묶음: 안 푼 · X · ★ · 모두 */
export type Bucket = 'unsolved' | 'wrong' | 'bookmarked' | 'all';
export const BUCKETS: { id: Bucket; label: string }[] = [
  { id: 'unsolved', label: '안 푼' }, { id: 'wrong', label: 'X' }, { id: 'bookmarked', label: '★' }, { id: 'all', label: '모두' },
];
export const isBucket = (v: unknown): v is Bucket => BUCKETS.some((b) => b.id === v);

/** 그 문제가 이 문제집에 드나. me를 아직 모르면 남이 만든 문제는 모두 친구 것으로 본다 */
export function inBook(q: Pick<Quiz, 'authorId'>, book: Book, me: Id | null): boolean {
  if (book === 'official') return !q.authorId;
  if (book === 'mine') return !!me && q.authorId === me;
  return !!q.authorId && q.authorId !== me;
}

/** 범위 · 유형 · 문제집으로 거른 묶음 (core quizBuckets를 문제집으로 한 번 더 거른다) */
export function bookBuckets(snap: SubjectSnapshot, unitIds: Set<Id> | undefined, format: QuizFormat, book: Book, me: Id | null): QuizBuckets {
  const b = quizBuckets(snap, unitIds, format);
  const keep = (list: Quiz[]) => list.filter((q) => inBook(q, book, me));
  return { unsolved: keep(b.unsolved), wrong: keep(b.wrong), correct: keep(b.correct), bookmarked: keep(b.bookmarked) };
}

/** 묶음의 문제 수 — '모두'는 안 푼 + 푼 것 전부 */
export function bucketCount(b: QuizBuckets, bucket: Bucket): number {
  return bucket === 'all' ? b.unsolved.length + b.wrong.length + b.correct.length : b[bucket].length;
}

/** 지금 계정 id (내 것 문제집). 모르면 null */
export function useMe(): Id | null {
  const port = useData();
  const [me, setMe] = useState<Id | null>(null);
  useEffect(() => { void port.currentUserId().then(setMe).catch(() => setMe(null)); }, [port]);
  return me;
}
