// 8주차 client의 tests/oauthCallback.test.js를 vitest로 옮김 (성공 경로만 /dashboard → / )
import { describe, expect, it } from 'vitest';
import { completeAuthCallback, oauthCallbackError } from './oauthCallback';

type Auth = Parameters<typeof completeAuthCallback>[1];
const callback = (query: string) => new URL(`https://app.example/auth/callback${query}`);

describe('oauthCallbackError', () => {
  it('정상 PKCE 복귀 코드를 로그인 오류로 처리하지 않는다', () => {
    expect(oauthCallbackError('?code=single-use-code', '')).toBeNull();
  });
  it('공급자의 로그인 취소를 query와 hash 모두에서 인식한다', () => {
    expect(oauthCallbackError('?error=access_denied', '')).toBe('로그인이 취소되었습니다. 다시 시도하세요.');
    expect(oauthCallbackError('', '#error_code=user_cancelled')).toBe('로그인이 취소되었습니다. 다시 시도하세요.');
  });
  it('공급자의 원문 설명이나 토큰을 앱 복귀 URL에 옮기지 않는다', () => {
    const message = oauthCallbackError('?error=server_error&error_description=refresh_token%3Dprivate-value', '#access_token=private-access');
    expect(message).toBe('소셜 로그인을 완료하지 못했습니다. 다시 시도하세요.');
    expect(message).not.toContain('private');
  });
  it('잘못된 percent 인코딩이 포함되어도 깨지지 않는다', () => {
    expect(oauthCallbackError('?error=%E0%A4%A&error_description=100%', '')).toBe('소셜 로그인을 완료하지 못했습니다. 다시 시도하세요.');
  });
  it('오류 설명만 있는 복귀도 성공으로 간주하지 않는다', () => {
    expect(oauthCallbackError('?error_description=failed', '')).toBe('소셜 로그인을 완료하지 못했습니다. 다시 시도하세요.');
  });
});

describe('completeAuthCallback', () => {
  it('이번 PKCE 코드로 새 세션을 발급한 경우에만 홈으로 이동한다', async () => {
    const auth = {
      async exchangeCodeForSession(code: string) {
        expect(code).toBe('current-code');
        return { data: { session: { user: { id: 'new-user' } } }, error: null };
      },
    } as unknown as Auth;
    expect(await completeAuthCallback(callback('?code=current-code'), auth)).toBe('/');
  });
  it('만료·누락된 코드나 실패한 교환은 로그인 오류로 안내한다', async () => {
    const auth = {
      exchangeCodeForSession: async () => ({ data: { session: null }, error: new Error('expired: private-code') }),
    } as unknown as Auth;
    for (const query of ['?code=expired', '']) {
      const route = await completeAuthCallback(callback(query), auth);
      expect(route).toMatch(/^\/login\?error=/);
      expect(route).not.toMatch(/private-code/);
    }
  });
  it('공급자가 로그인을 취소하면 코드를 교환하지 않는다', async () => {
    let exchangeCalls = 0;
    const auth = {
      async exchangeCodeForSession() {
        exchangeCalls++;
        return { data: { session: null }, error: null };
      },
    } as unknown as Auth;
    const route = await completeAuthCallback(callback('?code=unused#error=access_denied'), auth);
    expect(decodeURIComponent(route)).toMatch(/로그인이 취소/);
    expect(exchangeCalls).toBe(0);
  });
});
