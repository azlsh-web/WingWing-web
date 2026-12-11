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
      <div className="auth-card">
        <div className="auth-brand">
          <img className="auth-logo" src="/favicon.svg" alt="" width={32} height={32} />
          <h1 className="auth-title">WingWing 로그인</h1>
        </div>
        <p className="auth-notice"><b>아주대 구글 계정(@ajou.ac.kr)</b>으로 로그인해 주세요. 아주대 계정이 아니면 과목을 볼 수 없어요.</p>
        <p className="muted">로그인하면 과목을 볼 수 있어요. 나만의 과목을 만들려면 만들기 권한을 신청하거나 초대를 받으세요.</p>
        <SocialLoginButtons />
        {message && <p className="auth-error" role="alert">{message}</p>}
      </div>
    </main>
  );
}
