import { describe, expect, it } from 'vitest';
import { entryFor } from './entry';

describe('entryFor — 로그인 안 한 사람의 첫 화면', () => {
  it('로그인 확인 중에는 기다린다 (샘플을 잠깐 보였다가 바꾸지 않는다)', () => {
    expect(entryFor({ loading: true, signedIn: false, authError: '' })).toBe('wait');
    expect(entryFor({ loading: true, signedIn: true, authError: '' })).toBe('wait');
  });
  it('로그인한 사람은 자기 화면', () => {
    expect(entryFor({ loading: false, signedIn: true, authError: '' })).toBe('app');
  });
  it('로그인 안 한 사람은 로그인 화면이 아니라 샘플 둘러보기', () => {
    expect(entryFor({ loading: false, signedIn: false, authError: '' })).toBe('guest');
  });
  it('로그인 확인이 실패한 사람은 로그인 화면에서 이유를 본다', () => {
    expect(entryFor({ loading: false, signedIn: false, authError: '서버에 닿지 못했어요.' })).toBe('login');
  });
});
