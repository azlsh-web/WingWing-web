import { useEffect, useRef } from 'react';
import { supabase } from '../config/supabase';
import { completeAuthCallback } from '../utils/oauthCallback';
import './auth.css';

/** /auth/callback — 구글·이메일 확인 뒤 돌아오는 곳. 코드를 세션으로 바꾸고 앱(#/…)으로 */
export default function AuthCallbackHandler() {
  const exchange = useRef<Promise<string> | null>(null);
  useEffect(() => {
    // StrictMode가 효과를 재실행해도 일회용 코드는 한 번만 교환한다
    exchange.current ??= completeAuthCallback(new URL(window.location.href), supabase?.auth);
    let active = true;
    void exchange.current.then((route) => {
      if (active) window.location.replace(`/#${route}`);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="auth-page">
      <p role="status">로그인 확인 중...</p>
    </div>
  );
}
