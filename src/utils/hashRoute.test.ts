import { afterEach, describe, expect, it, vi } from 'vitest';
import { canLeave, holdLeave, leaveThen, navigate, pageTitle, parseHash } from './hashRoute';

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

describe('나가기 전 확인 — 🪄가 일하는 중이면 어느 길(왼쪽 줄 🏠 · ⚙ 요금제 · 화면 안 버튼)로 나가든 한 번 묻는다', () => {
  const ASK = '아직 일하는 중이에요. 나갈까요?';
  function fakeWindow(answer: boolean) {
    const asked: string[] = [];
    const win = { location: { hash: '#/make', replace: vi.fn() }, confirm: vi.fn((m: string) => { asked.push(m); return answer; }) };
    vi.stubGlobal('window', win);
    return { win, asked };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('확인이 없으면 묻지 않고 간다', () => {
    const { win } = fakeWindow(false);
    navigate('/');
    expect(win.confirm).not.toHaveBeenCalled();
    expect(win.location.hash).toBe('/');
  });
  it('걸려 있으면 묻고, 아니라고 하면 그 자리에 남는다', () => {
    const release = holdLeave(ASK);
    const { win, asked } = fakeWindow(false);
    navigate('/');
    navigate('/plans', { replace: true });
    expect(asked).toEqual([ASK, ASK]);
    expect(win.location.hash).toBe('#/make');
    expect(win.location.replace).not.toHaveBeenCalled();
    release();
  });
  it('예라고 하면 간다', () => {
    const release = holdLeave(ASK);
    const { win } = fakeWindow(true);
    navigate('/');
    expect(win.location.hash).toBe('/');
    release();
  });
  it('화면 안 버튼이 먼저 물었으면(leaveThen) navigate가 또 묻지 않고, 다녀온 뒤에도 확인은 그대로 걸려 있다', () => {
    const release = holdLeave(ASK);
    const { win, asked } = fakeWindow(true);
    leaveThen(() => navigate('/?subject=x'));
    expect(asked).toEqual([ASK]);
    expect(win.location.hash).toBe('/?subject=x');
    expect(canLeave()).toBe(true);
    expect(asked).toEqual([ASK, ASK]);
    release();
  });
  it('떼면 더 묻지 않는다 — 다른 화면이 새로 단 것은 남긴다', () => {
    const first = holdLeave(ASK);
    const second = holdLeave('다른 화면');
    first();
    const { asked } = fakeWindow(true);
    canLeave();
    expect(asked).toEqual(['다른 화면']);
    second();
    canLeave();
    expect(asked).toEqual(['다른 화면']);
  });
});
