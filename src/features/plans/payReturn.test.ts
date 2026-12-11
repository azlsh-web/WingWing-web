import { describe, expect, it } from 'vitest';
import { clearPayReturn, failText, parsePayReturn, readPayReturn, takePayReturn } from './payReturn';

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), map };
};

describe('결제창에서 돌아온 주소 읽기', () => {
  it('성공 주소: 결제 키 · 주문 번호 · 금액의 모양이 맞을 때만', () => {
    expect(parsePayReturn('/pay/success', '?paymentKey=tviva_abc-123&orderId=ww_0123456789abcdef&amount=5900')).toEqual({ kind: 'success', paymentKey: 'tviva_abc-123', orderId: 'ww_0123456789abcdef', amount: 5900 });
    for (const search of ['', '?paymentKey=a b&orderId=ww_012345&amount=5900', '?paymentKey=abc&orderId=짧&amount=5900', '?paymentKey=abc&orderId=ww_012345&amount=5900원', '?paymentKey=abc&orderId=ww_012345&amount=-1', '?paymentKey=<script>&orderId=ww_012345&amount=1']) {
      expect([search, parsePayReturn('/pay/success', search)]).toEqual([search, null]);
    }
    expect(parsePayReturn('/', '?paymentKey=abc&orderId=ww_012345&amount=1')).toBeNull();
  });

  it('실패 주소: 코드만 읽는다 — 주소에 적힌 message는 화면에 쓰지 않는다', () => {
    expect(parsePayReturn('/pay/fail', '?code=PAY_PROCESS_CANCELED&message=지금+여기로+전화하세요')).toEqual({ kind: 'fail', code: 'PAY_PROCESS_CANCELED' });
    expect(parsePayReturn('/pay/fail', '?code=<b>x</b>')).toEqual({ kind: 'fail', code: 'UNKNOWN' });
    expect(failText('PAY_PROCESS_CANCELED')).toContain('그만뒀어요');
    expect(failText('ANYTHING_ELSE')).toBe('결제가 끝나지 않았어요. 결제되지 않았어요.');
  });

  it('값을 이 탭의 기억으로 옮기고 주소의 ? 뒤를 지운다 (결제 키가 주소 · 통계에 남지 않게)', () => {
    const store = memory();
    const replaced: string[] = [];
    takePayReturn({ pathname: '/pay/success', search: '?paymentKey=pk_1&orderId=ww_012345&amount=4900' }, (p) => replaced.push(p), store);
    expect(replaced).toEqual(['/pay/success']);
    expect(readPayReturn('success', store)).toEqual({ kind: 'success', paymentKey: 'pk_1', orderId: 'ww_012345', amount: 4900 });
    expect(readPayReturn('fail', store)).toBeNull();
    // 새로 고침(? 뒤가 이미 없음)은 기억을 건드리지 않는다
    takePayReturn({ pathname: '/pay/success', search: '' }, (p) => replaced.push(p), store);
    expect(replaced).toHaveLength(1);
    expect(readPayReturn('success', store)).not.toBeNull();
    clearPayReturn(store);
    expect(readPayReturn('success', store)).toBeNull();
  });

  it('모양이 틀린 주소는 앞의 기억도 지운다 · 다른 화면에서는 아무것도 하지 않는다 · 고쳐진 기억은 버린다', () => {
    const store = memory();
    takePayReturn({ pathname: '/pay/success', search: '?paymentKey=pk_1&orderId=ww_012345&amount=4900' }, () => undefined, store);
    takePayReturn({ pathname: '/pay/success', search: '?paymentKey=&orderId=x&amount=1' }, () => undefined, store);
    expect(readPayReturn('success', store)).toBeNull();
    const replaced: string[] = [];
    takePayReturn({ pathname: '/', search: '?db=memory' }, (p) => replaced.push(p), store);
    expect(replaced).toEqual([]);
    store.setItem('wingwing:pay-return', JSON.stringify({ kind: 'success', paymentKey: 'a b', orderId: 'ww_012345', amount: 1 }));
    expect(readPayReturn('success', store)).toBeNull();
    store.setItem('wingwing:pay-return', '깨진 글');
    expect(readPayReturn('success', store)).toBeNull();
  });
});
