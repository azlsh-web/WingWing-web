import { describe, expect, it } from 'vitest';
import { isKnownPath, NO_ENTRY, NO_SCREEN } from './routes';

describe('해시 주소 지킴이', () => {
  it('지금 쓰는 주소는 모두 안다 (주소는 하나도 바꾸지 않는다)', () => {
    for (const p of ['/', '/login', '/register', '/admin', '/plans', '/make', '/make-request']) expect(isKnownPath(p)).toBe(true);
  });
  it('없는 주소는 모른다', () => {
    for (const p of ['/nope', '/plans/', '/Admin', 'access_token=abc', '/pay/success']) expect(isKnownPath(p)).toBe(false);
  });
  it('알림은 짧은 해요체 · 대시 없이', () => {
    for (const t of [NO_SCREEN, NO_ENTRY]) {
      expect(t).toMatch(/홈으로 왔어요\.$/);
      expect(t).not.toMatch(/[—–]/);
    }
  });
});
