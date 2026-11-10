import { describe, expect, it } from 'vitest';
import { classifyText } from './extract';

describe('보관함 파일 나누기', () => {
  const today = '2026-11-10';
  it('전사본은 수업 기록, 날짜는 파일 이름에서', () => {
    expect(classifyText('2026-11-05 녹음.txt', '참석자 1 00:01 안녕', today)).toEqual({ kind: 'lecture', date: '2026-11-05' });
    expect(classifyText('클로바노트_20261103.txt', '00:01 a\n00:20 b\n01:10 c', today)).toEqual({ kind: 'lecture', date: '2026-11-03' });
    expect(classifyText('수업 메모.txt', '11월 7일 강의\n충돌 시험', today)).toEqual({ kind: 'lecture', date: '2026-11-07' });
    expect(classifyText('메모.txt', '그냥 메모', today)).toEqual({ kind: 'lecture', date: today });
  });
  it('교재 글은 강의노트', () => {
    expect(classifyText('3장 교재.txt', '세포막은 인지질 이중층으로 이루어진다.', today)).toEqual({ kind: 'material' });
  });
});
