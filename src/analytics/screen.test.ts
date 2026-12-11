import { describe, expect, it } from 'vitest';
import { cleanName, cleanParams, cleanReferrer, isGaId, pageOf, screenOf } from './screen';

const at = (hash: string, pathname = '/') => ({ pathname, hash });

describe('screenOf — 주소를 화면 종류로', () => {
  it('해시 경로마다 화면 종류를 돌려준다', () => {
    expect(screenOf(at(''), null)).toBe('home');
    expect(screenOf(at('#/'), null)).toBe('home');
    expect(screenOf(at('#/login'), null)).toBe('login');
    expect(screenOf(at('#/login?error=x'), null)).toBe('login');
    expect(screenOf(at('#/register'), null)).toBe('login');
    expect(screenOf(at('#/admin'), null)).toBe('admin');
    expect(screenOf(at('#/plans'), null)).toBe('plans');
    // 결제창에서 돌아온 화면도 요금제로 센다 (결제 키는 주소에서 이미 지워져 있다)
    expect(screenOf(at('', '/pay/success'), null)).toBe('plans');
    expect(screenOf(at('', '/pay/fail'), null)).toBe('plans');
    expect(screenOf(at('#/make?subject=3f2b6c1e-0000-4000-8000-000000000000'), null)).toBe('make');
    expect(screenOf(at('#/make-request'), null)).toBe('make');
  });

  it('과목 화면은 주소의 subject= 또는 브라우저 기록으로 알아챈다', () => {
    expect(screenOf(at('#/?subject=abc&node=def'), null)).toBe('subject');
    expect(screenOf(at('#/'), { ww: 'subject', target: { subjectId: 'abc' } })).toBe('subject');
    expect(screenOf(at('#/'), { ww: 'other' })).toBe('home');
  });

  it('로그인 코드를 받는 화면에서는 아무것도 보내지 않는다', () => {
    expect(screenOf(at('', '/auth/callback'), null)).toBeNull();
  });
});

describe('보내는 값에 id · 코드 · 글이 남지 않는다', () => {
  it('가짜 주소에는 화면 종류만 있다', () => {
    const page = pageOf('https://wingwing-web.vercel.app', 'subject');
    expect(page.page_location).toBe('https://wingwing-web.vercel.app/app/subject');
    expect(page.page_title).toBe('WingWing · 과목');
  });

  it('들어온 곳 주소는 ? 뒤와 # 뒤를 버린다', () => {
    expect(cleanReferrer('https://wingwing-web.vercel.app/auth/callback?code=secret-code')).toBe('https://wingwing-web.vercel.app/');
    expect(cleanReferrer('https://wingwing-web.vercel.app/about.html#faq')).toBe('https://wingwing-web.vercel.app/about.html');
    expect(cleanReferrer('https://www.google.com/search?q=wingwing')).toBe('https://www.google.com/search');
    expect(cleanReferrer('')).toBe('');
    expect(cleanReferrer('주소 아님')).toBe('');
  });

  it('이벤트 값은 숫자 · 참거짓 · 짧은 영문 낱말만 통과한다', () => {
    expect(
      cleanParams({
        format: 'ox',
        correct: true,
        count: 3,
        email: 'someone@ajou.ac.kr',
        name: '홍길동',
        subject_id: '3f2b6c1e-0000-4000-8000-000000000000',
        text: '세포막의 구조를 설명하시오',
        nested: { a: 1 },
        broken: Number.NaN,
        'Bad Key': 1,
      }),
    ).toEqual({ format: 'ox', correct: true, count: 3 });
    expect(cleanParams()).toEqual({});
  });

  it('이벤트 이름은 영문 소문자 · 숫자 · 밑줄만', () => {
    expect(cleanName('quiz_solved')).toBe('quiz_solved');
    expect(cleanName('문제 풀이')).toBeNull();
    expect(cleanName('Quiz-Solved')).toBeNull();
    expect(cleanName('')).toBeNull();
  });
});

describe('isGaId — 측정 ID 모양', () => {
  it('G-로 시작하는 영문 대문자 · 숫자만 받는다', () => {
    expect(isGaId('G-ABC123DEF4')).toBe(true);
    expect(isGaId('')).toBe(false);
    expect(isGaId('UA-12345-1')).toBe(false);
    expect(isGaId('G-abc"><script>')).toBe(false);
  });
});
