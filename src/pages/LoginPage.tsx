import { useEffect } from 'react';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { useAuth } from '../contexts/AuthContext';
import { navigate, useHashRoute } from '../utils/hashRoute';
import '../components/auth.css';

/** #/login — 구글(아주대) 로그인만. 이메일·비밀번호는 없다: 맞혀 볼 비밀번호도, 저장할 비밀번호도 없게 (docs/SECURITY.md) */
export default function LoginPage() {
  const { isAuthenticated, authError } = useAuth();
  const { params } = useHashRoute();
  const callbackError = params.get('error') ?? '';

  useEffect(() => {
    if (isAuthenticated) navigate('/', { replace: true });
  }, [isAuthenticated]);

  const message = callbackError || authError;
  return (
    // 본문 랜드마크: 스크린리더·키보드로 본문에 바로 가게 (홈·과목 화면과 같게)
    <main className="auth-page">
      <div className="auth-card auth-login">
        {/* 처음 보는 사람이 무슨 사이트인지 알게: 펫쌤 셋 + 슬로건 한 줄. 안내는 한 번만 말한다 */}
        <div className="auth-pets" aria-hidden>
          <img src="/pets/ttak.svg" alt="" width={56} height={56} />
          <img src="/pets/dajeong.svg" alt="" width={56} height={56} />
          <img src="/pets/yaya.svg" alt="" width={56} height={56} />
        </div>
        <div className="auth-brand">
          <img className="auth-logo" src="/favicon.svg" alt="" width={24} height={24} />
          <span>WingWing</span>
        </div>
        <h1 className="auth-title">수업 자료에서 시험 직전까지</h1>
        <p className="muted">수업 자료로 만든 과목을 읽고, 문제를 풀고, 틀린 문제에서 개념으로 돌아가요.</p>
        <SocialLoginButtons />
        {message && <p className="auth-error" role="alert">{message}</p>}
        <p className="auth-foot muted">아주대 구글 계정(@ajou.ac.kr)만 들어올 수 있어요. <a href="/about.html">WingWing이 뭔가요?</a></p>
      </div>
    </main>
  );
}
