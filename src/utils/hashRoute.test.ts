import { describe, expect, it } from 'vitest';
import { pageTitle, parseHash } from './hashRoute';

describe('pageTitle — 화면마다 탭 제목', () => {
  it('화면 이름이 있으면 "이름 | WingWing"', () => {
    expect(pageTitle('생명과학', '홈 제목')).toBe('생명과학 | WingWing');
    expect(pageTitle('  관리자 화면 ', '홈 제목')).toBe('관리자 화면 | WingWing');
  });
  it('이름이 없으면(홈 · 아직 못 받은 과목) 홈 제목', () => {
    expect(pageTitle(undefined, '홈 제목')).toBe('홈 제목');
    expect(pageTitle(null, '홈 제목')).toBe('홈 제목');
    expect(pageTitle('  ', '홈 제목')).toBe('홈 제목');
  });
});

describe('parseHash', () => {
  it('경로와 ?뒤 값을 나눈다', () => {
    const r = parseHash('/admin?part=users');
    expect(r.path).toBe('/admin');
    expect(r.params.get('part')).toBe('users');
  });
  it('빈 주소는 /', () => {
    expect(parseHash('').path).toBe('/');
  });
});
