import { describe, expect, it, vi } from 'vitest';
import { dropPayPath, heldPay, holdPay, payKindOf, releasePay } from './payPath';

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    size: () => m.size,
  };
};
const RETURN = 'wingwing:pay-return';
const success = JSON.stringify({ kind: 'success', paymentKey: 'tgen_abc', orderId: 'order_123456', amount: 4900 });

describe('결제 결과 경로', () => {
  it('토스가 돌려보내는 두 경로만 결과로 본다', () => {
    expect(payKindOf('/pay/success')).toBe('success');
    expect(payKindOf('/pay/fail')).toBe('fail');
    expect(payKindOf('/')).toBeNull();
    expect(payKindOf('/pay')).toBeNull();
    expect(payKindOf('/pay/success/')).toBeNull();
  });

  it('결과 화면을 떠나면 경로만 / 로 (해시 · ? 뒤는 그대로)', () => {
    const replace = vi.fn();
    expect(dropPayPath({ pathname: '/pay/success', search: '', hash: '#/plans' }, replace)).toBe(true);
    expect(replace).toHaveBeenCalledWith('/#/plans');
    expect(dropPayPath({ pathname: '/pay/fail', search: '?db=memory', hash: '' }, replace)).toBe(true);
    expect(replace).toHaveBeenLastCalledWith('/?db=memory');
  });

  it('결제 경로가 아니면 주소를 건드리지 않는다', () => {
    const replace = vi.fn();
    expect(dropPayPath({ pathname: '/', search: '', hash: '#/' }, replace)).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('로그인 전에 받은 결제 결과', () => {
  it('적어 두면 로그인 뒤 그 결과를 보여 준다 (결과 값이 남아 있을 때만)', () => {
    const store = memory();
    store.setItem(RETURN, success);
    holdPay('success', store);
    expect(heldPay(store)).toBe('success');
  });

  it('결과 값이 없거나 종류가 다르면 보여 줄 것이 없다', () => {
    const store = memory();
    holdPay('success', store);
    expect(heldPay(store)).toBeNull();
    store.setItem(RETURN, JSON.stringify({ kind: 'fail', code: 'PAY_PROCESS_CANCELED' }));
    expect(heldPay(store)).toBeNull();
    holdPay('fail', store);
    expect(heldPay(store)).toBe('fail');
  });

  it('이상한 값은 버린다', () => {
    const store = memory();
    store.setItem(RETURN, success);
    store.setItem('wingwing:pay-after-login', 'admin');
    expect(heldPay(store)).toBeNull();
  });

  it('다 봤으면 적어 둔 것과 결과 값을 모두 지운다', () => {
    const store = memory();
    store.setItem(RETURN, success);
    holdPay('success', store);
    releasePay(store);
    expect(heldPay(store)).toBeNull();
    expect(store.size()).toBe(0);
  });

  it('저장소를 못 쓰면 조용히 없는 것으로', () => {
    expect(heldPay(null)).toBeNull();
    expect(() => { holdPay('success', null); releasePay(null); }).not.toThrow();
    const broken = { getItem: () => { throw new Error('막힘'); }, setItem: () => { throw new Error('막힘'); }, removeItem: () => { throw new Error('막힘'); } };
    expect(heldPay(broken)).toBeNull();
    expect(() => { holdPay('fail', broken); releasePay(broken); }).not.toThrow();
  });
});
