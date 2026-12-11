import { useEffect } from 'react';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../ui';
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
      {/* 카드 없이 가운데 한 덩어리 (사용자 2026-12-11): 로고 · 슬로건 · 펫쌤 셋 · 버튼 · 링크. 같은 말은 한 번만 —
          "아주대 계정만"은 버튼 글자가 말한다 */}
      <div className="auth-login">
        <div className="auth-brand">
          <img className="auth-logo" src="/favicon.svg" alt="" width={24} height={24} />
          <span>WingWing</span>
        </div>
        <h1 className="auth-title">수업 자료에서 시험 직전까지</h1>
        <p className="auth-lead muted">읽고, 풀고, 틀린 문제에서 개념으로 돌아가요.</p>
        <div className="auth-pets" aria-hidden>
          <img src="/pets/ttak.svg" alt="" width={56} height={56} />
          <img src="/pets/dajeong.svg" alt="" width={56} height={56} />
          <img src="/pets/yaya.svg" alt="" width={56} height={56} />
        </div>
        <div className="auth-enter">
          <SocialLoginButtons />
          {message && <p className="auth-error" role="alert">{message}</p>}
          {/* 로그인이 유일한 길로 보이지 않게: 샘플 과목이 든 홈으로 (App의 GuestRoutes). 로그인 확인이 실패한 사람은 홈이 다시 여기로 보내므로 숨긴다 */}
          {!authError && <Button variant="ghost" className="auth-look" onClick={() => navigate('/')}>로그인 없이 둘러보기</Button>}
        </div>
        <p className="auth-foot muted"><a href="/about.html">WingWing이 뭔가요?</a><span aria-hidden> · </span><a href="/privacy.html">개인정보 처리방침</a></p>
      </div>
    </main>
  );
}
