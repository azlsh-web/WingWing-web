import { describe, expect, it } from 'vitest';
import { isUserCancel, tossClientKey } from './toss';

describe('결제창 키 · 닫기', () => {
  it('테스트 클라이언트 키(test_ck_)만 쓴다 — 라이브 키 · 시크릿 키 · 다른 연동 방식의 키가 들어 있으면 결제 버튼은 "준비 중"', () => {
    expect(tossClientKey('test_ck_abcDEF123456')).toBe('test_ck_abcDEF123456');
    expect(tossClientKey('  test_ck_abcDEF123456 ')).toBe('test_ck_abcDEF123456');
    for (const key of [undefined, '', 'live_ck_abcDEF123456', 'test_sk_abcDEF123456', 'test_gck_abcDEF123456', 'test_ck_', 'test_ck_a b c d e f']) expect([key, tossClientKey(key)]).toEqual([key, null]);
  });
  it('사용자가 결제창을 닫은 것은 오류로 알리지 않는다', () => {
    expect(isUserCancel({ code: 'USER_CANCEL' })).toBe(true);
    expect(isUserCancel({ code: 'PAY_PROCESS_CANCELED' })).toBe(true);
    expect(isUserCancel(new Error('네트워크'))).toBe(false);
    expect(isUserCancel(null)).toBe(false);
  });
});
